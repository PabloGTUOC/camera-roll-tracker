import express from "express";
import { db } from "../db.js";

const router = express.Router();

router.get("/stats", async (req, res) => {
  const from = typeof req.query.from === "string" && req.query.from !== "" ? req.query.from : null;
  const to = typeof req.query.to === "string" && req.query.to !== "" ? req.query.to : null;
  const datePattern = /^\d{4}-\d{2}-\d{2}$/;

  if (from && !datePattern.test(from)) {
    return res.status(400).json({ error: "Invalid from date format (expected YYYY-MM-DD)" });
  }
  if (to && !datePattern.test(to)) {
    return res.status(400).json({ error: "Invalid to date format (expected YYYY-MM-DD)" });
  }

  const buildRangeFilter = (alias) => {
    const conditions = [];
    const params = [];
    if (from) {
      conditions.push(`${alias}.load_date >= ?`);
      params.push(from);
    }
    if (to) {
      conditions.push(`${alias}.load_date <= ?`);
      params.push(to);
    }
    return { conditions, params };
  };

  const { conditions, params } = buildRangeFilter("r");
  const { conditions: r2Conditions, params: r2Params } = buildRangeFilter("r2");
  const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const andClause = conditions.length ? `AND ${conditions.join(" AND ")}` : "";
  const r2AndClause = r2Conditions.length ? `AND ${r2Conditions.join(" AND ")}` : "";

  const [[globalSummary]] = await db.query(`
    SELECT
      COALESCE(SUM(CASE WHEN end_date IS NULL THEN 1 ELSE 0 END), 0)                          AS active,
      COALESCE(SUM(CASE WHEN end_date IS NOT NULL AND scanned_at IS NULL THEN 1 ELSE 0 END), 0) AS in_development,
      DATE_FORMAT(MIN(load_date), '%Y-%m-%d')                                                 AS first_load_date
    FROM rolls
  `);

  const [[rangeSummary]] = await db.query(
    `
    SELECT
      COUNT(*)                                                                  AS total,
      COALESCE(SUM(CASE WHEN r.scanned_at IS NOT NULL THEN 1 ELSE 0 END), 0)    AS finished
    FROM rolls r
    ${whereClause}
    `,
    params
  );

  const summary = {
    active: globalSummary.active,
    in_development: globalSummary.in_development,
    finished: rangeSummary.finished,
    total: rangeSummary.total,
  };

  const [perCamera] = await db.query(
    `
    SELECT c.model, COUNT(r.id) AS total
    FROM rolls r
    JOIN cameras c ON r.camera_id = c.id
    ${whereClause}
    GROUP BY c.id, c.model
    ORDER BY total DESC
    `,
    params
  );

  const [perMonth] = await db.query(
    `
    SELECT DATE_FORMAT(r.load_date, '%Y-%m') AS month, COUNT(*) AS count
    FROM rolls r
    ${whereClause}
    GROUP BY month
    ORDER BY month
    `,
    params
  );

  const [perFilm] = await db.query(
    `
    SELECT f.name, f.format, COUNT(r.id) AS count
    FROM rolls r
    JOIN film_types f ON r.film_type_id = f.id
    ${whereClause}
    GROUP BY f.id, f.name, f.format
    ORDER BY count DESC
    LIMIT 10
    `,
    params
  );

  const [formatSplit] = await db.query(
    `
    SELECT f.format, COUNT(r.id) AS count
    FROM rolls r
    JOIN film_types f ON r.film_type_id = f.id
    ${whereClause}
    GROUP BY f.format
    `,
    params
  );

  const [perLab] = await db.query(
    `
    SELECT
      (
        SELECT r2.lab_name
        FROM rolls r2
        WHERE r2.lab_name IS NOT NULL
          AND LOWER(TRIM(r2.lab_name)) = grouped.lab_key
          ${r2AndClause}
        GROUP BY r2.lab_name
        ORDER BY COUNT(*) DESC, r2.lab_name ASC
        LIMIT 1
      ) AS lab,
      grouped.count,
      grouped.at_lab,
      grouped.avg_days
    FROM (
      SELECT
        LOWER(TRIM(r.lab_name)) AS lab_key,
        COUNT(*) AS count,
        COALESCE(SUM(CASE WHEN r.scanned_at IS NULL THEN 1 ELSE 0 END), 0) AS at_lab,
        ROUND(AVG(CASE WHEN r.scanned_at IS NOT NULL AND r.sent_to_lab_date IS NOT NULL THEN DATEDIFF(r.scanned_at, r.sent_to_lab_date) END), 1) AS avg_days
      FROM rolls r
      WHERE r.lab_name IS NOT NULL ${andClause}
      GROUP BY LOWER(TRIM(r.lab_name))
    ) AS grouped
    ORDER BY grouped.count DESC
    `,
    [...r2Params, ...params]
  );

  res.json({
    summary,
    perCamera,
    perMonth,
    perFilm,
    formatSplit,
    perLab,
    range: {
      from,
      to,
      first_load_date: globalSummary.first_load_date ?? null,
    },
  });
});

