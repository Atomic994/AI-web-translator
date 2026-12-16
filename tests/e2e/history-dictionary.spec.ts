import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { mockText, password } from "../fixtures.ts";
import { browserAdminSession } from "../unsplash-fixture.ts";

async function register(admin: APIRequestContext, page: Page, origin: string) {
  const [invite] = await (await admin.post("/api/admin/invites", { data: {} })).json();
  const username = "regression-" + crypto.randomUUID().slice(0, 8);
  const response = await page.request.post("/api/auth/register", { headers: { Origin: origin }, data: {
    username, password, confirmPassword: password, inviteCode: invite.code,
  } });
  expect(response.status()).toBe(201);
}

test("restores a retired model without translating and waits for Chinese composition to finish", async ({ page, playwright, baseURL }) => {
  if (!baseURL) throw new Error("Missing browser test origin");
  const headers = { Origin: baseURL };
  const admin = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { ...headers, Cookie: `translator=${browserAdminSession}` } });
  try {
    await register(admin, page, baseURL);
    const [provider] = await (await admin.get("/api/admin/providers")).json();
    const definition = { providerId: provider.id, upstreamModel: "retiring-" + crypto.randomUUID(), displayName: "Archived name",
      enabled: true, public: true, order: 10, maxInput: 1000, maxOutput: 1000 };
    const retired = await admin.post("/api/admin/models", { data: definition });
    expect(retired.status()).toBe(201);
    const { id: modelId } = await retired.json();
    const action = await page.request.post("/api/actions", { headers, data: {
      name: "Private notes", instruction: "Summarize the supplied text.", format: "text", modelId: null, order: 0, pinned: false,
    } });
    expect(action.status()).toBe(201);
    const { id: actionId } = await action.json();
    expect((await page.request.patch("/api/me/preferences", { headers, data: { autoTranslate: true, historyEnabled: true } })).ok()).toBeTruthy();
    for (const record of [
      { text: "Historical fixture input", modelId, actionId },
      { text: "Unrelated summarized input", actionId: "builtin-summarize" },
    ]) {
      const stream = await page.request.post("/api/translate", { headers, data: {
        ...record, requestId: crypto.randomUUID(), sourceLanguage: "en", targetLanguage: "zh-CN",
      } });
      expect(await stream.text()).toContain("event: done");
    }
    expect((await admin.patch("/api/admin/models/" + modelId, { data: {
      ...definition, displayName: "Renamed and disabled", enabled: false,
    } })).status()).toBe(204);

    const requests: string[] = [];
    page.on("request", request => {
      if (new URL(request.url()).pathname === "/api/translate") requests.push(request.postDataJSON().text);
    });
    await page.goto("/history");
    await expect(page.getByRole("option", { name: "Archived name" })).toHaveCount(1);
    await expect(page.getByRole("option", { name: "Private notes" })).toHaveCount(1);
    await expect(page.getByRole("option", { name: "Summarize" })).toHaveCount(1);
    expect((await page.request.delete(`/api/actions/${actionId}`, { headers })).status()).toBe(204);
    await page.reload();
    await expect(page.getByRole("option", { name: /^Deleted prompt template/ })).toHaveCount(1);
    const quota = (await (await page.request.get("/api/models")).json()).quota;
    await page.getByLabel("Filter by prompt template").selectOption(actionId);
    await page.getByLabel("Filter by model").selectOption(modelId);
    await expect(page.getByText("Unrelated summarized input")).toHaveCount(0);
    await page.getByRole("button", { name: "Restore", exact: true }).click();
    await expect(page.getByRole("textbox", { name: "Translation", exact: true })).toHaveValue(mockText);
    await expect(page.getByRole("button", { name: "Favorite translation" })).toBeEnabled();
    await expect(page.getByText("Restored translation · Archived name")).toBeVisible();
    await expect(page.getByRole("button", { name: "Translate again" })).toBeEnabled();
    // Allow an auto-translation debounce to elapse in the browser itself.
    await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 1300)));
    expect(requests).toEqual([]);
    expect((await (await page.request.get("/api/models")).json()).quota).toEqual(quota);
    const source = page.getByRole("textbox", { name: "Source text" });
    await source.focus();
    await source.evaluate(input => {
      const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
      input.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
      setValue.call(input, "nihao");
      input.dispatchEvent(new InputEvent("input", { bubbles: true, data: "nihao", inputType: "insertCompositionText", isComposing: true }));
      input.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Enter", ctrlKey: true, isComposing: true }));
    });
    await expect(source).toHaveValue("nihao");
    await expect(page.getByRole("button", { name: "Translate", exact: true })).toBeDisabled();
    await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 1300)));
    expect(requests).toEqual([]);
    await source.evaluate(input => {
      const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
      setValue.call(input, "你好");
      input.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "你好" }));
      input.dispatchEvent(new InputEvent("input", { bubbles: true, data: "你好", inputType: "insertText" }));
    });
    await expect.poll(() => requests).toEqual(["你好"]);
    await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 1300)));
    expect(requests).toEqual(["你好"]);
  } finally { await admin.dispose(); }
});

