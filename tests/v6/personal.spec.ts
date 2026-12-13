import { expect, test, type Browser, type Page } from "@playwright/test";
import { mkdir, readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import type { PersonalBundle } from "../../shared/personalData.ts";
import { personalBundle } from "../../shared/personalData.ts";
import { browserAdminSession } from "../unsplash-fixture.ts";
import { password } from "../fixtures.ts";
import { fixtureKey, localDemoOrigin, pagesOrigin, pagesPath, providerOrigin } from "./fixtures.ts";

const local = process.env.TRANSLATOR_V6_LOCAL_ORIGIN ?? localDemoOrigin;
const server = "http://localhost:5270";
const section = "/settings?section=data";
const source = "A synthetic phrase for the migration check";
const translation = "Lokale Übersetzung";
const screenshotDir = "docs/screenshots/v6";

async function selectTarget(page: Page, code: string) {
  await page.getByRole("button", { name: /^Target language:/ }).click();
  const search = page.getByRole("searchbox", { name: "Search languages" });
  await search.fill(code);
  await search.press("Enter");
}

async function capture(page: Page, name: string) {
  await mkdir(screenshotDir, { recursive: true });
  for (const [screen, width, height] of [["desktop", 1440, 900], ["mobile", 390, 844]] as const) {
    await page.setViewportSize({ width, height });
    await page.screenshot({ path: `${screenshotDir}/${name}-${screen}.png`, fullPage: true, animations: "disabled" });
  }
}

async function readBundle(page: Page, destination: string) {
  await page.goto(destination + section);
  const saved = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export personal data JSON" }).click();
  return JSON.parse(await readFile((await (await saved).path())!, "utf8")) as PersonalBundle;
}

async function importBundle(page: Page, destination: string, data: PersonalBundle, expected: number) {
  await page.goto(destination + section);
  await page.locator('input[type="file"]').setInputFiles({
    name: "personal.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(data)),
  });
  await page.getByRole("button", { name: "Preview merge" }).click();
  await expect(page.getByText(`Added · ${expected}`, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Confirm import" }).click();
  await expect(page.getByText("Import complete", { exact: true })).toBeVisible();
}

async function openServerAccount(browser: Browser, username: string) {
  const context = await browser.newContext({ locale: "en-US" });
  const response = await context.request.post(server + "/api/admin/invites", {
    headers: { Origin: server, Cookie: `translator=${browserAdminSession}` }, data: { maxUses: 1 },
  });
  expect(response.status()).toBe(201);
  const [invite] = await response.json();
  const registered = await context.request.post(server + "/api/auth/register", {
    headers: { Origin: server }, data: { username, password, confirmPassword: password, inviteCode: invite.code },
  });
  expect(registered.status()).toBe(201);
  return context;
}

test("personal edition stores real CORS translation and moves all supported data in four directions", async ({ browser }, info) => {
  const localSource = await browser.newContext({ locale: "en-US" });
  const localDestination = await browser.newContext({ locale: "en-US" });
  const firstServer = await openServerAccount(browser, `v6-in-${info.project.name}`);
  const nextServer = await openServerAccount(browser, `v6-out-${info.project.name}`);
  const page = await localSource.newPage();
  const screenshots = process.env.TRANSLATOR_V6_SCREENSHOTS === "1" && info.project.name === "chromium";
  const unexpected: string[] = [];
  page.on("request", request => { if (request.url().startsWith(`${local}/api`)) unexpected.push(request.url()); });
  page.on("dialog", dialog => void dialog.accept());
  try {
    await page.goto(local);
    await expect(page.getByRole("heading", { name: "Text translation" })).toBeVisible();
    await expect(page.getByText("Data stays in this browser", { exact: false })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-palette", "classic");
    await page.goto(local + "/settings?section=translation");
    await page.getByLabel("Model display name").fill("Portable fixture");
    await page.getByLabel("Chat Completions URL").fill(providerOrigin + "/v1/chat/completions");
    await page.getByLabel("Upstream model ID").fill("fixture");
    await page.getByLabel("API key (current session)").fill(fixtureKey);
    await page.getByRole("button", { name: "Save model" }).click();
    await expect(page.getByText("Session key entered")).toBeVisible();
    await page.getByRole("button", { name: "History and privacy" }).click();
    await page.getByRole("checkbox", { name: "Save local translation history" }).check();
    await expect(page.getByText("Saved", { exact: true })).toBeVisible();
    // Use an in-app link to keep the model key in the current document.
    await page.getByRole("link", { name: "Close settings" }).click();
    await selectTarget(page, "German");
    await page.getByRole("textbox", { name: "Source text" }).fill(source);
    await page.getByRole("button", { name: "Translate", exact: true }).click();
    await expect(page.getByRole("textbox", { name: "Translation", exact: true })).toHaveValue(translation);
    await page.getByRole("button", { name: "Favorite translation" }).click();
    await expect(page.getByRole("button", { name: "Favorite translation" })).toHaveAttribute("aria-pressed", "true");
    if (screenshots) await capture(page, "local-workbench");
    await page.goto(local + "/favorites");
    await expect(page.getByText(source, { exact: true })).toBeVisible();
    if (info.project.name === "chromium" && process.env.TRANSLATOR_V6_RESTART_LOCAL === "1") {
      execFileSync("docker", ["compose", "-f", "docker-compose.local.yml", "-p", "transstack-v6-local-check", "restart"], { stdio: "pipe" });
      await expect.poll(async () => {
        try { return (await page.request.get(local + "/healthz")).status(); } catch { return 0; }
      }).toBe(200);
    }
    await page.reload();
    await expect(page.getByText(translation, { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Restore" }).click();
    await expect(page.getByRole("textbox", { name: "Translation", exact: true })).toHaveValue(translation);
    await page.getByRole("textbox", { name: "Source text" }).fill("Try without the session key");
    await page.getByRole("button", { name: "Translate", exact: true }).click();
    await expect(page.getByText("This model needs an API key for this session.", { exact: false })).toBeVisible();
    await page.goto(local + "/settings?section=translation");
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await page.getByLabel("API key (current session)").fill("wrong-fixture-key");
    await page.getByRole("button", { name: "Save model" }).click();
    await expect(page.getByText("Session key entered")).toBeVisible();
    await page.getByRole("link", { name: "Close settings" }).click();
    await page.getByRole("textbox", { name: "Source text" }).fill("Try with an invalid key");
    await page.getByRole("button", { name: "Translate", exact: true }).click();
    await expect(page.getByText("The provider rejected authentication.", { exact: false })).toBeVisible();
    await page.goto(local + "/vocabulary");
    await page.getByRole("button", { name: "New" }).click();
    await page.getByLabel("Word or phrase").fill("fixture");
    await page.getByLabel("Definition").fill("A synthetic definition");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("fixture", { exact: true })).toBeVisible();
    await page.goto(local + "/glossary");
    await page.getByRole("button", { name: "New" }).click();
    await page.getByLabel("Source term").fill("synthetic");
    await page.getByLabel("Preferred translation").fill("synthetisch");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("synthetic", { exact: true })).toBeVisible();
    const original = await readBundle(page, local);
    expect(original.history[0]).toMatchObject({ source_text: source, output_text: translation, favorite: 1, saved_automatically: 1 });
    expect(original.vocabulary).toHaveLength(1);
    expect(original.glossary).toHaveLength(1);
    expect(JSON.stringify(original)).not.toContain(fixtureKey);
    expect(JSON.stringify(original)).not.toContain(providerOrigin);
    expect(original.preferences).not.toHaveProperty("historyEnabled");
    expect(unexpected).toEqual([]);
    if (screenshots) await capture(page, "local-personal-data");

    const other = await localDestination.newPage();
    expect((await readBundle(other, local)).history).toHaveLength(0);
    await importBundle(other, local, original, 3);
    await importBundle(other, local, original, 0);
    const serverPage = await firstServer.newPage();
    if (screenshots) {
      await serverPage.goto(server);
      await expect(serverPage.getByRole("heading", { name: "Text translation" })).toBeVisible();
      await selectTarget(serverPage, "zh-CN");
      await serverPage.getByRole("textbox", { name: "Source text" }).fill(source);
      await serverPage.getByRole("button", { name: "Translate", exact: true }).click();
      await expect(serverPage.getByRole("textbox", { name: "Translation", exact: true })).not.toBeEmpty();
      await expect(serverPage.getByRole("button", { name: "Translate", exact: true })).toBeVisible();
      await capture(serverPage, "server-workbench");
    }
    await importBundle(serverPage, server, original, 3);
    if (screenshots) await capture(serverPage, "server-personal-data");
    const fromServer = await readBundle(serverPage, server);
    expect(fromServer.history).toEqual(original.history);
    const serverDestination = await nextServer.newPage();
    await importBundle(serverDestination, server, fromServer, 3);
    expect((await readBundle(serverDestination, server)).history).toEqual(original.history);
    const empty = await browser.newContext({ locale: "en-US" });
    try {
      const last = await empty.newPage();
      await importBundle(last, local, fromServer, 3);
      await last.goto(local + "/favorites");
      await expect(last.getByText(translation, { exact: true })).toBeVisible();
    } finally { await empty.close(); }
  } finally {
    await Promise.all([localSource.close(), localDestination.close(), firstServer.close(), nextServer.close()]);
  }
});

test("static routes exclude the API and Pages honors base paths on a refresh", async ({ page, request }) => {
  const api = await request.get(local + "/api/auth/me");
  expect(api.status()).toBe(404);
  await page.goto(local + "/extensions");
  await expect(page.getByRole("heading", { name: "Unavailable in the personal edition" })).toBeVisible();
  const bad = await request.get(pagesOrigin + "/api/extension/v1/status");
  expect(bad.status()).toBe(404);
  const resources: string[] = [];
  page.on("request", item => { if (item.url().startsWith(pagesOrigin)) resources.push(item.url()); });
  const pages = pagesOrigin + pagesPath;
  await page.goto(pages + "/#/history");
  await expect(page.getByRole("heading", { name: "History" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "History" })).toBeVisible();
  const worker = await request.get(pages + "/assets/ocr-v7/worker.min.js");
  expect(worker.ok()).toBeTruthy();
  const lang = await request.get(pages + "/assets/ocr-v7/eng.traineddata.gz");
  expect(lang.ok()).toBeTruthy();
  expect(resources.every(url => url.startsWith(pages + "/"))).toBeTruthy();
  const fixture = personalBundle({ history: [], vocabulary: [],
    glossary: [{ source_lang: "en", target_lang: "de", source_term: "Demo term", target_term: "Beispiel", case_sensitive: 0 }] });
  await importBundle(page, pages + "/#", fixture, 1);
  expect((await readBundle(page, pages + "/#")).glossary).toEqual(fixture.glossary);
  await page.goto(pagesOrigin + "/#/glossary");
  await expect(page.getByRole("heading", { name: "Glossary" })).toBeVisible();
  expect((await readBundle(page, pagesOrigin + "/#")).glossary).toHaveLength(0);
});

test("Pages recognizes an image using assets under its repository path", async ({ page }) => {
  const pages = pagesOrigin + pagesPath;
  const resources: string[] = [];
  page.on("request", request => {
    if (request.url().startsWith(pagesOrigin)) resources.push(request.url());
  });
  await page.goto(pages + "/#/image");
  const sample = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 960;
    canvas.height = 220;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "black";
    context.font = "bold 55px Arial, sans-serif";
    context.fillText("LOCAL OCR SAMPLE", 34, 125);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Choose photo" }).click();
  await (await chooser).setFiles({ name: "pages-ocr.png", mimeType: "image/png", buffer: Buffer.from(sample, "base64") });
  await page.getByRole("button", { name: "Recognize text" }).click();
  await expect(page.getByRole("textbox", { name: "Editable source" })).toHaveValue(/LOCAL OCR SAMPLE/i, { timeout: 45_000 });
  expect(resources.some(url => url === pages + "/assets/ocr-v7/worker.min.js")).toBeTruthy();
  expect(resources.every(url => url.startsWith(pages + "/") && !url.startsWith(pages + "/api/"))).toBeTruthy();
});

test("server outages cannot switch an instance to browser storage", async ({ page }) => {
  await page.route("**/api/auth/me", route => route.fulfill({ status: 503, json: { error: { code: "service_unavailable" } } }));
  await page.goto(server);
  await expect(page.getByRole("alert")).toContainText("The server is unavailable");
  await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
  await expect(page.getByText("Data stays in this browser", { exact: false })).toHaveCount(0);
  await page.unroute("**/api/auth/me");
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});
