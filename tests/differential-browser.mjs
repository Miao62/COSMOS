import { chromium } from "playwright-core";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const out = resolve(process.env.COSMOS_QA_DIR ?? "test-results");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath:
    process.env.COSMOS_BROWSER ??
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.setDefaultTimeout(4500);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
const get = (s) => page.locator(s);
const click = async (s) =>
  page.getByRole("button", { name: s, exact: true }).first().click();
const chart = (s) =>
  get(".dx-tabs button")
    .filter({ hasText: new RegExp("^" + s + "$") })
    .first()
    .click();
async function number(k, value) {
  const inp = get('[data-knob="' + k + '"] input:not([type=range])').first();
  await inp.fill(String(value));
  await inp.press("Enter");
}
const shot = async (k) => {
  await page.mouse.move(0, 0);
  await page.waitForTimeout(340);
  await page.screenshot({ path: resolve(out, k + ".png") });
};
async function fits() {
  await page.waitForTimeout(70);
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  const value = await get(".dx-main").innerText();
  assert.ok(!/NaN|undefined|Infinity/.test(value), value);
  await get(".dx-schematic>svg").waitFor();
  assert.ok(
    await get(".dx-schematic>svg").evaluate(
      (el) => el.getBoundingClientRect().height > 150,
    ),
  );
}
async function allPlots() {
  const tabs = get(".dx-tabs>div:first-child>button");
  for (let i = 0; i < (await tabs.count()); i++) {
    await tabs.nth(i).click();
    await fits();
  }
}
async function compare() {
  await get(".dx-save button").first().click();
  await get(".dx-save button").last().click();
  await get(".dx-compare").click();
  assert.equal(await get(".df-preset-col button").count(), 11);
  for (let i = 0; i < 11; i++) {
    await get(".df-preset-col button").nth(i).click();
    assert.ok((await get(".df-cmp-table tbody tr").count()) >= 9);
    assert.ok(!/NaN|undefined/.test(await get(".df-cmp-table").innerText()));
  }
  await page.keyboard.press("Escape");
  await get(".df-compare-body").waitFor({ state: "detached" });
}

const choose = (k) => page.click("[data-experiment=" + k + "]");
try {
  await page.goto(
    process.argv[2] ??
      pathToFileURL(resolve("dist/COSMOS-Differential-Lab.html")).href,
  );
  await page.keyboard.press("Escape");
  await fits();
  await number("vdiff", 105);
  assert.match(await get(".dx-distribution").innerText(), /7[0-9]\./);
  await shot("04-steering");
  await click("调 Vin1 / Vin2 ⇄");
  const direct = get(".dx-slider input:not([type=range])").first();
  await direct.fill("1.05");
  await direct.press("Enter");
  await click("调 VCM / Vdiff ⇄");
  assert.ok(+(await direct.inputValue()) > 150);
  await click("差模归零");
  for (const s of [
    "差模半电路",
    "共模等效",
    "小信号",
    "原理图",
    "推导",
    "物理解释",
    "精简",
  ])
    await click(s);
  await get(".dx-play").click();
  await page.waitForTimeout(550);
  assert.doesNotMatch(await get(".dx-distribution").innerText(), /50\.0%/);
  await get(".dx-play").click();
  for (let k of [
    "basic",
    "signals",
    "vp",
    "degenerated",
    "common-mode",
    "mismatch",
    "icmr",
    "active-load",
    "cascode",
    "frequency",
    "vga",
    "gilbert",
  ]) {
    await choose(k);
    await fits();
    if (["mismatch", "gilbert", "frequency"].includes(k)) await shot("04-" + k);
    await allPlots();
    if (k === "degenerated") {
      await click("双尾源 · 2RS");
      assert.match(await get(".dx-stage").innerText(), /双尾源/);
    }
    if (k === "mismatch") {
      await chart("热力图");
      await get(".dx-heat button").nth(35).click();
      await chart("波形");
      await click("误差");
    }
    if (k === "gilbert") {
      await click("手动分配");
      await number("gilbertRatio", 50);
      assert.match(await get(".dx-metrics").innerText(), /0 V\/V/);
    }
    if (k === "icmr") {
      await number("vcm", 0.3);
      assert.match(await get(".dx-status").innerText(), /失效/);
    }
  }
  console.log(
    "PASS 12 differential experiments, plot tabs, linked inputs, animation, half circuit, clipping, formulas, heatmap, Gilbert sign",
  );
  await compare();
  await choose("basic");
  await click("小信号模式");
  for (let k of ["rs", "rss", "mismatch", "clm", "body", "cp"])
    await get("[data-diff-patch=" + k + "]").click();
  await fits();
  await click("重置");
  await click("差模半电路");
  await click("Common Source ↗");
  await get(".amplifier").waitFor();
  await click("Differential Lab");
  for (const [width, height] of [
    [1380, 860],
    [1280, 720],
    [1024, 700],
    [940, 620],
    [800, 600],
  ]) {
    await page.setViewportSize({ width, height });
    await fits();
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS 10 A/B presets, 6 simultaneous patches, cross-lab navigation, 5 viewport sizes, no console errors",
  );
} finally {
  await browser.close();
}
