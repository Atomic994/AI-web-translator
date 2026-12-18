import { readFileSync } from "node:fs";
import { text } from "node:stream/consumers";
import { deflateSync } from "node:zlib";
import { expect, test, type APIRequestContext, type Page, type Playwright } from "@playwright/test";
import { password } from "../fixtures.ts";
import { browserAdminSession, unsplashCollection, unsplashKey } from "../unsplash-fixture.ts";
import { localLoginCovers } from "../../src/lib/loginBackground.ts";

const origin = "http://localhost:5270";
const headers = { Origin: origin };
const localCover = "**/login-cover/*.svg";
const remoteCover = "https://images.unsplash.com/**";
const coverFixture = "tests/unsplash-cover.webp";
const adminState = { name: "translator", value: browserAdminSession, url: origin };
const html = (page: Page) => page.locator("html");

function fixturePng(width: number, height: number) {
  function crc32(bytes: Buffer) {
    let value = 0xffffffff;
    for (const byte of bytes) {
      value ^= byte;
      for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    return (value ^ 0xffffffff) >>> 0;
  }
  function chunk(type: string, data: Buffer) {
    const name = Buffer.from(type);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const checksum = Buffer.alloc(4);
    checksum.writeUInt32BE(crc32(Buffer.concat([name, data])));
    return Buffer.concat([length, name, data, checksum]);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  const row = Buffer.alloc(1 + width * 3, 112);
  row[0] = 0;
  const pixels = Buffer.alloc(row.length * height);
  for (let y = 0; y < height; y++) row.copy(pixels, y * row.length);
  return Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), chunk("IHDR", header),
    chunk("IDAT", deflateSync(pixels)), chunk("IEND", Buffer.alloc(0))]);
}

function adminRequest(playwright: Playwright) {
  return playwright.request.newContext({ baseURL: origin, extraHTTPHeaders: { ...headers, Cookie: `translator=${browserAdminSession}` } });
}
async function invite(admin: APIRequestContext) {
  const response = await admin.post("/api/admin/invites", { data: { maxUses: 1 } });
  expect(response.status()).toBe(201);
  return (await response.json())[0].code as string;
}
async function createMember(page: Page, admin: APIRequestContext) {
  const username = "v3-" + crypto.randomUUID().slice(0, 10);
  const response = await page.request.post("/api/auth/register", {
    headers, data: { username, password, confirmPassword: password, inviteCode: await invite(admin) },
  });
  expect(response.status()).toBe(201);
  return username;
}
async function signIn(page: Page, username: string, newPassword = password) {
  await page.getByLabel("Username", { exact: true }).fill(username);
  await page.getByLabel("Password", { exact: true }).fill(newPassword);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

test("a temporary administrator must finish setup and can rename the account", async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/login");
  const original = `setup-${info.project.name}`;
  const renamed = `ready-${info.project.name}`;
  const newPassword = `${password} changed`;
  await signIn(page, original);
  await expect(page.getByRole("heading", { name: "Set up your administrator account" })).toBeVisible();
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Set up your administrator account" })).toBeVisible();
  await expect(page.getByLabel("New password", { exact: true })).toHaveAttribute("required", "");
  await expect(page.getByLabel("Username", { exact: true })).toHaveValue(original);
  await page.getByLabel("Username", { exact: true }).fill(renamed);
  await page.getByLabel("New password", { exact: true }).fill(newPassword);
  await page.getByLabel("Confirm password", { exact: true }).fill(newPassword);
  await page.getByRole("button", { name: "Save and continue" }).click();
  await expect(page.getByRole("status")).toContainText("Setup complete");
  await signIn(page, renamed, newPassword);
  await expect(page.getByRole("heading", { name: "Text translation" })).toBeVisible();
  await expect(page.getByRole("button", { name: `Account menu for ${renamed}` })).toBeVisible();
});

