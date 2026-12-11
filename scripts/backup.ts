import { DatabaseSync, backup } from "node:sqlite";
import { existsSync } from "node:fs";

const source = process.env.DATABASE_PATH ?? "data/translator.sqlite";
const destination = process.argv[2];
if (!destination || existsSync(destination)) throw new Error("Choose a new backup filename");
const db = new DatabaseSync(source, { readOnly: true });
try {
  await backup(db, destination);
  const copy = new DatabaseSync(destination, { readOnly: true });
  try {
    const result = copy.prepare("PRAGMA quick_check").get();
    if (result?.quick_check !== "ok" || copy.prepare("PRAGMA foreign_key_check").get()) throw new Error("Backup verification failed");
    console.info("SQLite backup verified.");
  } finally { copy.close(); }
} finally { db.close(); }
