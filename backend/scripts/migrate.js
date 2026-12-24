const fs = require("node:fs");
const path = require("node:path");
const { pool, query } = require("../src/config/db");
const logger = require("../src/utils/logger");

const candidates = [
  path.resolve(__dirname, "../database/schema.sql"),
  path.resolve(__dirname, "../../database/schema.sql"),
  "/app/database/schema.sql",
];

const findSchema = () => {
  const found = candidates.find((candidate) => fs.existsSync(candidate));
  if (!found) throw new Error(`schema.sql not found in: ${candidates.join(", ")}`);
  return found;
};

const applyMigrations = async (schemaFile) => {
  const dir = path.join(path.dirname(schemaFile), "migrations");
  if (!fs.existsSync(dir)) return [];
  const files = fs.readdirSync(dir).filter((file) => file.endsWith(".sql")).sort();
  if (!files.length) return [];

  const client = await pool.connect();
  const applied = [];
  try {
    await client.query(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
         name       VARCHAR(255) PRIMARY KEY,
         applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
       )`,
    );
    for (const file of files) {
      const exists = await client.query("SELECT 1 FROM schema_migrations WHERE name = $1", [file]);
      if (exists.rows.length) continue;
      const sql = fs.readFileSync(path.join(dir, file), "utf8");
      try {
        await client.query("BEGIN");
        await client.query(sql);
        await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [file]);
        await client.query("COMMIT");
        applied.push(file);
        logger.info("Migration applied", { file });
      } catch (error) {
        await client.query("ROLLBACK");
        throw new Error(`Migration ${file} failed: ${error.message}`);
      }
    }
  } finally {
    client.release();
  }
  return applied;
};

const run = async () => {
  const file = findSchema();
  const sql = fs.readFileSync(file, "utf8");
  await query(sql);
  const applied = await applyMigrations(file);
  const tables = await query(
    `SELECT count(*)::int AS total FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`,
  );
  const views = await query(
    `SELECT count(*)::int AS total FROM information_schema.views WHERE table_schema = 'public'`,
  );
  logger.info("Database schema applied", { file, migrationsApplied: applied, tables: tables.rows[0].total, views: views.rows[0].total });
  await pool.end();
};

run().catch(async (error) => {
  logger.error("Migration failed", { error: error.message });
  await pool.end().catch(() => {});
  process.exit(1);
});
