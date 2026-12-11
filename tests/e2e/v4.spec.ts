import { expect, test, type Page } from "@playwright/test";
import { browserAdminSession } from "../unsplash-fixture.ts";

async function labelImage(page: Page, text: string) {
  return Buffer.from(await page.evaluate(value => {
    const canvas = document.createElement("canvas");
    canvas.width = 960;
    canvas.height = 220;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "white";
    context.fillRect(0, 0, 960, 220);
    context.fillStyle = "black";
    context.font = "bold 55px Arial, Microsoft YaHei, Yu Gothic, sans-serif";
    context.fillText(value, 34, 125);
    return canvas.toDataURL("image/png").split(",")[1];
  }, text), "base64");
}

test("applies the new default brand and preserves explicitly saved names", async ({ page, baseURL }) => {
  await page.goto("/login");
  await expect(page).toHaveTitle("TransStack");
  await expect(page.getByRole("link", { name: "TransStack", exact: true })).toBeVisible();
  await expect(page.getByText("Multi-model AI Translation Workspace")).toBeVisible();
  await page.context().addCookies([{ name: "translator", value: browserAdminSession, url: baseURL! }]);
  await page.goto("/admin?tab=settings&section=site");
  const siteName = page.getByLabel("Site name");
  const previous = await siteName.inputValue();
  try {
    for (const name of ["AI Web Translator", "Fixture custom site"]) {
      await siteName.fill(name);
      await page.getByRole("button", { name: "Save settings" }).click();
      await expect(page).toHaveTitle(name);
      await page.reload();
      await expect(siteName).toHaveValue(name);
    }
    await page.getByRole("button", { name: "Use default site name" }).click();
    await page.getByRole("button", { name: "Save settings" }).click();
    await expect(page).toHaveTitle("TransStack");
  } finally {
    const current = await (await page.request.get("/api/admin/settings")).json();
    await page.request.patch("/api/admin/settings", { headers: { Origin: baseURL! }, data: { ...current, name: previous } });
  }
});

