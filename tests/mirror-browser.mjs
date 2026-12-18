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
  const value = await get(".mirror-lab .dx-main").innerText();
  assert.ok(!/NaN|undefined|Infinity/.test(value), value);
  await get(".mirror-lab .dx-schematic>svg").waitFor();
  assert.ok(
    await get(".mirror-lab .dx-schematic>svg").evaluate(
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

const choose = (k) => page.click("[data-mirror=" + k + "]");
try {
  await page.goto(
    process.argv[2] ??
      pathToFileURL(resolve("dist/COSMOS-Current-Mirror-Lab.html")).href,
  );
  await page.keyboard.press("Escape");
  await fits();
  await get("[data-mirror-patch=clm]").click();
  await number("mirror-out", 1.35);
  await shot("05-mirror");
  await click("匹配 VDS");
  assert.match(await get(".dx-metrics").innerText(), /0 %/);
  await click("PMOS 上拉");
  assert.match(await get(".dx-schematic").innerText(), /VSG/);
  await click("NMOS 下拉");
  for (let k of [
    "basic",
    "scaling",
    "distribution",
    "pvt",
    "cascode",
    "wide",
    "generator",
    "network",
    "active",
    "ota",
  ]) {
    await choose(k);
    await fits();
    if (["wide", "distribution", "ota"].includes(k)) await shot("05-" + k);
    await allPlots();
    if (k === "distribution") {
      await get(".mx-branch button").last().click();
      await click("＋ 添加支路");
      assert.equal(await get(".mx-branch").count(), 5);
    }
    if (k === "generator")
      for (const v of [
        "auto",
        "diode",
        "scale",
        "resistor",
        "follower",
        "stack",
        "manual",
      ]) {
        await page.selectOption("[aria-label=偏置方案]", v);
        await fits();
      }
    if (k === "network")
      for (const v of ["cs", "load", "sf", "cg", "cascode", "tail"]) {
        await page.selectOption("[aria-label=偏置对象]", v);
        await fits();
      }
  }
  await click("小信号模式");
  await chart("增益");
  assert.match(await get(".dx-dock").innerText(), /100/);
  await shot("05-gain");
  await click("器件模式");
  await click("原理图");
  await number("mirror-vid", 0.8);
  await fits();
  await get(".dx-play").click();
  await page.waitForTimeout(400);
  await get(".dx-play").click();
  await click("恢复静态");
  await get("[data-mirror-patch=clm]").click();
  assert.match(await get(".dx-status").innerText(), /不唯一/);
  await click("外部钳位 Vout");
  await number("mirror-out", 0.85);
  await fits();
  console.log(
    "PASS 10 mirror experiments and plots, PMOS/NMOS, all 7 bias choices and 6 applications, transfer and no unique solution",
  );
  await compare();
  await click("推导");
  await click("物理解释");
  await click("精简");
  await choose("network");
  await get(".dx-left")
    .getByText("Differential Lab ↗", { exact: true })
    .click();
  await get('[data-experiment="common-mode"][aria-pressed=true]').waitFor();
  await click("Current Mirror Lab");
  await choose("ota");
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
    "PASS OTA AC, 10 A/B presets, cross-lab bias handoff, 5 viewport sizes, no runtime errors",
  );
} finally {
  await browser.close();
}