router.get("/active", async (_req, res) => {
  const [rows] = await db.query(`
    SELECT r.*, c.model, f.name AS film_name, f.iso, f.expiration_date
    FROM rolls r
    JOIN cameras c ON r.camera_id = c.id
    JOIN film_types f ON r.film_type_id = f.id
    WHERE r.end_date IS NULL
  `);
  res.json(rows);
});

router.post("/", async (req, res) => {
  const { camera_id, film_type_id, load_date } = req.body;

  const [[activeRoll]] = await db.query(
    "SELECT id FROM rolls WHERE camera_id = ? AND end_date IS NULL",
    [camera_id]
  );
  if (activeRoll) {
    return res.status(400).json({ error: "Camera already has an active roll" });
  }

  await db.query(
    "INSERT INTO rolls (camera_id, film_type_id, load_date) VALUES (?, ?, ?)",
    [camera_id, film_type_id, load_date]
  );

  await db.query(
    "UPDATE film_types SET quantity = GREATEST(0, quantity - 1) WHERE id = ?",
    [film_type_id]
  );

  res.status(201).end();
});

router.put("/:id/finish", async (req, res) => {
  const { end_date } = req.body;
  await db.query(
    "UPDATE rolls SET end_date = ? WHERE id = ?",
    [end_date, req.params.id]
  );
  res.end();
});

// --- New endpoints ---

// Development tab: finished rolls not yet scanned
router.get("/development", async (_req, res) => {
  const [rows] = await db.query(`
    SELECT r.*, c.model, f.name AS film_name, f.iso, f.format, f.expiration_date
    FROM rolls r
    JOIN cameras c ON r.camera_id = c.id
    JOIN film_types f ON r.film_type_id = f.id
    WHERE r.end_date IS NOT NULL AND r.scanned_at IS NULL
    ORDER BY r.end_date DESC
  `);
  res.json(rows);
});

// History tab: fully completed rolls
router.get("/history", async (_req, res) => {
  const [rows] = await db.query(`
    SELECT r.*, c.model, f.name AS film_name, f.iso, f.format, f.expiration_date
    FROM rolls r
    JOIN cameras c ON r.camera_id = c.id
    JOIN film_types f ON r.film_type_id = f.id
    WHERE r.scanned_at IS NOT NULL
    ORDER BY r.scanned_at DESC
  `);
  res.json(rows);
});

// Record lab delivery
router.put("/:id/send-to-lab", async (req, res) => {
  const { lab_name, sent_to_lab_date } = req.body;
  if (!lab_name || !sent_to_lab_date) {
    return res.status(400).json({ error: "lab_name and sent_to_lab_date are required" });
  }
  await db.query(
    "UPDATE rolls SET lab_name = ?, sent_to_lab_date = ? WHERE id = ?",
    [lab_name, sent_to_lab_date, req.params.id]
  );
  res.end();
});

// Mark roll as scanned / returned
router.put("/:id/mark-scanned", async (req, res) => {
  const { scanned_at } = req.body;
  if (!scanned_at) {
    return res.status(400).json({ error: "scanned_at is required" });
  }
  await db.query(
    "UPDATE rolls SET scanned_at = ? WHERE id = ?",
    [scanned_at, req.params.id]
  );
  res.end();
});

router.delete("/:id", async (req, res) => {
  const [[roll]] = await db.query(
    "SELECT id, end_date, scanned_at FROM rolls WHERE id = ?",
    [req.params.id]
  );
  if (!roll) return res.status(404).json({ error: "Roll not found" });
  if (!roll.end_date) return res.status(400).json({ error: "Use /unload for active rolls" });
  if (roll.scanned_at) return res.status(400).json({ error: "Cannot delete a roll that is already in history" });

  await db.query("DELETE FROM rolls WHERE id = ?", [req.params.id]);
  res.status(204).end();
});

router.delete("/:id/unload", async (req, res) => {
  const [[roll]] = await db.query(
    "SELECT id, film_type_id, end_date FROM rolls WHERE id = ?",
    [req.params.id]
  );
  if (!roll) return res.status(404).json({ error: "Roll not found" });
  if (roll.end_date) return res.status(400).json({ error: "Cannot unload a finished roll" });

  await db.query(
    "UPDATE film_types SET quantity = quantity + 1 WHERE id = ?",
    [roll.film_type_id]
  );
  await db.query("DELETE FROM rolls WHERE id = ?", [req.params.id]);
  res.status(204).end();
});

// Update NAS backup status
router.put("/:id/nas-backup", async (req, res) => {
  const { uploaded_to_nas } = req.body;
  if (uploaded_to_nas === undefined) {
    return res.status(400).json({ error: "uploaded_to_nas is required" });
  }
  await db.query(
    "UPDATE rolls SET uploaded_to_nas = ? WHERE id = ?",
    [uploaded_to_nas ? 1 : 0, req.params.id]
  );
  res.end();
});

export default router;