test("auth splits at 768 pixels, fetches one desktop asset and tolerates missing backgrounds", async ({ page }) => {
  await page.setViewportSize({ width: 767, height: 844 });
  const photos: string[] = [];
  page.on("request", request => {
    if (request.url().includes("/login-cover/") || request.url().startsWith("https://images.unsplash.com/")) photos.push(request.url());
  });
  for (const [path, title] of [["/login", "Sign in"], ["/register", "Create an account"], ["/reset-password", "Reset password"]]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
    await expect(page.locator(".auth-backdrop img")).toHaveCount(0);
  }
  expect(photos).toEqual([]);
  for (const [index, name] of [...localLoginCovers, localLoginCovers[0]].entries()) {
    const [width, height] = [[768, 1024], [1440, 900], [1920, 1080]][index % 3];
    await page.goto("about:blank");
    await page.setViewportSize({ width, height });
    photos.length = 0;
    await page.goto("/login");
    const cover = page.locator(".auth-backdrop img");
    await expect(cover).toHaveAttribute("src", `/login-cover/${name}.svg`);
    await expect.poll(() => cover.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    expect(photos).toHaveLength(1);
    expect((await page.locator(".auth-backdrop").boundingBox())?.width).toBeCloseTo(Math.min(width * 0.6, width - 340), 0);
    expect((await page.getByRole("heading", { level: 1 }).boundingBox())?.width).toBeLessThanOrEqual(334);
  }
  await page.route("**/login-cover/reading-desk.svg", route => route.abort());
  await page.reload();
  await expect(page.locator(".auth-backdrop img")).toHaveAttribute("src", /coastal-lines/);
  await page.route(localCover, route => route.abort());
  await page.goto("/login");
  await expect(page.getByLabel("Username", { exact: true })).toBeEditable();
  await expect(page.locator(".auth-backdrop img")).toHaveCount(0);
  await page.setViewportSize({ width: 320, height: 640 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.goto("/register");
  await page.getByLabel("Password", { exact: true }).focus();
  await page.setViewportSize({ width: 320, height: 350 });
  const submit = page.getByRole("button", { name: "Create an account" });
  await submit.scrollIntoViewIfNeeded();
  await expect(submit).toBeInViewport();
});

test("login shows a backdrop while the session and site checks are pending", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  let releaseSession = () => {};
  let releaseSite = () => {};
  const sessionGate = new Promise<void>(resolve => { releaseSession = resolve; });
  const siteGate = new Promise<void>(resolve => { releaseSite = resolve; });
  await page.route("**/api/auth/me", async route => {
    await sessionGate;
    await route.continue();
  });
  await page.route("**/api/site", async route => {
    await siteGate;
    await route.continue();
  });
  try {
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("status")).toContainText("Loading");
    const cover = page.locator(".auth-backdrop img");
    await expect(cover).toHaveAttribute("src", /\/login-cover\/.+\.svg$/);
    await expect.poll(() => cover.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    releaseSession();
    await expect(page.getByRole("heading", { name: "Sign in", exact: true })).toBeVisible();
    await expect(cover).toHaveAttribute("src", /\/login-cover\/.+\.svg$/);
    releaseSite();
    await expect(cover).toHaveAttribute("src", /\/login-cover\/.+\.svg$/);
  } finally {
    releaseSession();
    releaseSite();
  }
});

test("auth handles closed registration, bad credentials and a one-time password reset", async ({ page, playwright }) => {
  const admin = await adminRequest(playwright);
  try {
    const username = await createMember(page, admin);
    const users = await (await admin.get(`/api/admin/users?q=${username}`)).json();
    const reset = await admin.post(`/api/admin/users/${users[0].id}/reset-password`);
    expect(reset.ok()).toBeTruthy();
    const { token } = await reset.json();
    await page.route("**/api/site", async route => {
      const response = await route.fetch();
      await route.fulfill({ response, json: { ...await response.json(), registration: false } });
    });
    await page.goto("/register");
    await expect(page.getByRole("status")).toContainText("Invitation registration is currently closed");
    await expect(page.getByRole("button", { name: "Create an account" })).toHaveCount(0);
    await page.getByRole("link", { name: "Back to sign in" }).click();
    await expect(page.getByRole("link", { name: "Register with invitation" })).toHaveCount(0);
    const passwordField = page.getByLabel("Password", { exact: true });
    await expect(passwordField).toHaveAttribute("autocomplete", "current-password");
    await passwordField.fill("fixture");
    await page.getByRole("button", { name: "Show password" }).press("Enter");
    await expect(passwordField).toHaveAttribute("type", "text");
    await page.getByRole("button", { name: "Hide password" }).press("Enter");
    await expect(passwordField).toHaveAttribute("type", "password");
    await signIn(page, username, "wrong-password");
    await expect(page.getByRole("alert")).toContainText("Incorrect username or password");
    await expect(page.getByLabel("Username", { exact: true })).toHaveValue(username);
    await expect(passwordField).toBeEmpty();
    await page.getByRole("link", { name: "Use a reset token" }).click();
    await expect(passwordField).toHaveAttribute("autocomplete", "new-password");
    const newPassword = password + " reset";
    await page.locator("[name=token]").fill(token);
    await passwordField.fill(newPassword);
    await page.getByLabel("Confirm password").fill(newPassword);
    await page.getByRole("button", { name: "Reset password" }).click();
    await expect(page.getByRole("status")).toContainText("Password reset");
    await signIn(page, username, newPassword);
    await expect(page.getByRole("heading", { name: "Text translation" })).toBeVisible();
    await expect(page.getByText(/Source text is sent|Remaining today/)).toHaveCount(0);
    expect((await page.request.post("/api/auth/reset-password", {
      headers, data: { token, password, confirmPassword: password },
    })).status()).toBe(400);
  } finally { await admin.dispose(); }
});

test("classic is the default, explicit palettes survive refresh and account switching", async ({ page, playwright }) => {
  const admin = await adminRequest(playwright);
  try {
    await page.goto("/login");
    const icon = page.locator('link[data-palette-icon="svg"]');
    const fallbackIcon = page.locator('link[data-palette-icon="png"]');
    await expect(html(page)).toHaveAttribute("data-palette", "classic");
    await expect(page.getByRole("heading", { name: "Sign in" })).toHaveCSS("color", "rgb(8, 66, 160)");
    await expect(icon).toHaveAttribute("href", /favicon-classic\.svg$/);
    const guestTheme = page.getByRole("combobox", { name: "Theme", exact: true });
    await guestTheme.click();
    await expect(page.getByRole("option")).toHaveCount(9);
    await page.getByRole("option", { name: "Rose", exact: true }).click();
    await page.reload();
    await expect(html(page)).toHaveAttribute("data-palette", "rose");
    await expect(page.getByRole("heading", { name: "Sign in" })).toHaveCSS("color", "rgb(161, 55, 96)");
    await expect(fallbackIcon).toHaveAttribute("href", /favicon-rose\.png$/);
    const accountA = await createMember(page, admin);
    await page.goto("/settings?section=appearance");
    const theme = (name: string) => page.getByRole("button", { name, exact: true });
    const saved = page.getByRole("status").filter({ hasText: /^Saved$/ });
    await expect(page.getByRole("group", { name: "Theme", exact: true }).getByRole("button")).toHaveCount(9);
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(html(page)).toHaveAttribute("data-palette", "classic");
    await expect(html(page)).not.toHaveClass("dark");
    await theme("Warm orange").click();
    await expect(saved).toBeVisible();
    await page.reload();
    await expect(html(page)).toHaveAttribute("data-palette", "system");
    await expect(html(page)).toHaveClass("dark");
    await expect(icon).toHaveAttribute("href", /favicon-dark\.svg$/);
    await page.emulateMedia({ colorScheme: "light" });
    await expect(html(page)).not.toHaveClass("dark");
    for (const [name, palette, dark] of [
      ["Light · Lavender", "lavender", false], ["Dark", "dark", true], ["Sage", "sage", false],
      ["Warm sand", "sand", false], ["Midnight blue", "midnight", true],
      ["Rose", "rose", false], ["Ocean teal", "ocean", false],
    ] as const) {
      await theme(name).click();
      await expect(saved).toBeVisible();
      await expect(html(page)).toHaveAttribute("data-palette", palette);
      await expect.poll(() => html(page).evaluate(node => node.classList.contains("dark"))).toBe(dark);
      await expect(theme(name)).toHaveAttribute("aria-pressed", "true");
      await expect(icon).toHaveAttribute("href", new RegExp(`favicon-${palette}\\.svg$`));
      const asset = await page.request.get((await icon.getAttribute("href"))!);
      expect(asset.headers()["content-type"]).toMatch(/image\/svg\+xml/);
    }
    await page.emulateMedia({ colorScheme: "dark" });
    await theme("Sage").click();
    await expect(saved).toBeVisible();
    await expect(html(page)).not.toHaveClass("dark");
    await page.route("**/api/me/preferences", route => route.request().method() === "PATCH"
      ? route.fulfill({ status: 503, json: { error: { code: "request_failed" } } })
      : route.continue());
    await theme("Dark").click();
    await expect(page.getByRole("alert")).toContainText("Save failed");
    await expect(html(page)).toHaveAttribute("data-palette", "sage");
    await page.unroute("**/api/me/preferences");
    await theme("Dark").click();
    await theme("Warm sand").click();
    await theme("Midnight blue").click();
    await expect(saved).toBeVisible();

    await expect(page.getByRole("heading", { name: "Workspace background" })).toHaveCount(0);
    const userId = (await (await page.request.get("/api/auth/me")).json()).id;
    await page.evaluate(id => localStorage.setItem(`translator.appearance.${id}`, JSON.stringify({
      palette: "midnight", wallpaper: { kind: "solid", color: "#ff0000", strength: 35 },
    })), userId);
    await page.getByRole("link", { name: "Close settings" }).click();
    await expect(page.locator(".workspace-main .workspace-wallpaper")).toHaveCount(0);
    await page.reload();
    await expect(html(page)).toHaveAttribute("data-palette", "midnight");
    const secondTab = await page.context().newPage();
    await secondTab.goto("/settings?section=appearance");
    await expect(html(secondTab)).toHaveAttribute("data-palette", "midnight");
    await page.getByRole("button", { name: `Account menu for ${accountA}` }).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    await expect(html(page)).toHaveAttribute("data-palette", "midnight");
    await expect(icon).toHaveAttribute("href", /favicon-midnight\.svg$/);
    await expect(secondTab.getByRole("heading", { name: "Sign in" })).toBeVisible();
    await expect(html(secondTab)).toHaveAttribute("data-palette", "midnight");
    await secondTab.close();

    const accountB = await createMember(page, admin);
    await page.evaluate(() => {
      sessionStorage.removeItem("translator.appearance.session");
      sessionStorage.setItem("fixture.v5.holdPreferences", "1");
    });
    await page.addInitScript(() => {
      if (!sessionStorage.getItem("fixture.v5.holdPreferences")) return;
      sessionStorage.removeItem("fixture.v5.holdPreferences");
      const resume = new Promise<void>(resolve => {
        window.addEventListener("fixture-v5-resume-preferences", () => resolve(), { once: true });
      });
      const fetch = window.fetch.bind(window);
      window.fetch = async (input, init) => {
        const url = new URL(input instanceof Request ? input.url : input, location.href);
        if (url.pathname === "/api/me/preferences") await resume;
        return fetch(input, init);
      };
    });
    try {
      await page.goto("/", { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("status")).toContainText("Loading");
      await expect(html(page)).toHaveAttribute("data-palette", "classic");
      await expect(page.locator("body")).toHaveCSS("background-color", "rgb(252, 253, 255)");
    } finally {
      await page.evaluate(() => window.dispatchEvent(new Event("fixture-v5-resume-preferences")));
    }
    await expect(html(page)).toHaveAttribute("data-palette", "classic");
    await expect(page.locator(".workspace-main .workspace-wallpaper")).toHaveCount(0);
    for (const [width, columns] of [[1440, 2], [768, 2], [390, 1], [320, 1]]) {
      await page.setViewportSize({ width, height: 844 });
      const panels = page.locator(".translation-columns");
      await expect(panels).toBeVisible();
      expect(await panels.evaluate(node => getComputedStyle(node).gridTemplateColumns.split(" ").length)).toBe(columns);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
    await page.getByRole("button", { name: `Account menu for ${accountB}` }).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await signIn(page, accountA);
    await expect(html(page)).toHaveAttribute("data-palette", "midnight");
    await page.goto("/settings?section=appearance");
    await page.getByRole("button", { name: "Restore default appearance" }).click();
    await expect(saved).toBeVisible();
    await expect(html(page)).toHaveAttribute("data-palette", "classic");
    await expect(page.locator(".wallpaper-preview .workspace-wallpaper")).toHaveCount(0);
    await expect(theme("Classic light")).toHaveCSS("outline-color", "rgb(8, 66, 160)");
    await page.reload();
    await expect(theme("Classic light")).toHaveAttribute("aria-pressed", "true");
    await expect(theme("Classic light")).toHaveCSS("outline-color", "rgb(8, 66, 160)");
  } finally { await admin.dispose(); }
});

test("a theme chosen before sign-in is applied and saved to the signing-in account", async ({ page, playwright }) => {
  const admin = await adminRequest(playwright);
  try {
    const username = await createMember(page, admin);
    expect((await page.request.post("/api/auth/logout", { headers })).ok()).toBeTruthy();
    await page.goto("/login");
    await page.getByRole("combobox", { name: "Theme", exact: true }).click();
    await page.getByRole("option", { name: "Ocean teal", exact: true }).click();
    await page.reload();
    await expect(html(page)).toHaveAttribute("data-palette", "ocean");
    await signIn(page, username);
    await expect(page.getByRole("heading", { name: "Text translation" })).toBeVisible();
    await expect(html(page)).toHaveAttribute("data-palette", "ocean");
    await expect(page.locator('link[data-palette-icon="svg"]')).toHaveAttribute("href", /favicon-ocean\.svg$/);
    await page.reload();
    await expect(html(page)).toHaveAttribute("data-palette", "ocean");
    await page.getByRole("button", { name: `Account menu for ${username}` }).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await signIn(page, username);
    await expect(page.getByRole("heading", { name: "Text translation" })).toBeVisible();
    await expect(html(page)).toHaveAttribute("data-palette", "ocean");
  } finally { await admin.dispose(); }
});

test("mobile settings save Classic light against the older preferences API", async ({ page, playwright }) => {
  const admin = await adminRequest(playwright);
  try {
    await createMember(page, admin);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ colorScheme: "light" });
    await page.route("**/api/me/preferences", async route => {
      if (route.request().method() === "PATCH" && Object.hasOwn(route.request().postDataJSON(), "themeExplicit")) {
        return route.fulfill({ status: 400, json: { error: { code: "invalid_input" } } });
      }
      const response = await route.fetch();
      const json = await response.json();
      delete json.themeExplicit;
      await route.fulfill({ response, json });
    });
    await page.goto("/settings?section=appearance");
    await expect(page.getByRole("button", { name: "Warm orange", exact: true })).toHaveAttribute("aria-pressed", "true");
    const classic = page.getByRole("button", { name: "Classic light", exact: true });
    await classic.click();
    await expect(page.getByRole("status").filter({ hasText: /^Saved$/ })).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
    await expect(classic).toHaveAttribute("aria-pressed", "true");
    await expect(classic).toHaveCSS("outline-color", "rgb(8, 66, 160)");
    await page.reload();
    await expect(classic).toHaveAttribute("aria-pressed", "true");
    await expect(classic).toHaveCSS("outline-color", "rgb(8, 66, 160)");
    await page.getByRole("link", { name: "Close settings" }).click();
    await expect(page.getByRole("navigation", { name: "Site navigation" }).getByRole("link", { name: "Translate" }))
      .toHaveCSS("background-color", "rgb(211, 227, 253)");
  } finally { await admin.dispose(); }
});

test("mobile settings navigation restores keyboard focus and site save preserves failed drafts", async ({ page }) => {
  await page.context().addCookies([adminState]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Account menu for e2e-admin" }).click();
  await page.getByRole("menuitem", { name: "Settings" }).click();
  const appearance = page.getByRole("button", { name: "Appearance and language" });
  await expect(appearance).toBeVisible();
  await appearance.press("Enter");
  await expect(page.getByRole("heading", { name: "Appearance and language" })).toBeFocused();
  await page.getByRole("button", { name: "Back to settings" }).click();
  await expect(appearance).toBeFocused();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Appearance and language" })).toBeVisible();

  await page.getByRole("link", { name: "Administration", exact: true }).click();
  await page.getByRole("button", { name: "Site settings", exact: true }).click();
  const site = page.getByRole("button", { name: "Site and registration" });
  await site.click();
  const name = page.getByLabel("Site name");
  const currentName = await name.inputValue();
  const draft = "Fixture site name " + "long ".repeat(12);
  await name.fill(draft);
  await expect(page.getByRole("status")).toContainText("Unsaved changes");
  await page.route("**/api/admin/settings", route => route.request().method() === "PATCH"
    ? route.fulfill({ status: 503, json: { error: { code: "request_failed" } } })
    : route.continue());
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(name).toHaveValue(draft);
  await page.unroute("**/api/admin/settings");
  await name.fill("V3 fixture site");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.reload();
  await expect(name).toHaveValue("V3 fixture site");
  await name.fill(currentName);
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.getByRole("button", { name: "Back to settings" }).click();
  await expect(site).toBeFocused();
});

test("site settings save drafts across all configuration groups", async ({ page }) => {
  await page.context().addCookies([adminState]);
  const endpoint = "/api/admin/settings";
  const original = await page.request.get(endpoint).then(response => response.json());
  try {
    await page.goto("/admin?tab=settings");
    await page.getByLabel("Allow auto-translate after typing").uncheck();
    await page.getByRole("button", { name: "Translation defaults" }).click();
    await page.getByLabel("Default target").selectOption("ja");
    await page.getByRole("button", { name: "Limits, usage and timeouts" }).click();
    await page.getByLabel("Daily requests per user").fill("120");
    await page.getByRole("button", { name: "History retention" }).click();
    await page.getByLabel("History retention days").fill("100");
    await page.getByRole("button", { name: "Sign-in and session security" }).click();
    await page.getByLabel("Maximum sign-in lifetime (hours before re-login)").fill("180");
    await page.getByLabel("Failed-sign-in threshold (attempts)").fill("6");
    await page.getByLabel("Failure window (minutes)").fill("10");
    await page.getByLabel("Temporary lockout (minutes)").fill("30");
    await page.getByRole("button", { name: "Save settings" }).click();
    await expect(page.getByRole("status")).toHaveText("Saved");
    await page.reload();
    await expect(page.getByLabel("Maximum sign-in lifetime (hours before re-login)")).toHaveValue("180");
    expect(await page.request.get(endpoint).then(response => response.json())).toMatchObject({
      autoTranslate: false, targetLanguage: "ja", requestLimit: 120, retentionDays: 100, absoluteHours: 180,
      loginFailureLimit: 6, loginFailureWindowMinutes: 10, loginBlockMinutes: 30,
    });
  } finally {
    expect((await page.request.patch(endpoint, { headers, data: original })).ok()).toBeTruthy();
  }
});

test("startup works with storage disabled and at 320px in Chinese and RTL", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", { get() { throw new DOMException("Storage disabled", "SecurityError"); } });
  });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.goto("/login");
  await expect(html(page)).toHaveAttribute("data-palette", "classic");
  const colors = page.getByRole("combobox", { name: "Theme", exact: true });
  await colors.click();
  await page.getByRole("option", { name: "Warm orange", exact: true }).click();
  await expect(html(page)).toHaveClass("dark");
  await colors.click();
  await page.getByRole("option", { name: "Light · Lavender", exact: true }).click();
  await expect(html(page)).toHaveAttribute("data-palette", "lavender");
  await expect(html(page)).not.toHaveClass("dark");

  await page.getByRole("combobox", { name: "Interface language" }).click();
  await page.getByRole("option", { name: "简体中文", exact: true }).click();
  await expect(html(page)).toHaveAttribute("lang", "zh-CN");
  await expect(page.getByRole("heading", { name: "登录", exact: true })).toBeVisible();
  await page.locator(".auth-options button[role=combobox]").first().click();
  await page.getByRole("option", { name: "粵語", exact: true }).click();
  await expect(html(page)).toHaveAttribute("lang", "yue");
  await expect(page.getByRole("heading", { name: "登入", exact: true })).toBeVisible();
  await expect(page.locator(".auth-brand")).toHaveText("譯枱 · TransStack");
  await page.locator(".auth-options button[role=combobox]").first().click();
  await page.getByRole("option", { name: "العربية", exact: true }).click();
  await expect(html(page)).toHaveAttribute("dir", "rtl");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.context().addCookies([adminState]);
  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "Account settings" })).toBeVisible();
});

