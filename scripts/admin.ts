import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bootstrap, bootstrapSQL } from "../server/src/auth.ts";
import { password, username } from "../server/src/common.ts";
import { sqlite } from "../server/src/db/sqlite.ts";
import { hashPassword } from "../server/src/security.ts";

async function readPassword() {
  if (!process.stdin.isTTY) return readFileSync(0, "utf8").replace(/\r?\n$/, "");
  process.stderr.write("Administrator password (hidden): ");
  const input = process.stdin;
  input.setRawMode(true);
  input.setEncoding("utf8");
  input.resume();
  return new Promise<string>((resolve, reject) => {
    let value = "";
    const listen = (chunk: string) => {
      for (const char of chunk) {
        if (char === "\u0003" || char === "\r" || char === "\n") {
          input.off("data", listen);
          input.setRawMode(false);
          input.pause();
          process.stderr.write("\n");
          if (char === "\u0003") reject(new Error("Cancelled"));
          else resolve(value);
          return;
        }
        if (char === "\u007f" || char === "\b") value = [...value].slice(0, -1).join("");
        else if (char >= " " && value.length <= 128) value += char;
      }
    };
    input.on("data", listen);
  });
}

async function main() {
  const [, , mode, name, flag] = process.argv;
  if (mode !== "node" && mode !== "cf") throw new Error("Choose node or cf");
  const user = username.safeParse(name);
  if (!user.success) throw new Error("Pass a valid administrator username");
  const pass = password.safeParse(await readPassword());
  if (!pass.success) throw new Error("Password length must be 12–128 characters");
  if (mode === "node") {
    const { db, connection } = sqlite(process.env.DATABASE_PATH ?? "data/translator.sqlite");
    try {
      console.info(await bootstrap(db, user.data, pass.data) ? "Administrator created." : "Administrator already exists.");
    } finally { connection.close(); }
    return;
  }

  if (flag && flag !== "--remote" && flag !== "--local") throw new Error("Use --local or --remote");
  const escaped = (value: string) => "'" + value.replaceAll("'", "''") + "'";
  const values = [escaped(randomUUID()), escaped(user.data), escaped(await hashPassword(pass.data)), String(Date.now())];
  let index = 0;
  const sql = bootstrapSQL.replace(/\?/g, () => values[index++]);
  const dir = mkdtempSync(join(tmpdir(), "translator-admin-"));
  try {
    chmodSync(dir, 0o700);
    const file = join(dir, "bootstrap.sql");
    writeFileSync(file, sql + ";", { mode: 0o600 });
    const cli = new URL("../node_modules/wrangler/bin/wrangler.js", import.meta.url);
    const { fileURLToPath } = await import("node:url");
    const config = process.env.CLOUDFLARE_ADMIN_CONFIG;
    const result = execFileSync(process.execPath,
      [fileURLToPath(cli), "d1", "execute", "DB", flag ?? "--local", "--json", "--file", file, ...(config ? ["--config", config] : [])],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    const rows = JSON.parse(result);
    console.info(rows[0]?.meta?.changes === 0 ? "Administrator already exists." : "Administrator initialization SQL executed.");
  } catch {
    throw new Error("D1 initialization failed. Check Wrangler authentication, bindings and migrations.");
  } finally {
    rmSync(join(dir, "bootstrap.sql"), { force: true });
    rmSync(dir, { force: true, recursive: true });
  }
}
main().catch(error => {
  console.error(error instanceof Error ? error.message : "Administrator initialization failed");
  process.exitCode = 1;
});
