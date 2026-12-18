// Run after the offline build. This script opens only a fresh browser profile.
import { chromium } from "playwright-core";
import { mkdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const url = (
  process.argv[2] ?? pathToFileURL(resolve("dist/COSMOS.html")).href
).split("#")[0];
const out = resolve(process.env.COSMOS_QA_DIR ?? "test-results", "usability");
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath:
    process.env.COSMOS_BROWSER ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
});
const p = await browser.newPage({
  viewport: { width: 1366, height: 768 },
  reducedMotion: "reduce",
  hasTouch: true,
});
p.setDefaultTimeout(5500);
const failures = [],
  issues = [],
  logs = [];
const one = (s) => p.locator(s).first();
const click = (s) => one(s).click();
const press = (name) =>
  p.getByRole("button", { name, exact: true }).first().click();
const settled = () =>
  p.evaluate(
    () =>
      new Promise((r) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => requestAnimationFrame(r)),
        ),
      ),
  );
const resize = async (width, height) => {
  await p.setViewportSize({ width, height });
  await settled();
};
const workspace = async (id) => {
  await click('[data-workspace="' + id + '"]');
  await one(
    '[data-workspace="' +
      id +
      '"][aria-current=page],[data-workspace="' +
      id +
      '"][aria-pressed=true]',
  ).waitFor();
  await settled();
};
const lesson = async (id) => {
  await click('[data-lesson-id="' + id + '"]');
  await one('.studio[data-lesson="' + id + '"]').waitFor();
  await settled();
};
const graph = async (name) => {
  await click('[data-graph="' + name + '"]');
  await settled();
};
const screenshot = async (name) => {
  await settled();
  await p.screenshot({ path: resolve(out, name + ".png") });
};
const section = async (name) => {
  await click('.section-select button[aria-label="' + name + ' CMOS"]');
  await settled();
};
const open = async (id) => {
  if (p.url() !== "about:blank") await p.goto("about:blank");
  await p.goto(url + "#" + id);
  await p.keyboard.press("Escape");
  await p.locator(".splash").waitFor({ state: "detached", timeout: 10000 });
  await settled();
};
const holder = one(".scope-split:visible");
const grip = holder.locator(".scope-grip");
const height = async () => Number(await grip.getAttribute("aria-valuenow"));
const mode = () => holder.getAttribute("data-sizing");
const atRest = async () => {
  const state = await holder.evaluate((el) => {
    const first = el.firstElementChild,
      last = el.lastElementChild,
      sep = el.querySelector(".scope-grip");
    const top = first.getBoundingClientRect(),
      bottom = last.getBoundingClientRect();
    return {
      id: el.dataset.scope,
      body: el.clientHeight,
      overflow: el.scrollHeight - el.clientHeight,
      width: el.clientWidth,
      bottom: bottom.height,
      top: top.height,
      gap: bottom.top - top.bottom,
      current: +sep.getAttribute("aria-valuenow"),
      min: +sep.getAttribute("aria-valuemin"),
      max: +sep.getAttribute("aria-valuemax"),
    };
  });
  assert.ok(
    state.min <= state.current && state.current <= state.max,
    JSON.stringify(state),
  );
  assert.ok(
    Math.abs(state.current - state.bottom) < 1.1,
    JSON.stringify(state),
  );
  assert.ok(state.gap >= 7 && state.gap < 10, JSON.stringify(state));
  assert.ok(state.overflow <= 1, JSON.stringify(state));
  return state;
};
const drag = async (dy, cancel = false) => {
  const pos = await grip.boundingBox();
  const x = pos.x + pos.width / 2,
    y = pos.y + pos.height / 2;
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x, y + dy, { steps: 5 });
  if (cancel) await p.keyboard.press("Escape");
  await p.mouse.up();
  await p.mouse.move(4, 4);
  await settled();
};
const useDivider = async () => {
  const orig = await atRest();
  assert.equal(await mode(), "自动");
  const before = await p
    .locator(".studio:visible .st-summary")
    .allTextContents();
  await drag(-27);
  assert.equal(await mode(), "手动");
  assert.equal(await height(), Math.min(orig.max, orig.current + 27));
  await atRest();
  await grip.press("ArrowDown");
  assert.equal(
    await height(),
    Math.max(orig.min, Math.min(orig.max, orig.current + 27) - 12),
  );
  await grip.press("Shift+ArrowUp");
  await atRest();
  await grip.press("Home");
  assert.equal(await mode(), "自动");
  assert.equal(await height(), orig.current);
  await drag(37, true);
  assert.equal(await mode(), "自动");
  assert.equal(await height(), orig.current);
  await drag(74);
  assert.equal(await height(), Math.max(orig.min, orig.current - 74));
  await holder.locator(".scope-auto").click();
  assert.equal(await mode(), "自动");
  await grip.press("ArrowUp");
  await grip.dblclick();
  assert.equal(await mode(), "自动");
  assert.equal(await height(), orig.current);
  await resize(1070, 655);
  const tight = await atRest();
  assert.ok(tight.bottom < orig.bottom, JSON.stringify({ orig, tight }));
  await resize(1366, 768);
  await atRest();
  assert.deepEqual(
    await p.locator(".studio:visible .st-summary").allTextContents(),
    before,
  );
  console.log("PASS", orig.id, "drag, keys, cancel, restore and resize");
};
const ids = [
  "digital-device",
  "inverter-lab",
  "switching-lab",
  "gate-lab",
  "sequential-lab",
  "dynamic-lab",
  "memory-lab",
  "io-lab",
  "method-lab",
  "digital-project",
  "op-amp-lab",
  "stability-lab",
  "reference-lab",
];
const check = async (test) => {
  try {
    await test();
  } catch (e) {
    failures.push(String(e));
    throw e;
  }
};
p.on("pageerror", (e) => issues.push(e.message));
p.on("console", (m) => {
  if (m.type() === "error" || m.type() === "warning")
    issues.push(m.text().slice(0, 170));
});
try {
  const part = process.argv[3] || "all";
  if (part === "all" || part === "controls")
    await check(async () => {
      await open("memory-lab");
      await lesson("sram");
      await useDivider();
      await click("[data-start=ax]");
      assert.equal(
        await one("input:focus").getAttribute("aria-label"),
        "访问 βAX",
      );
      assert.equal(
        await one("[data-graph][aria-pressed=true]").innerText(),
        "读 SNM",
      );
      assert.equal(
        await one(".st-figure .st-modes button[aria-pressed=true]").innerText(),
        "四节点",
      );
      await screenshot("sram");
      assert.equal(
        await one(".st-expression [data-term] sub").innerText(),
        "Q",
      );
      const verifyPlane = async () => {
        const bounds = await one(".st-plane-info rect").boundingBox();
        assert.ok(
          Math.abs(bounds.width - bounds.height) < 1,
          JSON.stringify(bounds),
        );
      };
      await verifyPlane();
      await drag(-44);
      await verifyPlane();
      const manually = await height();
      const chartBox = () => one(".st-chart").boundingBox();
      const originalWidth = (await chartBox()).width;
      await click('button[title="展开曲线"]');
      await settled();
      assert.ok((await chartBox()).width > originalWidth + 120);
      assert.ok(await one(".st-right").isVisible());
      assert.equal(await grip.isVisible(), false);
      await verifyPlane();
      await p.keyboard.press("Escape");
      await settled();
      assert.equal(await height(), manually);
      await lesson("dram");
      assert.equal(await mode(), "自动");
      await lesson("sram");
      assert.equal(await mode(), "手动");
      assert.equal(await height(), manually);
      await resize(920, 632);
      await verifyPlane();
      await resize(1366, 768);
      assert.equal(await height(), manually);
      await grip.press("Home");
      await graph("四节点");
      await resize(390, 812);
      await one(".st-chart .st-pick select").selectOption("保持 SNM");
      await settled();
      await verifyPlane();
      assert.equal(
        await one("[data-graph][aria-pressed=true]").innerText(),
        "保持 SNM",
      );
      await one("[data-graph][aria-pressed=true]").press("Home");
      await settled();
      assert.equal(
        await one("[data-graph][aria-pressed=true]").innerText(),
        "四节点",
      );
      await resize(1366, 768);
      await workspace("sequential-lab");
      await lesson("timing");
      await useDivider();
      await click("[data-start=skew]");
      await press("修复 hold");
      await screenshot("timing");
      await section("模拟");
      await workspace("op-amp-lab");
      await lesson("op-spec");
      assert.equal(await p.locator(".st-summary .st-metrics small").count(), 0);
      assert.match(await one(".st-save button").innerText(), /保存 A/);
      await click("[data-start=errDC]");
      const editNumber = async (key, value) => {
        await click("[data-param=" + key + "] .st-value");
        const editor = one("[data-param=" + key + "] input[type=text]");
        await editor.fill(value);
        await editor.press("Enter");
        await settled();
      };
      await editNumber("errDC", "0.5%");
      assert.match(await one(".st-scroll").innerText(), /1990/);
      assert.doesNotMatch(await one(".st-legend").innerText(), /修改前/);
      await screenshot("gain-budget");
      await graph("阶跃建立");
      await editNumber("opA", "2000");
      assert.match(await one(".st-legend").innerText(), /修改前/);
      await one('select[aria-label="对照曲线"]').selectOption("off");
      await settled();
      assert.doesNotMatch(await one(".st-legend").innerText(), /修改前/);
      await press("全部读数");
      assert.ok(await one(".st-all-readings").isVisible());
      assert.equal(await p.locator(".backdrop:visible").count(), 0);
      await p.keyboard.press("Escape");
      assert.equal(await p.locator(".st-all-readings").count(), 0);
      await click(".st-save button");
      await settled();
      assert.match(await one(".st-save button").innerText(), /更新 A/);
      await lesson("op-ota");
      await useDivider();
      await click("[data-start=vdiff]");
      await p.keyboard.press("Shift+ArrowRight");
      await settled();
      await screenshot("ota");
      await workspace("stability-lab");
      await lesson("st-miller");
      assert.ok(await one(".st-quick [data-primary]").isVisible());
      await press("切到两级");
      await useDivider();
      await click("[data-start=cc]");
      await screenshot("miller");
      await graph("根轨迹");
      await drag(-50);
      await click('button[title="展开原理图"]');
      await settled();
      assert.equal(await grip.isVisible(), false);
      await p.keyboard.press("Escape");
      await settled();
      assert.equal(await mode(), "手动");
      await grip.press("Home");
      await workspace("reference-lab");
      await lesson("ref-band");
      await useDivider();
      await press("加入曲率");
      await graph("温度补偿");
      const ySpan = () =>
        one(
          ".st-plot-box svg g[clip-path]:has(path) path[stroke='#63d5c3']",
        ).boundingBox();
      const normal = await ySpan();
      await p.locator(".st-legend>div button").nth(2).click();
      await settled();
      const large = await ySpan();
      assert.ok(large.height > normal.height * 10);
      await screenshot("temperature");
      await click(".st-show-all");
      await settled();
      assert.ok(Math.abs((await ySpan()).height - normal.height) < 1);
      await p.locator(".st-legend>div button").nth(2).click();
      await click('button[title="放大"]');
      await settled();
      assert.equal(await p.locator(".st-show-all").count(), 1);
      await press("复位");
      await settled();
      assert.equal(await p.locator(".st-show-all").count(), 0);
      assert.match(
        await one(".st-schematic").getAttribute("style"),
        /scale\(1\)/,
      );
      assert.equal(await mode(), "自动");
      for (const id of [
        "amplifier-lab",
        "differential-lab",
        "current-mirror-lab",
        "frequency-lab",
        "noise-lab",
        "feedback-lab",
      ]) {
        await workspace(id);
        await useDivider();
      }
    });

  if (part === "all" || part === "tour")
    await check(async () => {
      await resize(1280, 720);
      await open("digital-device");
      const cueErrors = [];
      for (const id of ids) {
        if (id === "op-amp-lab") await section("模拟");
        await workspace(id);
        const choices = await p
          .locator("[data-lesson-id]")
          .evaluateAll((a) => a.map((t) => t.dataset.lessonId));
        for (const item of choices) {
          await lesson(item);
          const start = one("[data-start]");
          const key = (await start.count())
            ? await start.getAttribute("data-start")
            : undefined;
          if (key) {
            const before = await one(".st-summary").innerText();
            await start.click();
            await settled();
            const at = await p.evaluate(() =>
              document.activeElement
                ?.closest("[data-param]")
                ?.getAttribute("data-param"),
            );
            const after = await one(".st-summary").innerText();
            if (at !== key || after !== before)
              cueErrors.push({ item, key, at, changed: before !== after });
          }
          const stats = await atRest();
          assert.equal(stats.id, item);
          assert.equal(await p.locator(".st-error:visible").count(), 0, item);
          logs.push({ item, key, chart: stats.bottom });
        }
      }
      writeFileSync(
        resolve(out, "actions.json"),
        JSON.stringify({ logs, cueErrors }, null, 2),
      );
      assert.deepEqual(cueErrors, []);
      assert.equal(logs.length, 88);
      console.log(
        "PASS",
        logs.length,
        "lessons,",
        logs.filter((t) => t.key).length,
        "linked controls, no preset mutated",
      );
    });
  assert.deepEqual(issues, []);
} catch (e) {
  await screenshot("failed");
  throw e;
} finally {
  writeFileSync(
    resolve(out, "ui-issues.json"),
    JSON.stringify({ issues, failures }, null, 2),
  );
  await browser.close();
}