test("Arabic login mirrors the desktop backdrop and keeps controls at the inline end", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("i18nextLng", "ar"));
  await page.setViewportSize({ width: 834, height: 720 });
  await page.goto("/login");
  await expect(html(page)).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { name: "تسجيل الدخول", exact: true })).toBeVisible();

  const backdrop = page.locator(".auth-backdrop");
  const body = page.locator(".auth-body");
  const options = page.locator(".auth-options");
  const content = page.locator(".auth-content");
  await expect.poll(async () => {
    const [backdropBox, bodyBox, optionsBox] = await Promise.all([
      backdrop.boundingBox(), body.boundingBox(), options.boundingBox(),
    ]);
    return !!backdropBox && !!bodyBox && !!optionsBox
      && backdropBox.x > 1
      && Math.abs(backdropBox.x + backdropBox.width - 834) < 1
      && bodyBox.x < 1
      && bodyBox.x + bodyBox.width <= backdropBox.x + 1
      && Math.abs(bodyBox.x + bodyBox.width - backdropBox.x) < 1
      && Math.abs(optionsBox.x - 24) < 1;
  }).toBe(true);
  const [bodyBox, contentBox] = await Promise.all([body.boundingBox(), content.boundingBox()]);
  expect(bodyBox).not.toBeNull();
  expect(contentBox).not.toBeNull();
  expect(Math.abs(contentBox!.x + contentBox!.width / 2 - (bodyBox!.x + bodyBox!.width / 2))).toBeLessThan(1);
  await expect(content).toHaveCSS("direction", "rtl");
  await expect(options).toHaveCSS("direction", "rtl");

  await page.setViewportSize({ width: 665, height: 720 });
  await expect.poll(async () => {
    const [optionsBox, contentBox] = await Promise.all([options.boundingBox(), content.boundingBox()]);
    return !!optionsBox && !!contentBox
      && Math.abs(optionsBox.x - 16) < 1
      && Math.abs(contentBox.x + contentBox.width / 2 - 332.5) < 1;
  }).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(665);
});