test("camera handoff, crop, OCR and editable translation stay within the browser until submit", async ({ page, baseURL }, info) => {
  await page.context().addCookies([{ name: "translator", value: browserAdminSession, url: baseURL! }]);
  await page.setViewportSize({ width: 390, height: 790 });
  const posts: string[] = [];
  const leakage: string[] = [];
  const assets: string[] = [];
  page.on("request", request => {
    if (request.method() === "POST" && request.url().endsWith("/api/translate")) posts.push(request.postData() ?? "");
    if (!request.url().startsWith(baseURL! + "/")) leakage.push(request.url());
    if (request.url().includes("/ocr-v7/")) assets.push(request.url());
  });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Take photo" })).toBeVisible();
  await expect(page.locator("input[capture]")).toHaveAttribute("capture", "environment");
  await expect(page.locator("input[capture]")).toHaveAttribute("accept", "image/*");
  expect(assets).toEqual([]);
  const photo = await labelImage(page, "LOCAL OCR SAMPLE");
  const choice = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Take photo" }).click();
  await (await choice).setFiles({ name: "private-fixture-name.png", mimeType: "image/png", buffer: photo });
  await expect(page).toHaveURL(/\/image$/);
  const preview = page.getByRole("img", { name: "Photo preview" });
  await expect(preview).toBeVisible();
  expect(assets).toEqual([]);
  const dimensions = () => preview.evaluate((node: HTMLCanvasElement) => [node.width, node.height]);
  await expect.poll(dimensions).toEqual([960, 220]);
  const rotate = page.getByRole("button", { name: "Rotate 90°" });
  await rotate.click();
  await expect.poll(dimensions).toEqual([220, 960]);
  for (let turn = 0; turn < 3; turn++) await rotate.click();
  await expect.poll(dimensions).toEqual([960, 220]);
  await page.getByRole("button", { name: "Crop", exact: true }).click();
  const left = page.getByRole("slider", { name: "Left" });
  await left.press("ArrowRight");
  await expect(left).toHaveValue("1");
  const start = Date.now();
  await page.getByRole("button", { name: "Recognize text" }).click();
  const source = page.getByRole("textbox", { name: "Editable source" });
  await expect(source).toHaveValue(/LOCAL OCR SAMPLE/i, { timeout: 45_000 });
  console.log(`${info.project.name} EN first recognition ${Date.now() - start} ms`);
  expect(posts).toEqual([]);
  expect(leakage).toEqual([]);
  await source.fill("Corrected OCR text");
  await page.getByRole("button", { name: "Translate", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Translation", exact: true })).not.toBeEmpty();
  expect(posts).toHaveLength(1);
  expect(JSON.parse(posts[0])).toMatchObject({ text: "Corrected OCR text", saveHistory: false });
  expect(posts[0]).not.toContain("private-fixture-name");
  await expect(page.getByRole("button", { name: "Copy translation", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("recognizes Chinese, Japanese, German and French using on-demand language data", async ({ page, baseURL }, info) => {
  test.skip(info.project.name !== "chromium", "Repeat multilingual resource check in the reference browser");
  test.setTimeout(120_000);
  await page.context().addCookies([{ name: "translator", value: browserAdminSession, url: baseURL! }]);
  await page.goto("/image");
  for (const [code, text, match] of [
    ["chi_sim+eng", "简体中文 25 cm", /简\s*体\s*中\s*文\s*25\s*cm/],
    ["chi_tra+eng", "繁體中文 25 cm", /繁\s*體\s*中\s*文\s*25\s*cm/],
    ["jpn+eng", "日本語 25 cm", /日\s*本\s*語\s*25\s*cm/],
    ["deu+eng", "Käse Größe 25 cm", /Käse.*Größe.*25 cm/i],
    ["fra+eng", "Crème brûlée 25 cm", /Crème.*brûlée.*25 cm/i],
  ] as const) {
    const buffer = await labelImage(page, text);
    await page.locator('input[type=file]:not([capture])').setInputFiles({ name: "sample.png", mimeType: "image/png", buffer });
    await page.getByLabel("OCR language").selectOption(code);
    const pack = page.waitForResponse(response => response.url().endsWith(`${code.split("+")[0]}.traineddata.gz`));
    const start = Date.now();
    await page.getByRole("button", { name: "Recognize text" }).click();
    expect((await pack).ok()).toBeTruthy();
    await expect(page.getByRole("textbox", { name: "Editable source" })).toHaveValue(match, { timeout: 45_000 });
    console.log(`${code} first recognition ${Date.now() - start} ms`);
    const again = Date.now();
    const checked = page.getByRole("textbox", { name: "Editable source" });
    await checked.clear();
    await page.getByRole("button", { name: "Recognize text" }).click();
    await expect(checked).toHaveValue(match, { timeout: 45_000 });
    console.log(`${code} repeat recognition ${Date.now() - again} ms`);
  }
});

test("replacing a photo during OCR prevents late results and keeps manual entry available", async ({ page, baseURL }, info) => {
  test.skip(info.project.name !== "chromium", "Worker request interception checked in Chromium");
  await page.context().addCookies([{ name: "translator", value: browserAdminSession, url: baseURL! }]);
  await page.goto("/image");
  const first = await labelImage(page, "FIRST PHOTO");
  const second = await labelImage(page, "SECOND PHOTO");
  const album = page.locator('input[type=file]:not([capture])');
  await album.setInputFiles({ name: "first.png", mimeType: "image/png", buffer: first });
  const packRequested = page.waitForRequest("**/eng.traineddata.gz");
  const release = Promise.withResolvers<void>();
  await page.route("**/eng.traineddata.gz", async route => {
    await release.promise;
    await route.continue().catch(() => {});
  });
  try {
    await page.getByRole("button", { name: "Recognize text" }).click();
    await packRequested;
    await page.getByRole("button", { name: "Stop recognition" }).click();
    await expect(page.getByText("Text recognition stopped.")).toBeVisible();
    await album.setInputFiles({ name: "second.png", mimeType: "image/png", buffer: second });
  } finally { release.resolve(); }
  const source = page.getByRole("textbox", { name: "Editable source" });
  await expect(source).toBeEmpty();
  await page.getByRole("button", { name: "Recognize text" }).click();
  await expect(source).toHaveValue(/SECOND PHOTO/i, { timeout: 45_000 });
  const heic = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypheic"), Buffer.alloc(12)]);
  await album.setInputFiles({ name: "fixture.heic", mimeType: "image/heic", buffer: heic });
  await expect(page.getByRole("alert")).toContainText("HEIC or HEIF could not be opened");
  await source.fill("Manual text still works");
  await expect(page.getByRole("button", { name: "Translate", exact: true })).toBeEnabled();
});
