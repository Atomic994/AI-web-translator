import { expect, test } from "@playwright/test";
import { mockText, password } from "../fixtures.ts";

test("invited account translates, restores history and signs out across widths", async ({ page, playwright }, info) => {
  const origin = "http://localhost:5270";
  const admin = await playwright.request.newContext({ baseURL: origin, extraHTTPHeaders: { Origin: origin } });
  try {
    const login = await admin.post("/api/auth/login", { data: { username: "e2e-admin", password } });
    expect(login.ok()).toBeTruthy();
    const create = await admin.post("/api/admin/invites", { data: { maxUses: 1 } });
    expect(create.ok()).toBeTruthy();
    const invitation = (await create.json())[0].code;
    await page.goto("/");
    await expect(page).toHaveURL(/\/login$/);
    await page.getByRole("link", { name: "Register with invitation" }).click();
    await expect(page).toHaveURL(/\/register$/);
    await expect(page.getByRole("heading", { name: "Create an account", exact: true })).toBeVisible();
    const username = "e2e-" + info.project.name + "-" + info.repeatEachIndex;
    await page.getByLabel("Username").fill(username);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByLabel("Confirm password").fill(password);
    await page.getByLabel("Invitation code").fill(invitation);
    await expect(page.getByLabel("Username")).toHaveValue(username);
    await expect(page.getByLabel("Password", { exact: true })).toHaveValue(password);
    await expect(page.getByLabel("Confirm password")).toHaveValue(password);
    await page.getByRole("button", { name: "Create an account" }).click();
    await expect(page).toHaveURL(origin + "/", { timeout: 25_000 });
    await expect(page.getByRole("heading", { name: "Text translation" })).toBeVisible();
    await expect(page.getByLabel("Model", { exact: true })).toHaveValue(/^[\w-]{36}$/);
    await page.getByRole("link", { name: "Settings", exact: true }).click();
    page.once("dialog", dialog => dialog.accept());
    await page.getByLabel("Save cloud history").click();
    await expect(page.getByLabel("Save cloud history")).toBeChecked();
    await expect(page.getByRole("status")).toContainText("Saved");
    await page.getByLabel("Theme").selectOption("dark");
    await expect(page.locator("html")).toHaveClass("dark");
    await page.getByLabel("Theme").selectOption("light");
    await expect(page.locator("html")).not.toHaveClass("dark");
    await page.getByRole("link", { name: "AI Web Translator" }).click();
    await page.getByRole("group", { name: "Target language" }).getByRole("button", { name: "Chinese (Simplified)", exact: true }).click();
    const source = page.getByRole("textbox", { name: "Source text" });
    await source.fill("This is an English fixture for browser testing.");
    await source.press("Control+Enter");
    const output = page.getByRole("textbox", { name: "Translation", exact: true });
    await expect(output).toHaveValue(mockText);
    await expect(page.getByRole("button", { name: "Translate", exact: true })).toBeEnabled();
    for (const width of [1440, 768, 390, 360]) {
      await page.setViewportSize({ width, height: 860 });
      await expect(page.getByRole("button", { name: "Translate", exact: true })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      if (info.project.name === "chromium" && (width === 1440 || width === 390)) {
        await page.screenshot({ path: info.outputPath("translator-" + width + ".png"), fullPage: true });
      }
    }
    await page.getByRole("button", { name: "Search target languages" }).click();
    await page.getByRole("dialog").getByRole("textbox").fill("Deutsch");
    await expect(page.getByRole("dialog").getByRole("button", { name: "German de", exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    page.once("dialog", dialog => dialog.accept());
    await page.getByRole("button", { name: "Favorite translation" }).click();
    await expect(page.getByRole("button", { name: "Favorite translation" })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("link", { name: "Favorites", exact: true }).click();
    await page.getByRole("button", { name: "Restore", exact: true }).click();
    await expect(output).toHaveValue(mockText);
    await page.goto("/admin");
    await expect(page.getByRole("alert")).toContainText("administrator");
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login$/);
    expect(await page.evaluate(() => Object.values(localStorage).join(" "))).not.toContain(mockText);
  } finally { await admin.dispose(); }
});
