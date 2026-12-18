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
const page = await browser.newPage({
  viewport: { width: 1440, height: 900 },
  reducedMotion: "reduce",
});
page.setDefaultTimeout(4500);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
const root = page.locator("main.differential-lab:not(.mirror-lab)");
const get = (s) => root.locator(s);
const choose = (k) => get("[data-experiment=" + k + "]").click();
const shot = async (k) => {
  await page.mouse.move(1, 1);
  await page.waitForTimeout(150);
  await page.screenshot({ path: resolve(out, k + ".png") });
};

const url =
  process.argv[2] ??
  pathToFileURL(resolve("dist/COSMOS-Differential-Lab.html")).href;
const only = process.argv[3];
const btn = (s, base = root) =>
  base.getByRole("button", { name: s, exact: true });
const click = (s) => btn(s).click();
const chart = (s) => btn(s, get(".dx-tabs>div:first-child")).click();
const view = (s) => btn(s, get(".dx-view")).click();
const selected = async (area) =>
  get(area + " [aria-pressed=true]")
    .first()
    .innerText();
const knob = (k) => get('[data-field="' + k + '"] input:not([type=range])');
const read = async (k) => +(await knob(k).inputValue());
async function enter(k, value) {
  await knob(k).fill(String(value));
  await knob(k).press("Enter");
}
async function begin() {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(url);
  await page.keyboard.press("Escape");
  await root.waitFor();
}
async function drag(el, start, end) {
  const rect = await el.boundingBox();
  assert.ok(rect && rect.height > 1);
  const { x, y, width, height } = rect;
  await page.mouse.move(x + start * width, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + end * width, y + height / 2, { steps: 18 });
  await page.mouse.up();
}
async function focusMatches(field) {
  const active = await page.evaluate(
    () =>
      document.activeElement?.closest("[data-field]")?.dataset.field ??
      document.activeElement?.closest("[data-diff-patch]")?.dataset.diffPatch,
  );
  if (active === "rss" && field === "rss") return;
  if (active === "mismatch" && field.startsWith("delta")) return;
  assert.equal(active, field, "Focus " + field + " (received " + active + ")");
}
async function sessions() {
  await enter("iss", "0.17 mA");
  assert.equal(await read("iss"), 170);
  await enter("vdiff", "0.105 V");
  assert.equal(await read("vdiff"), 105);
  await enter("vdiff", "200 kΩ");
  assert.equal(await knob("vdiff").getAttribute("aria-invalid"), "true");
  await knob("vdiff").press("Escape");
  await knob("vdiff").blur();
  assert.equal(await read("vdiff"), 105);
  await page.keyboard.press("Control+z");
  assert.equal(await read("vdiff"), 0);
  await page.keyboard.press("Control+Shift+z");
  assert.equal(await read("vdiff"), 105);
  await drag(get("[data-field=iss] input[type=range]"), 0.2, 0.7);
  assert.ok((await read("iss")) > 650);
  await click("撤销");
  assert.equal(await read("iss"), 170, "slider drag undo");
  await drag(get(".dx-graph svg"), 0.14, 0.82);
  assert.ok((await read("vdiff")) > 200);
  await click("撤销");
  assert.equal(await read("vdiff"), 105, "curve drag undo");
  await get(".dx-graph svg").press("ArrowRight");
  assert.ok((await read("vdiff")) > 105);
  await click("撤销");
  await chart("电流差");
  await view("差模半电路");
  await get(".dx-tabs select").selectOption("10%");
  await get(".dx-save button").first().click();
  await click("−120 mV");
  await enter("iss", 250);
  await view("原理图");
  await chart("VP");
  await get(".dx-save button").last().click();
  await click("叠加 A");
  assert.match(await get(".dx-legend").innerText(), /A /);
  await click("叠加 B");
  assert.match(await get(".dx-legend").innerText(), /B /);
  await get(".dx-compare").click();
  assert.equal(await get(".df-preset-col button").count(), 11);
  await shot("04-ux-compare");
  await get(".df-compare-foot button").first().click();
  assert.equal(await read("iss"), 170);
  assert.equal(await read("vdiff"), 105);
  assert.equal(await selected(".dx-tabs"), "电流差");
  assert.equal(await selected(".dx-view"), "差模半电路");
  await click("撤销");
  assert.equal(await read("iss"), 250);
  assert.equal(await selected(".dx-tabs"), "VP");
  await click("重做");
  assert.equal(await read("iss"), 170);
  await choose("signals");
  await click("误差");
  await drag(get(".dx-graph svg"), 0.12, 0.52);
  assert.ok(await btn("返回偏置").isVisible());
  assert.ok(await btn("▷ 继续").isVisible());
  await click("返回偏置");
  await view("共模等效");
  await click("物理解释");
  await choose("basic");
  assert.equal(await selected(".dx-view"), "差模半电路");
  assert.equal(await selected(".dx-tabs"), "电流差");
  assert.equal(await get(".dx-tabs select").inputValue(), "10%");
  await click("重置");
  assert.equal(await read("vdiff"), 0);
  assert.equal(await selected(".dx-view"), "原理图");
  await click("撤销");
  assert.equal(await read("vdiff"), 105);
  await choose("signals");
  assert.equal(await selected(".dx-view"), "共模等效");
  assert.equal(await selected(".dx-tabs .dx-seg"), "误差");
  assert.equal(await selected(".dx-formula"), "物理解释");
  await click("精简");
  await choose("frequency");
  await click("CM→DM");
  await enter("freqHz", "250 MHz");
  await enter("cp", "0.5 pF");
  assert.equal(await read("cp"), 500);
  await choose("basic");
  await choose("frequency");
  assert.equal(await selected(".dx-tabs .dx-seg"), "CM→DM");
  assert.equal(await read("freqHz"), 250);
  await choose("mismatch");
  await get(".dx-heat button").nth(31).click();
  assert.equal(await get(".dx-heat button[aria-pressed=true]").count(), 1);
  await click("撤销");
  assert.equal(await read("rss"), 40);
  await choose("gilbert");
  await chart("乘法");
  const sweep = get(".dx-graph svg");
  await sweep.press("Home");
  assert.match(await get(".dx-distribution").innerText(), /50\.0%/);
  await sweep.press("Shift+ArrowRight");
  assert.doesNotMatch(await get(".dx-distribution").innerText(), /50\.0%/);
  await click("清除游标");
  assert.equal(await read("gilbertVctrl"), 80);
  await choose("basic");
  await click("重置");
  await get("[data-diff-patch=rs]").click();
  await page.keyboard.press("Control+z");
  assert.equal(
    await get("[data-diff-patch=rs]").getAttribute("aria-pressed"),
    "false",
  );
  console.log(
    "PASS SI input, validation, one-step plot/slider drags, keyboard, A/B snapshots, heatmap, reset and chart/diagram recall",
  );
}
async function checkTargets(testViews = false) {
  let total = 0;
  for (const attr of testViews
    ? ["data-node"]
    : ["data-metric", "data-node", "data-bar", "data-matrix"]) {
    const controls = get("[" + attr + "]");
    const count = await controls.count();
    for (let i = 0; i < count; i++) {
      const button = controls.nth(i);
      const field = await button.getAttribute(attr);
      try {
        await button.click();
        await focusMatches(field);
      } catch (error) {
        console.error(
          "Link",
          await get(".dx-heading h1").innerText(),
          attr,
          field,
          i,
          await button.getAttribute("aria-label"),
        );
        throw error;
      }
      total++;
    }
  }
  return total;
}
async function links() {
  const ids = await get("[data-experiment]").evaluateAll((els) =>
    els.map((el) => el.dataset.experiment),
  );
  assert.equal(ids.length, 12);
  let count = 0;
  for (const id of ids) {
    await choose(id);
    await click("重置");
    count += await checkTargets();
    if (id === "cascode" || id === "common-mode" || id === "active-load") {
      for (const s of ["差模半电路", "共模等效", "小信号"]) {
        await view(s);
        count += await checkTargets(true);
      }
      await view("原理图");
    }
  }
  await choose("basic");
  for (const [name, k] of [
    ["rs", "rs"],
    ["rss", "rss"],
    ["clm", "lambda"],
    ["body", "gamma"],
    ["mismatch", "deltaRdPct"],
    ["cp", "cp"],
  ]) {
    await get("[data-diff-patch=" + name + "]").click();
    await focusMatches(k);
  }
  await click("双尾源 · 2RS");
  await shot("04-ux-patches");
  count += await checkTargets();
  await click("小信号模式");
  await view("小信号");
  count += await checkTargets(true);
  await btn("调节左输入管").press("Enter");
  await focusMatches("gm");
  await click("放大电路");
  await shot("04-ux-zoom");
  assert.equal(await get(".dx-dock").isVisible(), false);
  await click("还原电路");
  assert.equal(await get(".dx-dock").isVisible(), true);
  console.log(
    "PASS",
    count,
    "schematic, table, headroom and reading links across all 12 lessons, plus patch reveal and keyboard",
  );
}
async function transferCheck() {
  await choose("basic");
  await click("重置");
  await enter("vdiff", 83);
  await enter("iss", 167);
  await view("差模半电路");
  await chart("电流差");
  await page.evaluate(() => (location.hash = "memory-lab"));
  await page.locator('[data-lesson-id="mem-sense"]').click();
  await page
    .locator('main[data-lesson="mem-sense"]')
    .getByRole("button", { name: "60 mV", exact: true })
    .first()
    .click();
  await page.locator('[data-send="differential-lab"]').first().click();
  await page.getByRole("button", { name: "复制并查看" }).click();
  await get("[data-experiment=basic][aria-pressed=true]").waitFor();
  assert.equal(await read("vdiff"), 60);
  await click("撤销");
  assert.equal(await read("vdiff"), 83);
  assert.equal(await read("iss"), 167);
  assert.equal(await selected(".dx-view"), "差模半电路");
  await click("重做");
  assert.equal(await read("vdiff"), 60);
  await enter("iss", "220 µA");
  await click("接收前设计");
  assert.equal(await read("vdiff"), 83);
  assert.equal(await selected(".dx-tabs"), "电流差");
  await click("撤销");
  assert.equal(await read("iss"), 220);
  await choose("common-mode");
  await click("重置");
  await enter("iss", 319);
  await enter("rss", 55);
  await view("共模等效");
  await chart("波形");
  await page.evaluate(() => (location.hash = "current-mirror-lab"));
  const mirror = page.locator(".mirror-lab");
  await mirror.locator('[data-mirror="network"]').click();
  await mirror
    .locator(".dx-left")
    .getByText("Differential Lab ↗", { exact: true })
    .click();
  await get("[data-experiment=common-mode][aria-pressed=true]").waitFor();
  assert.notEqual(await read("iss"), 319);
  await shot("04-ux-incoming");
  await click("撤销");
  assert.equal(await read("iss"), 319);
  assert.equal(await read("rss"), 55);
  assert.equal(await selected(".dx-view"), "共模等效");
  assert.equal(await selected(".dx-tabs"), "波形");
  await click("重做");
  assert.notEqual(await read("iss"), 319);
  await click("接收前设计");
  assert.equal(await read("iss"), 319);
  console.log(
    "PASS memory and mirror transfers, receiving-state restore, local edit undo and redo",
  );
}
async function geometry() {
  const ids = await get("[data-experiment]").evaluateAll((els) =>
    els.map((el) => el.dataset.experiment),
  );
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [1024, 700],
    [940, 620],
    [820, 865],
    [800, 600],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    for (const id of ids) {
      await choose(id);
      await click("重置");
      await page.waitForTimeout(32);
      const stats = await root.evaluate((el) => {
        const $ = (s) => el.querySelector(s);
        const box = (s) => $(s).getBoundingClientRect();
        const labels = [...el.querySelectorAll(".dx-schematic>svg text")];
        const overlaps = [];
        for (let i = 0; i < labels.length; i++) {
          const a = labels[i].getBoundingClientRect();
          for (const b of labels.slice(i + 1)) {
            const c = b.getBoundingClientRect();
            const x = Math.min(a.right, c.right) - Math.max(a.left, c.left);
            const y = Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top);
            if (x > 2 && y > Math.min(a.height, c.height) * 0.38)
              overlaps.push([labels[i].textContent, b.textContent]);
          }
        }
        const overflow = (s) =>
          Math.max(
            0,
            ...[...el.querySelectorAll(s)].map(
              (b) => b.scrollWidth - b.clientWidth,
            ),
          );
        return {
          body: document.documentElement.scrollWidth - innerWidth,
          overlaps,
          main: overflow(
            ".dx-main,.dx-right,.dx-heading,.dx-tools,.dx-designs,.dx-group,.experiment-bar,.experiment-actions",
          ),
          width: Math.round(box(".dx-schematic>svg").width),
          height: Math.round(box(".dx-schematic>svg").height),
          graph: Math.round(box(".dx-dock").height),
          active:
            box("[data-experiment][aria-pressed=true]").right <=
            box(".dx-experiments").right + 2,
        };
      });
      assert.ok(
        stats.body <= 1 &&
          stats.main <= 2 &&
          stats.width >= 315 &&
          stats.height > 150 &&
          stats.graph >= 165 &&
          stats.active,
        JSON.stringify({ width, id, stats }),
      );
      assert.deepEqual(
        stats.overlaps,
        [],
        "Overlapping labels " + width + " " + id,
      );
      assert.doesNotMatch(
        await get(".dx-main").innerText(),
        /NaN|Infinity|undefined/,
      );
      if (
        (width === 390 && id === "basic") ||
        (width === 940 && id === "mismatch") ||
        (width === 820 && id === "signals") ||
        (width === 1440 && id === "basic") ||
        (width === 1024 && id === "icmr")
      )
        await shot("04-ux-" + width + "-" + id);
    }
    if (width === 390) {
      await choose("basic");
      await get("[data-node=vin1]").first().click();
      await focusMatches("vin1");
      await click("回到电路 ↑");
      await click("放大电路");
      await shot("04-ux-mobile-detail");
      await click("还原电路");
      await click("调参 ↓");
      await get(".dx-save button").first().click();
      await get(".dx-compare").click();
      await shot("04-ux-mobile-compare");
      await get(".df-compare-foot button").first().click();
    }
    console.log("PASS 12 lessons", width, height);
  }
}
try {
  await begin();
  if (process.argv[3] === "--shots") {
    for (const [width, height, id] of [
      [1440, 900, "basic"],
      [1280, 720, "frequency"],
      [940, 620, "mismatch"],
      [820, 865, "signals"],
      [390, 844, "basic"],
      [1280, 720, "cascode"],
      [1366, 768, "active-load"],
      [1280, 800, "gilbert"],
      [1024, 700, "icmr"],
      [1440, 900, "signals"],
    ]) {
      await page.setViewportSize({ width, height });
      await choose(id);
      await shot("after-" + id + "-" + width);
    }
  }

  if (!only || only === "sessions") await sessions();
  if (!only || only === "links") await links();
  if (!only || only === "transfer") await transferCheck();
  if (!only || only === "geometry") await geometry();
  assert.deepEqual(errors, []);
} catch (e) {
  await shot("04-ux-failure-" + (only ?? "all"));
  console.error(errors);
  throw e;
} finally {
  await browser.close();
}
