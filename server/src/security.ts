import { argon2id } from "@noble/hashes/argon2.js";
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const parameters = "m=19456,t=2,p=1";
const scheme = "argon2id-v1";
const dummyHash = `${scheme}$${parameters}$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA`;

const base64 = (value: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(value)))
  .replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
const bytes = (value: string) => Uint8Array.from(atob(value.replaceAll("-", "+").replaceAll("_", "/")), c => c.charCodeAt(0));
const random = (size: number) => crypto.getRandomValues(new Uint8Array(size));
export const token = (size = 32) => base64(random(size));
export const digest = async (value: string) => base64(await crypto.subtle.digest("SHA-256", encoder.encode(value)));

async function derive(password: string, salt: Uint8Array<ArrayBuffer>) {
  return argon2id(encoder.encode(password), salt, { m: 19 * 1024, t: 2, p: 1, dkLen: 32 });
}

export async function hashPassword(password: string) {
  const salt = random(16);
  return `${scheme}$${parameters}$${base64(salt)}$${base64(await derive(password, salt))}`;
}

export async function verifyPassword(password: string, hash?: string) {
  const [name, rounds, salt, expected] = (hash ?? dummyHash).split("$");
  if (name !== scheme || rounds !== parameters) return false;
  const derived = await derive(password, bytes(salt));
  const stored = bytes(expected);
  let difference = stored.length ^ derived.length;
  for (let i = 0; i < derived.length; i++) difference |= derived[i] ^ (stored[i] ?? 0);
  return Boolean(hash) && difference === 0;
}

async function encryptionKey(masterKey: string) {
  const key = bytes(masterKey.trim());
  if (key.length !== 32) throw new Error("invalid_master_key");
  return crypto.subtle.importKey("raw", key, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function encryptSecret(masterKey: string, id: string, value: string) {
  const iv = random(12);
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: encoder.encode(id) }, await encryptionKey(masterKey), encoder.encode(value),
  );
  return `v1.${base64(iv)}.${base64(ciphertext)}`;
}

export async function decryptSecret(masterKey: string, id: string, value: string) {
  const [version, iv, ciphertext] = value.split(".");
  if (version !== "v1") throw new Error("unknown_key_version");
  return decoder.decode(await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: bytes(iv), additionalData: encoder.encode(id) }, await encryptionKey(masterKey), bytes(ciphertext),
  ));
}