test("login selectors align their menus and Chinese locale names stay concise", async ({ page }) => {
  await page.setViewportSize({ width: 378, height: 737 });
  await page.goto("/login");
  const language = page.getByRole("combobox", { name: "Interface language" });
  const theme = page.getByRole("combobox", { name: "Theme", exact: true });

  const languageBox = await language.boundingBox();
  expect(languageBox).not.toBeNull();
  await language.click();
  const languageMenu = page.locator('[data-slot="select-content"]');
  await expect.poll(async () => {
    const menuBox = await languageMenu.boundingBox();
    return !!menuBox && Math.abs(menuBox.x - languageBox!.x) < 1 && Math.abs(menuBox.width - languageBox!.width) < 1;
  }).toBe(true);
  const languageLabels = (await page.getByRole("option").allTextContents()).map(text => text.trim());
  expect(languageLabels).toEqual(expect.arrayContaining(["简体中文", "繁體中文", "粵語"]));
  expect(languageLabels).not.toContain("中文（粤语）");
  await page.keyboard.press("Escape");
  await expect(languageMenu).toHaveCount(0);

  const themeBox = await theme.boundingBox();
  expect(themeBox).not.toBeNull();
  expect(themeBox!.width).toBeLessThan(languageBox!.width);
  await theme.click();
  const themeMenu = page.locator('[data-slot="select-content"]');
  await expect.poll(async () => {
    const menuBox = await themeMenu.boundingBox();
    return !!menuBox && Math.abs(menuBox.x - themeBox!.x) < 1 && Math.abs(menuBox.width - themeBox!.width) < 1;
  }).toBe(true);
  await expect(page.getByRole("option")).toHaveCount(9);
  await page.getByRole("option", { name: "Rose", exact: true }).click();
  await expect(html(page)).toHaveAttribute("data-palette", "rose");

  await page.context().addCookies([adminState]);
  await page.goto("/settings?section=appearance");
  await expect(page.getByRole("heading", { name: "Account settings" })).toBeVisible();
  const localeSelect = page.getByLabel("Interface language");
  await expect(localeSelect).toBeVisible();
  const localeLabels = (await localeSelect.locator("option").allTextContents()).map(text => text.trim());
  expect(localeLabels).toEqual(expect.arrayContaining(["简体中文", "繁體中文", "粵語"]));
  expect(localeLabels).not.toContain("中文（中国）");
  expect(localeLabels).not.toContain("中文（台灣）");
  expect(localeLabels).not.toContain("中文（粤语）");
});

