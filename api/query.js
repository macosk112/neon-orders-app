import pg from "pg";

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 3,
});

function isReadOnlySql(sql) {
  const s = sql.trim().replace(/;+\s*$/, "");
  if (!s || s.includes(";")) return false;
  return /^(select|with|values|show|explain)\b/i.test(s);
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  if (!process.env.DATABASE_URL) {
    return res.status(500).json({ error: "Missing DATABASE_URL environment variable" });
  }

  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body || "{}");
    } catch {
      return res.status(400).json({ error: "Invalid JSON body" });
    }
  }

  const sql = body?.sql;
  if (typeof sql !== "string" || !isReadOnlySql(sql)) {
    return res.status(400).json({ error: "Only a single read-only SELECT query is allowed" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN READ ONLY");
    await client.query("SET LOCAL statement_timeout = 10000");
    const r = await client.query(sql);
    await client.query("ROLLBACK");
    return res.status(200).json({
      columns: r.fields.map((f) => f.name),
      rows: r.rows,
    });
  } catch (e) {
    try {
      await client.query("ROLLBACK");
    } catch {}
    return res.status(500).json({ error: String(e?.message || e) });
  } finally {
    client.release();
  }
}
