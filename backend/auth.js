import crypto from "crypto";

const MIN_TOKEN_LENGTH = 8;
const CLIENT_WINDOW_MS = 15 * 60 * 1000;
const MAX_CLIENT_FAILS = 10;
const GLOBAL_WINDOW_MS = 60 * 60 * 1000;
const MAX_GLOBAL_FAILS = 100;

const clientFailures = new Map();
let globalFailures = [];

export function isTokenConfigured() {
  const token = process.env.EDIT_TOKEN;
  return typeof token === "string" && token.length >= MIN_TOKEN_LENGTH;
}

export function warnIfTokenUnconfigured() {
  if (!isTokenConfigured()) {
    console.warn(
      "[auth] WARNING: EDIT_TOKEN is unset or shorter than 8 characters. Editing is disabled (all write requests will return 503)."
    );
  }
}

function getClientKey(req) {
  const cfIp = req.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;

  const forwarded = req.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }

  return req.ip || "unknown";
}

function pruneFailures(now) {
  const globalCutoff = now - GLOBAL_WINDOW_MS;
  globalFailures = globalFailures.filter((ts) => ts > globalCutoff);

  const clientCutoff = now - CLIENT_WINDOW_MS;
  for (const [key, timestamps] of clientFailures.entries()) {
    const fresh = timestamps.filter((ts) => ts > clientCutoff);
    if (fresh.length === 0) {
      clientFailures.delete(key);
    } else {
      clientFailures.set(key, fresh);
    }
  }
}

function isRateLimited(clientKey, now) {
  pruneFailures(now);
  if (globalFailures.length >= MAX_GLOBAL_FAILS) return true;
  const clientList = clientFailures.get(clientKey);
  return (clientList?.length ?? 0) >= MAX_CLIENT_FAILS;
}

function recordFailure(clientKey, now) {
  globalFailures.push(now);
  const existing = clientFailures.get(clientKey) ?? [];
  existing.push(now);
  clientFailures.set(clientKey, existing);
}

function tokensMatch(provided, expected) {
  const providedDigest = crypto.createHash("sha256").update(String(provided)).digest();
  const expectedDigest = crypto.createHash("sha256").update(String(expected)).digest();
  return crypto.timingSafeEqual(providedDigest, expectedDigest);
}

function validateRequestToken(req, res) {
  if (!isTokenConfigured()) {
    res.status(503).json({ error: "Editing is disabled: EDIT_TOKEN not configured" });
    return false;
  }

  const now = Date.now();
  const clientKey = getClientKey(req);

  if (isRateLimited(clientKey, now)) {
    res.status(429).json({ error: "Too many attempts, try again later" });
    return false;
  }

  const provided = req.get("x-edit-token");
  if (!provided || !tokensMatch(provided, process.env.EDIT_TOKEN)) {
    recordFailure(clientKey, now);
    res.status(401).json({ error: "Invalid or missing edit token" });
    return false;
  }

  return true;
}

export function requireEditToken(req, res, next) {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") {
    return next();
  }
  if (validateRequestToken(req, res)) {
    next();
  }
}

export function checkAuthHandler(req, res) {
  if (validateRequestToken(req, res)) {
    res.status(204).end();
  }
}
