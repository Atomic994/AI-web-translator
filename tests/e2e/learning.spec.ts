import { expect, test } from "@playwright/test";
import { password } from "../fixtures.ts";

test("custom prompt template uses its output mode and Markdown blocks unsafe resources", async ({ page, playwright }, info) => {
  const origin = "http://localhost:5270";
  const admin = await playwright.request.newContext({ baseURL: origin, extraHTTPHeaders: { Origin: origin } });
  try {
    expect((await admin.post("/api/auth/login", { data: { username: "e2e-admin", password } })).ok()).toBeTruthy();
    const [invite] = await (await admin.post("/api/admin/invites", { data: {} })).json();
    const username = "learning-" + info.project.name + "-" + info.repeatEachIndex;
    const created = await page.request.post("/api/auth/register", { headers: { Origin: origin }, data: {
      username, password, confirmPassword: password, inviteCode: invite.code,
    } });
    expect(created.ok()).toBeTruthy();
    const unexpected: string[] = [];
    await page.route("https://unapproved.example/**", route => {
      unexpected.push(route.request().url());
      return route.abort();
    });
    await page.goto("/");
    await page.getByRole("button", { name: "Translation options" }).click();
    const options = page.getByRole("dialog", { name: "Translation options" });
    await options.getByLabel("Prompt template", { exact: true }).selectOption({ label: "New prompt template" });
    await expect(page).toHaveURL(/\/settings\?section=translation$/);
    await expect(page.getByRole("heading", { name: "New prompt template", exact: true })).toBeVisible();
    const templateModel = page.getByRole("combobox", { name: "Template model (optional)", exact: true });
    await expect(templateModel).toHaveValue("");
    await expect(templateModel).toContainText("Not fixed (use current translation page model)");
    await expect(page.getByText("When set to Not fixed, translation uses whichever model is selected on the translation page.", { exact: false }))
      .toBeVisible();
    await page.getByLabel("Name", { exact: true }).fill("Markdown fixture");
    await page.getByLabel("Template content", { exact: true }).fill("Format {{text}} clearly.");
    await page.getByLabel("Output format").selectOption("markdown");
    const refreshedActions = page.waitForResponse(async response => {
      if (new URL(response.url()).pathname !== "/api/actions" || response.request().method() !== "GET" || !response.ok()) return false;
      const actions = await response.json() as { name: string }[];
      return actions.some(action => action.name === "Markdown fixture");
    });
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await refreshedActions;
    await expect(page.getByText("Markdown fixture", { exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Close settings", exact: true }).click();
    await page.getByRole("button", { name: "Translation options" }).click();
    await page.getByLabel("Prompt template", { exact: true }).selectOption({ label: "Markdown fixture" });
    await page.keyboard.press("Escape");
    await page.getByRole("textbox", { name: "Source text" }).fill("Markdown rendering fixture");
    await page.getByRole("button", { name: "Translate", exact: true }).click();
    await page.getByRole("button", { name: "Markdown", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Preview" })).toBeVisible();
    await expect(page.locator(".safe-markdown img")).toHaveCount(0);
    await expect(page.locator(".safe-markdown a")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Copy code" })).toBeVisible();
    expect(unexpected).toEqual([]);
    await page.getByRole("navigation", { name: "Site navigation" }).getByRole("link", { name: "Library" }).click();
    await page.getByRole("link", { name: "Learning" }).click();
    await page.getByRole("button", { name: "New", exact: true }).click();
    await page.getByLabel("Word or phrase").fill("fixture");
    await page.getByLabel("Definition").fill("Test definition");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page.getByRole("button", { name: "Random review" }).click();
    await page.getByRole("button", { name: "Reveal definition" }).click();
    await expect(page.getByRole("button", { name: "Close", exact: true })).toBeVisible();
  } finally { await admin.dispose(); }
});
