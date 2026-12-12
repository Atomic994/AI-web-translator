import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";

export async function verifyDockerAdmin(origin: string, composeArgs: string[]) {
  const credentials = execFileSync("docker", ["compose", ...composeArgs, "exec", "-T", "api",
    "npm", "--silent", "run", "admin:initial-password"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const initialName = credentials.match(/^Username: ([\w.-]+)$/m)?.[1];
  const temporary = credentials.match(/^Temporary password: ([\w-]{43})$/m)?.[1];
  assert.ok(initialName && temporary, "The terminal should return an initial administrator and temporary password");
  const username = "release-owner";
  const password = randomBytes(24).toString("base64url");
  const request = (route: string, method: string, data?: object, cookie = "") => fetch(origin + "/api" + route, {
    method, headers: { Origin: origin, "Content-Type": "application/json", Cookie: cookie },
    body: data && JSON.stringify(data),
  });
  const login = (username: string, password: string) => request("/auth/login", "POST", { username, password });
  const session = (response: Response) => response.headers.get("set-cookie")?.split(";")[0] ?? "";

  const first = await login(initialName, temporary);
  assert.equal(first.status, 200, "Temporary administrator sign-in");
  const original = await first.json();
  assert.equal(original.adminSetup, "password");
  const restricted = session(first);
  assert.ok(restricted);
  assert.equal((await request("/admin/providers", "GET", undefined, restricted)).status, 403);
  const setup = await request("/auth/admin-setup", "POST", { username, password, confirmPassword: password }, restricted);
  assert.equal(setup.status, 200, "Complete setup with a new name and password");
  assert.deepEqual(await setup.json(), { signInAgain: true });
  assert.equal((await request("/auth/me", "GET", undefined, restricted)).status, 401);
  assert.equal((await login(initialName, temporary)).status, 401, "Replaced credentials must fail");
  const signedIn = await login(username, password);
  assert.equal(signedIn.status, 200);
  const account = await signedIn.json();
  assert.equal(account.id, original.id);
  assert.equal(account.role, "admin");
  assert.equal(account.adminSetup, undefined);
  const admin = session(signedIn);
  assert.ok(admin);
  assert.equal((await request("/admin/providers", "GET", undefined, admin)).status, 200);
  console.info("Docker administrator initialization, credential replacement, and administrator access passed.");
  return admin;
}

if (import.meta.main) await verifyDockerAdmin("http://localhost:8080", process.argv.slice(2));
