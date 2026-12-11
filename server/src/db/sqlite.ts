import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { Database, Value } from "./index.ts";

export function sqlite(path: string) {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const connection = new DatabaseSync(path);
  connection.exec("PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON");
  connection.exec("CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY)");
  const folder = new URL("../../../migrations/", import.meta.url);
  function transaction<T>(fn: () => T) {
    connection.exec("BEGIN IMMEDIATE");
    try {
      const result = fn();
      connection.exec("COMMIT");
      return result;
    } catch (error) {
      connection.exec("ROLLBACK");
      throw error;
    }
  }

  for (const name of readdirSync(folder).filter(name => /^\d+_.+\.sql$/.test(name)).sort()) {
    transaction(() => {
      if (!connection.prepare("SELECT name FROM schema_migrations WHERE name=?").get(name)) {
        connection.exec(readFileSync(new URL(name, folder), "utf8"));
        connection.prepare("INSERT INTO schema_migrations VALUES (?)").run(name);
      }
    });
  }

  const run = (sql: string, values: Value[]) => Number(connection.prepare(sql).run(...values).changes);
  const db: Database = {
    async all<T>(sql: string, ...values: Value[]) { return connection.prepare(sql).all(...values) as T[]; },
    async run(sql, ...values) { return run(sql, values); },
    async batch(queries) { return transaction(() => queries.map(([sql, ...values]) => run(sql, values))); },
  };
  return { db, connection };
}
