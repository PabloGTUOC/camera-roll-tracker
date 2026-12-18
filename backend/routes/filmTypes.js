import express from "express";
import { db } from "../db.js";

const router = express.Router();

router.get("/", async (_req, res) => {
  const [rows] = await db.query(
    `SELECT ft.*, COUNT(r.id) AS roll_count
     FROM film_types ft
     LEFT JOIN rolls r ON r.film_type_id = ft.id
     GROUP BY ft.id`
  );
  res.json(rows);
});

router.post("/", async (req, res) => {
  const { name, iso, format, expiration_date, quantity } = req.body;
  await db.query(
    "INSERT INTO film_types (name, iso, format, expiration_date, quantity) VALUES (?, ?, ?, ?, ?)",
    [name, iso, format, expiration_date, quantity ?? 0]
  );
  res.status(201).end();
});

router.put("/:id/quantity", async (req, res) => {
  const { quantity } = req.body;
  if (quantity === undefined || quantity < 0) {
    return res.status(400).json({ error: "Valid quantity is required" });
  }
  await db.query("UPDATE film_types SET quantity = ? WHERE id = ?", [quantity, req.params.id]);
  res.status(200).end();
});

router.put("/:id", async (req, res) => {
  const { name, iso, format, expiration_date, quantity } = req.body;

  if (typeof name !== "string" || !name.trim()) {
    return res.status(400).json({ error: "Name is required" });
  }
  const parsedIso = typeof iso === "boolean" || iso === "" || iso === null ? NaN : Number(iso);
  if (!Number.isInteger(parsedIso) || parsedIso <= 0) {
    return res.status(400).json({ error: "ISO must be a positive integer" });
  }
  if (format !== "35mm" && format !== "120mm") {
    return res.status(400).json({ error: "Format must be 35mm or 120mm" });
  }
  if (typeof expiration_date !== "string" || !expiration_date.trim()) {
    return res.status(400).json({ error: "Expiration date is required" });
  }
  const parsedQuantity =
    typeof quantity === "boolean" || quantity === "" || quantity === null ? NaN : Number(quantity);
  if (!Number.isInteger(parsedQuantity) || parsedQuantity < 0) {
    return res.status(400).json({ error: "Quantity must be an integer >= 0" });
  }

  const [[existing]] = await db.query(
    "SELECT id, format FROM film_types WHERE id = ?",
    [req.params.id]
  );
  if (!existing) {
    return res.status(404).json({ error: "Film type not found" });
  }

  if (existing.format !== format) {
    const [[rollCheck]] = await db.query(
      "SELECT id FROM rolls WHERE film_type_id = ? LIMIT 1",
      [req.params.id]
    );
    if (rollCheck) {
      return res
        .status(409)
        .json({ error: "Cannot change the format of a film type that has rolls" });
    }
  }

  await db.query(
    "UPDATE film_types SET name = ?, iso = ?, format = ?, expiration_date = ?, quantity = ? WHERE id = ?",
    [
      name.trim(),
      parsedIso,
      format,
      expiration_date.trim().slice(0, 10),
      parsedQuantity,
      req.params.id,
    ]
  );
  res.status(200).end();
});

router.delete("/:id", async (req, res) => {
  const [[rollCheck]] = await db.query(
    "SELECT id FROM rolls WHERE film_type_id = ? LIMIT 1",
    [req.params.id]
  );
  if (rollCheck) {
    return res.status(409).json({ error: "Cannot delete a film type that is used by rolls" });
  }
  await db.query("DELETE FROM film_types WHERE id = ?", [req.params.id]);
  res.status(204).end();
});

export default router;