test("account settings reconcile the model list, persist speech and migrate only selected legacy data", async ({ page, playwright }) => {
  const admin = await adminRequest(playwright);
  try {
    const username = await createMember(page, admin);
    let failModels = true;
    await page.route("**/api/models", route => failModels
      ? route.fulfill({ status: 503, json: { error: { code: "request_failed" } } })
      : route.fulfill({ json: { models: [] } }));
    await page.goto("/settings?section=translation");
    await expect(page.getByRole("alert")).toContainText("Model list could not be loaded");
    failModels = false;
    await page.getByRole("button", { name: "Retry" }).click();
    await expect(page.getByText("No public models are available.", { exact: false })).toBeVisible();
    await expect(page.getByLabel("Preferred model")).toHaveCount(0);
    await page.unroute("**/api/models");
    await page.reload();
    const model = page.getByLabel("Preferred model");
    await expect(model.locator('option[value=""]')).toHaveText("Auto-select (Fixture Translator)");
    await expect(model).toHaveValue("");
    await model.selectOption({ label: "Fixture Translator B" });
    await expect(page.getByRole("status")).toHaveText("Saved");
    const modelId = await model.inputValue();
    await page.getByLabel("Fixture Translator B", { exact: true }).check();
    await expect(page.getByRole("status")).toHaveText("Saved");
    await page.getByRole("button", { name: "Speech", exact: true }).click();
    await page.getByLabel("Speech speed").selectOption("1.25");
    await expect(page.getByRole("status")).toHaveText("Saved");
    await page.reload();
    await expect(page.getByLabel("Speech speed")).toHaveValue("1.25");
    expect(await page.request.get("/api/me/preferences").then(response => response.json()))
      .toMatchObject({ modelId, pinned: [modelId], speechRate: 1.25 });

    await page.evaluate(async () => {
      localStorage.setItem("poixe_translate_preferences", JSON.stringify({ state: { targetLanguage: "ja" } }));
      const request = indexedDB.open("poixe_translate_db", 10);
      request.onupgradeneeded = () => {
        for (const name of ["translation_prompts", "model_providers"]) {
          const store = request.result.createObjectStore(name, { keyPath: "id", autoIncrement: true });
          for (const key of ["name", "created_at", "updated_at"]) store.createIndex(key, key);
        }
      };
      await new Promise<void>((resolve, reject) => {
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction("translation_prompts", "readwrite");
          tx.objectStore("translation_prompts").add({ name: "Legacy prompt fixture", content: "Summarize {{text}}.",
            api_key: "fixture-legacy-key-not-for-export" });
          tx.oncomplete = () => { db.close(); resolve(); };
          tx.onerror = () => { db.close(); reject(tx.error); };
        };
      });
    });
    await page.goto("/settings?section=legacy");
    await page.getByRole("button", { name: "Preview migration" }).click();
    const downloadEvent = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download configuration preview without keys" }).click();
    const stream = await (await downloadEvent).createReadStream();
    expect(JSON.parse(await text(stream))).toEqual({
      prompts: [{ name: "Legacy prompt fixture", content: "Summarize {{text}}." }], providers: [],
    });
    expect(await page.request.get("/api/actions").then(response => response.json())).toEqual([]);
    page.once("dialog", dialog => dialog.accept());
    await page.getByRole("button", { name: /Apply target language/ }).click();
    await expect(page.getByRole("status")).toHaveText("Saved");
    expect(await page.request.get("/api/me/preferences").then(response => response.json())).toMatchObject({ targetLanguage: "ja" });
    const confirms: string[] = [];
    page.on("dialog", async dialog => { confirms.push(dialog.message()); await dialog.accept(); });
    await page.getByRole("button", { name: "Delete legacy data" }).click();
    await expect(page.getByRole("button", { name: "Legacy browser data" })).toHaveCount(0);
    expect(confirms).toHaveLength(2);

    await page.getByRole("button", { name: "Account and security" }).click();
    const newPassword = password + " change";
    await page.getByLabel("Current password").fill(password);
    await page.getByLabel("New password", { exact: true }).fill(newPassword);
    await page.getByLabel("Confirm new password").fill(newPassword);
    await page.getByRole("button", { name: "Change password and sign out" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await signIn(page, username, newPassword);
    await expect(page.getByRole("heading", { name: "Text translation" })).toBeVisible();
  } finally { await admin.dispose(); }
});

test("speech preview uses a compatible voice, handles silent startup and stops when leaving settings", async ({ page }) => {
  await page.addInitScript(() => {
    const voices = [
      { voiceURI: "fixture-fr", name: "Fixture French", lang: "fr-FR", localService: true },
      { voiceURI: "fixture-zh", name: "Fixture Mandarin", lang: "zh-CN", localService: true },
    ];
    let utterance: SpeechSynthesisUtterance | undefined;
    Object.defineProperty(window, "SpeechSynthesisUtterance", { configurable: true, value: class {
      constructor(public text: string) {}
    } });
    Object.defineProperty(window, "speechSynthesis", { configurable: true, value: Object.assign(new EventTarget(), {
      getVoices: () => voices,
      speak(sample: SpeechSynthesisUtterance) {
        utterance = sample;
        document.documentElement.dataset.speechTest = JSON.stringify([sample.text, sample.voice?.voiceURI, sample.lang, sample.rate, sample.volume]);
      },
      cancel() {
        if (!utterance) return;
        document.documentElement.dataset.speechStopped = "true";
        utterance = undefined;
      },
    }) });
    window.addEventListener("test-speech-error", () => {
      utterance?.onerror?.call(utterance, Object.assign(new Event("error"), { error: "voice-unavailable" }) as SpeechSynthesisErrorEvent);
      utterance = undefined;
    });
    window.addEventListener("test-speech-start", () => {
      utterance?.onstart?.call(utterance, new Event("start") as SpeechSynthesisEvent);
    });
  });
  await page.clock.install();
  await page.context().addCookies([adminState]);
  await page.setViewportSize({ width: 390, height: 844 });
  let preferences = await page.request.get("/api/me/preferences").then(response => response.json());
  await page.goto("/settings?section=voice");
  await page.route("**/api/me/preferences", route => {
    if (route.request().method() !== "PATCH") return route.continue();
    preferences = { ...preferences, ...route.request().postDataJSON() };
    return route.fulfill({ json: preferences });
  });
  await page.getByLabel("Preferred voice").selectOption("fixture-fr");
  await page.getByLabel("Speech speed").selectOption("1.25");
  const text = page.getByRole("textbox", { name: "Test text", exact: true });
  const play = page.getByRole("button", { name: "Test voice" });
  await text.fill(" ");
  await expect(play).toBeDisabled();
  await text.fill("  Bonjour, voici mon texte.  ");
  await play.click();
  await expect(html(page)).toHaveAttribute("data-speech-test", JSON.stringify(["Bonjour, voici mon texte.", "fixture-fr", "fr-FR", 1.25, 1]));
  await page.evaluate(() => window.dispatchEvent(new Event("test-speech-start")));
  await expect(page.getByText("Playing test speech…")).toBeVisible();
  await page.getByRole("button", { name: "Stop test" }).click();
  await expect(html(page)).toHaveAttribute("data-speech-stopped", "true");
  await text.fill("你好，欢迎试听。");
  await play.click();
  await expect(html(page)).toHaveAttribute("data-speech-test", JSON.stringify(["你好，欢迎试听。", "fixture-zh", "zh-CN", 1.25, 1]));
  await expect(page.getByText(/uses a different language/)).toBeVisible();
  await page.clock.fastForward(5100);
  await expect(page.getByRole("alert")).toContainText("The browser did not start speech.");
  await page.getByRole("button", { name: "Try the system voice" }).click();
  await expect(html(page)).toHaveAttribute("data-speech-test", JSON.stringify(["你好，欢迎试听。", null, "zh-CN", 1.25, 1]));
  await page.evaluate(() => window.dispatchEvent(new Event("test-speech-error")));
  await expect(page.getByRole("alert")).toContainText("No usable voice for this language.");
  await play.click();
  await page.evaluate(() => delete document.documentElement.dataset.speechStopped);
  await page.getByRole("button", { name: "Back to settings" }).click();
  await expect(html(page)).toHaveAttribute("data-speech-stopped", "true");
  await page.getByRole("button", { name: "Speech", exact: true }).click();
  await expect(text).toHaveValue(/^Hello!/);
});

test("a custom login background enforces the published image standard and is served locally", async ({ page, browser }) => {
  await page.context().addCookies([adminState]);
  const visitor = await browser.newContext({ baseURL: origin, viewport: { width: 1440, height: 900 } });
  try {
    await page.goto("/admin?tab=settings&section=background");
    const chooser = page.getByLabel("Choose a background image");
    await chooser.setInputFiles({ name: "too-small.png", mimeType: "image/png", buffer: fixturePng(800, 1000) });
    await expect(page.getByRole("alert")).toContainText("dimensions or aspect ratio");
    await chooser.setInputFiles({ name: "custom-background.png", mimeType: "image/png", buffer: fixturePng(1440, 1920) });
    await expect(page.getByText("Source 1440 × 1920")).toBeVisible();
    await page.getByRole("button", { name: "Upload and apply" }).click();
    await expect(page.getByText("The custom login background was uploaded and is active.")).toBeVisible();
    await expect(page.getByText("Custom background active", { exact: true })).toBeVisible();
    const site = await visitor.request.get("/api/site").then(response => response.json());
    expect(site.loginPhoto.source).toBe("custom");
    expect(site.loginPhoto.imageUrl).toMatch(/^\/api\/login-background\/images\/[a-f0-9]{64}\.webp$/);
    expect(site.loginPhotos).toHaveLength(1);
    const login = await visitor.newPage();
    await login.goto("/login");
    const image = login.locator(".auth-image");
    await expect(image).toHaveAttribute("src", site.loginPhoto.imageUrl);
    await expect.poll(() => image.evaluate(element => (element as HTMLImageElement).naturalWidth)).toBe(1440);
    await expect(login.locator(".photo-credit")).toHaveCount(0);
  } finally {
    const response = await page.request.get("/api/admin/login-background");
    if (response.ok()) {
      const settings = await response.json();
      await page.request.patch("/api/admin/login-background", {
        headers, data: { revision: settings.revision, collectionId: settings.collectionId, enabled: false },
      });
    }
    await visitor.close();
  }
});

test("Unsplash coexists with built-in previews and falls back on CDN errors and timeouts", async ({ page, browser }) => {
  test.setTimeout(120_000);
  await page.context().addCookies([adminState]);
  const response = { body: readFileSync(coverFixture),
    headers: { "access-control-allow-origin": origin, "content-type": "image/webp" } };
  await page.route(remoteCover, route => route.fulfill(response));
  const visitor = await browser.newContext({ baseURL: origin, viewport: { width: 1440, height: 900 } });
  try {
    await page.goto("/admin?tab=settings&section=background");
    const gallery = page.getByRole("group", { name: "Built-in backgrounds" });
    await expect(gallery.getByRole("button")).toHaveCount(10, { timeout: 25_000 });
    const localPreview = gallery.getByRole("button", { name: "The reading desk Preview" });
    await localPreview.click();
    await expect(localPreview).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("heading", { name: "Built-in desktop crop preview" })).toBeVisible();
    await expect.poll(() => page.locator(".unsplash-preview img").first()
      .evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    const prefer = page.getByRole("checkbox", { name: "Prefer the Unsplash collection when available" });
    await prefer.check();
    const key = page.getByLabel("Unsplash Access Key", { exact: true });
    await expect(key).toHaveAttribute("type", "password");
    await key.fill(unsplashKey);
    await page.getByLabel("Collection ID").fill(unsplashCollection);
    await page.getByRole("button", { name: "Test connection" }).click();
    await expect(page.getByRole("group", { name: "Collection photos" }).getByRole("button")).toHaveCount(2);
    const candidate = page.getByRole("button", { name: /Fixture Photographer/ }).first();
    await expect(candidate).toBeVisible();
    expect((await visitor.request.get("/api/site").then(response => response.json())).loginPhoto).toBeUndefined();
    await candidate.click();
    await expect(page.getByRole("heading", { name: "Desktop crop preview", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Save and apply" }).click();
    await expect(page.getByText("Saved and published 2 cached backgrounds.")).toBeVisible();
    await expect(key).toBeEmpty();
    await expect(localPreview).toHaveAttribute("aria-pressed", "true");

    const login = await visitor.newPage();
    const images: string[] = [];
    const remoteRequests: string[] = [];
    let mode: "ok" | "broken" | "slow" = "ok";
    let release = () => {};
    await login.route("**/api/login-background/images/*.webp", async route => {
      images.push(route.request().url());
      if (mode === "slow") await new Promise<void>(resolve => { release = resolve; });
      if (mode !== "ok") await route.abort().catch(() => {});
      else await route.fulfill(response);
    });
    login.on("request", request => {
      if (request.url().startsWith("https://images.unsplash.com/")) remoteRequests.push(request.url());
    });
    await login.goto("/login");
    await expect(login.getByRole("link", { name: "Fixture Photographer" })).toHaveAttribute("href", /utm_source=ai-web-translator/);
    expect(images).toHaveLength(1);
    expect(images[0]).toContain("/api/login-background/images/");
    expect(remoteRequests).toEqual([]);
    const firstCachedImage = await login.locator(".auth-image").getAttribute("src");
    mode = "broken";
    await login.reload();
    await expect(login.locator(".auth-image")).toHaveAttribute("src", /\/login-cover\/between-languages\.svg/);
    expect(images).toHaveLength(2);
    expect(images[1]).not.toBe(images[0]);
    expect(await login.locator(".auth-image").getAttribute("src")).not.toBe(firstCachedImage);
    mode = "slow";
    await login.reload({ waitUntil: "domcontentloaded" });
    await expect(login.locator(".auth-image")).toHaveAttribute("src", /\/login-cover\/reading-desk\.svg/);
    await expect(login.getByRole("link", { name: "Fixture Photographer" })).toHaveCount(0);
    expect(images).toHaveLength(3);
    release();
    await signIn(login, "e2e-admin");
    await expect(login.getByRole("heading", { name: "Text translation" })).toBeVisible();

    const mobile = await visitor.newPage();
    await mobile.setViewportSize({ width: 390, height: 844 });
    await visitor.clearCookies();
    const mobileRequests: string[] = [];
    mobile.on("request", request => {
      if (request.url().includes("/login-cover/") || request.url().startsWith("https://images.unsplash.com/")) mobileRequests.push(request.url());
    });
    await mobile.goto("/login");
    await expect(mobile.getByRole("heading", { name: "Sign in" })).toBeVisible();
    await expect(mobile.locator(".auth-image")).toHaveCount(0);
    expect(mobileRequests).toEqual([]);
    await prefer.uncheck();
    await page.getByRole("button", { name: "Save and apply" }).click();
    await expect(page.getByText("Local background active", { exact: true })).toBeVisible();
    await prefer.check();
    await expect(key).toHaveAttribute("placeholder", "Configured · leave blank to keep");
    page.once("dialog", dialog => dialog.accept());
    await page.getByRole("button", { name: "Remove saved key" }).click();
    await expect(page.getByText("Key removed. The local background is active.")).toBeVisible();
  } finally {
    const response = await page.request.get("/api/admin/login-background");
    if (response.ok()) {
      const settings = await response.json();
      if (settings.configured) await page.request.patch("/api/admin/login-background", {
        headers, data: { revision: settings.revision, collectionId: "", enabled: false, clearKey: true },
      });
    }
    await visitor.close();
  }
});