test("restores a favorite with auto-translation off and translates again only on request", async ({ page, playwright, baseURL }) => {
  if (!baseURL) throw new Error("Missing browser test origin");
  const headers = { Origin: baseURL };
  const admin = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { ...headers, Cookie: `translator=${browserAdminSession}` } });
  try {
    await register(admin, page, baseURL);
    expect((await page.request.patch("/api/me/preferences", { headers, data: { autoTranslate: false, historyEnabled: true } })).ok()).toBeTruthy();
    const original = "Favorite restored by request";
    const stream = await page.request.post("/api/translate", { headers, data: {
      text: original, requestId: crypto.randomUUID(), sourceLanguage: "en", targetLanguage: "zh-CN",
    } });
    expect(await stream.text()).toContain("event: done");
    const [saved] = await (await page.request.get("/api/history")).json();
    expect((await page.request.patch(`/api/history/${saved.id}`, { headers, data: { favorite: true } })).ok()).toBeTruthy();
    const quota = (await (await page.request.get("/api/models")).json()).quota;

    const requests: string[] = [];
    page.on("request", request => {
      if (new URL(request.url()).pathname === "/api/translate") requests.push(request.postDataJSON().text);
    });
    await page.goto("/favorites");
    await page.getByRole("button", { name: "Restore", exact: true }).click();
    await expect(page.getByRole("textbox", { name: "Translation", exact: true })).toHaveValue(mockText);
    const translate = page.getByRole("button", { name: "Translate again" });
    await expect(translate).toBeEnabled();
    await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 1300)));
    expect(requests).toEqual([]);
    expect((await (await page.request.get("/api/models")).json()).quota).toEqual(quota);
    await translate.click();
    await expect.poll(() => requests).toEqual([original]);
    await expect(page.getByRole("textbox", { name: "Translation", exact: true })).toHaveValue(mockText);
  } finally { await admin.dispose(); }
});

test("requires a new dictionary lookup after a language change before saving", async ({ page, playwright, baseURL }) => {
  if (!baseURL) throw new Error("Missing browser test origin");
  const admin = await playwright.request.newContext({ baseURL,
    extraHTTPHeaders: { Origin: baseURL, Cookie: `translator=${browserAdminSession}` } });
  try {
    await register(admin, page, baseURL);
    await page.goto("/");
    await page.getByRole("button", { name: "Dictionary", exact: true }).click();
    await page.getByRole("textbox", { name: "Word or phrase" }).fill("notebook");
    const language = page.getByLabel("Word language");
    const lookup = page.getByRole("button", { name: "Look up", exact: true });
    const save = page.getByRole("button", { name: "Save to vocabulary", exact: true });
    await expect(language.locator('option[value="sl"]')).toHaveText("Slovene");
    await expect(language.locator('option[value="x-base64"]')).toHaveCount(0);
    await expect(language.locator('option[value="lzh"]')).toHaveText("Classical Chinese");
    await expect(language.locator('option[value="zh-x-early-modern"]')).toHaveText("Early Modern Vernacular Chinese");
    await expect(language.locator('option[value="zh-x-modern-vernacular"]')).toHaveText("Modern Vernacular Chinese");
    await language.selectOption("zh-x-early-modern");
    await lookup.click();
    await expect(save).toBeVisible();
    await language.selectOption("ja");
    await expect(page.getByText("Lookup settings changed.", { exact: false })).toBeVisible();
    await expect(save).toHaveCount(0);
    expect(await (await page.request.get("/api/vocabulary")).json()).toEqual([]);
    await lookup.click();
    await expect(save).toBeVisible();
    await save.click();
    await expect(page.getByText("Saved to vocabulary", { exact: true })).toBeVisible();
    const vocabulary = await (await page.request.get("/api/vocabulary")).json();
    expect(vocabulary).toEqual([expect.objectContaining({ word: "notebook", source_lang: "ja", meaning_lang: "en" })]);
    await page.addInitScript(() => localStorage.setItem("i18nextLng", "zh-CN"));
    await page.reload();
    await page.getByRole("button", { name: "查词", exact: true }).click();
    const wordLanguage = page.getByLabel("词条语言");
    await expect(wordLanguage.locator('option[value="sl"]')).toHaveText("斯洛文尼亚语");
    await expect(wordLanguage.locator('option[value="x-binary"]')).toHaveCount(0);
    const labels = await wordLanguage.locator("option").allTextContents();
    const chineseStart = labels.indexOf("中文（简体）");
    expect(labels.slice(chineseStart, chineseStart + 6)).toEqual([
      "中文（简体）", "中文（繁体）", "中文（粤语）", "中文（近代白话文）", "中文（现代白话文）", "中文（古文）",
    ]);
  } finally { await admin.dispose(); }
});
