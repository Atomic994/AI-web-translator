import { readFileSync } from "node:fs";

export function nodeMasterKey() {
  const key = process.env.PROVIDER_MASTER_KEY_FILE
    ? readFileSync(process.env.PROVIDER_MASTER_KEY_FILE, "utf8").trim()
    : process.env.PROVIDER_MASTER_KEY?.trim() ?? "";
  if (!/^[A-Za-z0-9_-]{43}$/.test(key)) throw new Error("Configure a 32-byte base64url PROVIDER_MASTER_KEY");
  return key;
}
