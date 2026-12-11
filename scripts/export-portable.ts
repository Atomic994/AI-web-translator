import { closeSync, openSync, writeSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

const source = process.env.DATABASE_PATH ?? "data/translator.sqlite";
const destination = process.argv[2];
if (!destination) throw new Error("Provide a new SQL destination");
const db = new DatabaseSync(source, { readOnly: true });
const ignored = new Set(["schema_migrations", "d1_migrations"]);
const identifier = (value: string) => '"' + value.replaceAll('"', '""') + '"';
function literal(value: unknown) {
  if (value === null) return "NULL";
  if (typeof value === "number" || typeof value === "bigint") return String(value);
  if (typeof value === "string") return `CAST(X'${Buffer.from(value, "utf8").toString("hex")}' AS TEXT)`;
  if (value instanceof Uint8Array) return "X'" + Buffer.from(value).toString("hex") + "'";
  throw new Error("Unsupported SQLite value");
}

try {
  db.exec("BEGIN");
  if (db.prepare("PRAGMA quick_check").get()?.quick_check !== "ok" || db.prepare("PRAGMA foreign_key_check").get()) {
    throw new Error("Source database integrity check failed");
  }
  const schema = db.prepare(`SELECT type,name,tbl_name,sql FROM sqlite_schema
    WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY rowid`).all()
    .filter(item => !ignored.has(String(item.tbl_name)));
  const version = db.prepare("SELECT name FROM schema_migrations ORDER BY name").all();
  const output = openSync(destination, "wx", 0o600);
  const write = (line: string) => writeSync(output, line + "\n");
  try {
    write("-- Portable translator export. Import into an empty database.");
    write("PRAGMA defer_foreign_keys=ON;");
    for (const entry of schema.filter(item => item.type === "table")) write(entry.sql + ";");
    for (const entry of schema.filter(item => item.type === "table" && !["sessions", "reset_tokens", "rate_limits"].includes(String(item.name)))) {
      const table = identifier(String(entry.name));
      for (const record of db.prepare("SELECT * FROM " + table).iterate()) {
        write(`INSERT INTO ${table} (${Object.keys(record).map(identifier).join(",")}) VALUES (${Object.values(record).map(literal).join(",")});`);
      }
    }
    for (const entry of schema.filter(item => item.type !== "table")) write(entry.sql + ";");
    write("-- Applied migration files: " + version.map(item => item.name).join(", "));
  } finally { closeSync(output); }
  db.exec("COMMIT");
  console.info("Portable SQLite export written. Use an empty target database.");
} finally { db.close(); }
