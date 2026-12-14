// Minimal server: serves public/ and exposes POST /api/query (read-only SQL) backed by Neon.
// The Neon connection string stays on the server (DATABASE_URL in .env or environment).
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// tiny .env loader (no extra dependency)
const envFile = path.join(__dirname, ".env");
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
if (!process.env.DATABASE_URL) {
  console.error("Missing DATABASE_URL (put it in .env)");
  process.exit(1);
}

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 3 });
const PORT = process.env.PORT || 8766;
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css" };

// Only a single SELECT/WITH statement is allowed, and it runs in a READ ONLY transaction.
function isReadOnlySql(sql) {
  const s = sql.trim().replace(/;+\s*$/, "");
  if (s.includes(";")) return false;
  return /^(select|with|values|show|explain)\b/i.test(s);
}

async function runQuery(sql) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN READ ONLY");
    await client.query("SET LOCAL statement_timeout = 10000");
    const r = await client.query(sql);
    await client.query("ROLLBACK");
    return { columns: r.fields.map((f) => f.name), rows: r.rows };
  } catch (e) {
    try { await client.query("ROLLBACK"); } catch {}
    throw e;
  } finally {
    client.release();
  }
}

http
  .createServer(async (req, res) => {
    if (req.method === "POST" && req.url === "/api/query") {
      let body = "";
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 20000) break;
      }
      res.setHeader("content-type", "application/json");
      try {
        const { sql } = JSON.parse(body || "{}");
        if (typeof sql !== "string" || !isReadOnlySql(sql)) {
          res.statusCode = 400;
          return res.end(JSON.stringify({ error: "Only a single read-only SELECT query is allowed" }));
        }
        res.end(JSON.stringify(await runQuery(sql)));
      } catch (e) {
        res.statusCode = 500;
        res.end(JSON.stringify({ error: String(e.message || e) }));
      }
      return;
    }
    const urlPath = req.url.split("?")[0];
    const file = path.join(__dirname, "public", urlPath === "/" ? "index.html" : urlPath);
    if (!file.startsWith(path.join(__dirname, "public")) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.statusCode = 404;
      return res.end("Not found");
    }
    res.setHeader("content-type", MIME[path.extname(file)] || "application/octet-stream");
    fs.createReadStream(file).pipe(res);
  })
  .listen(PORT, () => console.log(`Neon orders app: http://localhost:${PORT}`));
