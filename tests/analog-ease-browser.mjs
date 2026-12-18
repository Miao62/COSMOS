// Exercise the links like a user. Check the focused widget under the pointer,
// including a collapsed inspector, without assuming a particular scroll offset.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";
const out = process.env.COSMOS_QA_DIR || "test-results";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.COSMOS_BROWSER ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
const page = await browser.newPage({
  viewport: { width: 940, height: 620 },
  reducedMotion: "reduce",
});
const errors = [];
page.setDefaultTimeout(6000);
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
const chapters = [
  ["differential", "data-experiment", 12],
  ["current-mirror", "data-mirror", 10],
  ["frequency", "data-scene", 10],
  ["noise", "data-scene", 12],
  ["feedback", "data-scene", 12],
];
const nextFrame = () =>
  page.evaluate(
    () =>
      new Promise((go) =>
        requestAnimationFrame(() => requestAnimationFrame(go)),
      ),
  );
const click = (selector) => page.locator(selector).first().click();
let lab;
let checked = 0;
const local = (selector) => lab.locator(selector);
const press = (where, label) =>
  where.getByRole("button", { name: label, exact: true }).first().click();
const act = (name) => press(local(".experiment-actions"), name);
const plot = () => local(".dx-graph,.sp-scope").first();
const curves = () => plot().locator("[data-curve]");
const traces = () =>
  plot()
    .locator("[data-curve-line]")
    .evaluateAll((es) => es.map((e) => e.dataset.curveLine));
const history = () =>
  lab.evaluate((l) =>
    Array.from(
      l.querySelectorAll(
        'button[title^="撤销"],button[aria-label="撤销"],button[title^="重做"],.experiment-actions [aria-pressed]',
      ),
      (b) => [b.disabled, b.getAttribute("aria-pressed")],
    ),
  );
async function chapter(i) {
  const [name] = chapters[i];
  await click('[data-workspace="' + name + '-lab"]');
  lab = page
    .locator(
      i === 0
        ? ".differential-lab:not(.mirror-lab):visible"
        : i === 1
          ? ".mirror-lab:visible"
          : ".sp-lab[data-chapter=" + name + "]:visible",
    )
    .first();
  await lab.waitFor();
}
async function follow(test, explicit) {
  const link = local(".experiment-start");
  const target = explicit ?? (await link.getAttribute("data-start"));
  const destination = await link.getAttribute("data-destination");
  const before = await history();
  await link.click();
  await nextFrame();
  const result = await lab.evaluate((l) => {
    const node = document.activeElement;
    const parent = node.closest(
      "[data-field],[data-dx-group],[data-diff-patch],[data-mirror-patch],[data-knob],[data-control]",
    );
    const d = parent?.dataset ?? {};
    const rect = node.getBoundingClientRect();
    const tab = l.querySelector(
      ".dx-tabs>div:first-child button[aria-pressed=true],.sp-chart .sp-buttons button[aria-pressed=true]",
    )?.textContent;
    const visible =
      rect.width > 5 &&
      rect.height > 5 &&
      node.contains(
        document.elementFromPoint(
          rect.x + rect.width / 2,
          rect.y + rect.height / 2,
        ),
      );
    return {
      key:
        d.field ||
        d.knob?.replace(/^mirror-/, "") ||
        d.control ||
        d.diffPatch ||
        d.mirrorPatch ||
        d.dxGroup,
      tab,
      visible,
      enabled: node.matches("button:enabled,input:enabled,select:enabled"),
    };
  });
  assert.deepEqual(
    result,
    { key: target, tab: destination, visible: true, enabled: true },
    test + " → " + target,
  );
  assert.deepEqual(
    await history(),
    before,
    test + " must not edit controls or undo history",
  );
  checked++;
}
async function isolate(test, at, expected) {
  const key = curves().nth(at);
  const name = await key.getAttribute("data-curve");
  await key.click();
  await nextFrame();
  assert.equal(await key.getAttribute("aria-pressed"), "true", test);
  assert.deepEqual(await traces(), Array(expected).fill(name), test);
}
async function enlarge() {
  const action = local(".dx-fit,.sp-chart .sp-fit").first();
  const svg = plot().locator("svg");
  const height = async () => Math.round((await svg.boundingBox()).height);
  const before = await height();
  await action.click();
  await nextFrame();
  assert.ok((await height()) > before + 75, "enlarged plot");
  assert.equal(await local(".dx-stage:visible,.sp-stage:visible").count(), 0);
  await page.keyboard.press("Escape");
  await nextFrame();
  assert.ok(Math.abs((await height()) - before) < 2, "restore split");
}
try {
  await page.goto(
    (process.argv[2] ?? pathToFileURL(resolve("dist/COSMOS.html")).href).split(
      "#",
    )[0] + "#differential-lab",
  );
  await page.locator(".experiment-bar:visible").waitFor();
  await page.keyboard.press("Escape");
  await page.locator(".splash").waitFor({ state: "detached" });
  for (const [i, [chapterName, attr, count]] of chapters.entries()) {
    await chapter(i);
    const scenes = local("[" + attr + "]");
    assert.equal(await scenes.count(), count);
    for (const option of await scenes.all()) {
      await option.click();
      const name = chapterName + "/" + (await option.getAttribute(attr));
      await follow(name);
    }
  }
  assert.equal(checked, 56);
  await chapter(0);
  const pair = (id) => local("[data-experiment=" + id + "]").click();
  for (const [id, key] of [
    ["degenerated", "rs"],
    ["common-mode", "rss"],
    ["frequency", "cp"],
    ["mismatch", "mismatch"],
  ]) {
    await pair(id);
    const sw = local("[data-diff-patch=" + key + "]");
    if ((await sw.getAttribute("aria-pressed")) === "true") await sw.click();
    await follow("disabled " + id, key);
    assert.equal(await sw.getAttribute("aria-pressed"), "false");
    await page.keyboard.press("Space");
    await follow("enabled " + id);
  }
  await pair("mismatch");
  await act("+5%");
  assert.equal(await local("[data-heat-point]").count(), 1);
  const fits = () =>
    lab.evaluate((root) =>
      Array.from(
        root.querySelectorAll(".dx-heat,.dx-table"),
        (t) => t.scrollHeight - t.clientHeight,
      ),
    );
  assert.ok(
    (await fits()).every((n) => n < 3),
    "heat map fits the automatic height",
  );
  await act("ΔRD = 0");
  assert.equal(await local("[data-heat-point]").count(), 0);
  await pair("gilbert");
  await press(local(".dx-right"), "手动分配");
  await follow("manual Gilbert", "gilbertRatio");
  await pair("basic");
  await follow("before undo");
  const current = local("[data-field=vdiff] input[type=range]");
  const value = await current.inputValue();
  await page.keyboard.press("ArrowRight");
  assert.notEqual(await current.inputValue(), value);
  const historyAfterEdit = await history();
  await isolate("pair", 1, 1);
  await enlarge();
  assert.equal((await traces()).length, 1);
  await curves().nth(1).click();
  assert.equal((await traces()).length, 2);
  assert.deepEqual(await history(), historyAfterEdit);
  await page.keyboard.press("Control+z");
  assert.equal(await current.inputValue(), value);

  await chapter(1);
  const mirror = (id) => local("[data-mirror=" + id + "]").click();
  await mirror("basic");
  await isolate("ideal mirror", 1, 1);
  const graph = plot().locator("svg");
  assert.ok(Number(await graph.getAttribute("data-y-min")) > 0);
  await enlarge();
  await plot().locator("[data-show-all]").click();
  assert.equal(Number(await graph.getAttribute("data-y-min")), 0);
  await press(local(".dx-right"), "单位阵列");
  await follow("mirror array", "copies");
  await mirror("distribution");
  await nextFrame();
  assert.ok(
    (await fits()).every((n) => n < 3),
    "branch allocation rows fit the automatic height",
  );
  await local(".mx-shares button").nth(1).click();
  await follow("second output");
  await mirror("pvt");
  const mis = local("[data-mirror-patch=mis]");
  if ((await mis.getAttribute("aria-pressed")) === "true") await mis.click();
  await follow("mirror mismatch disabled", "mis");
  assert.equal(await mis.getAttribute("aria-pressed"), "false");

  await chapter(2);
  const scene = (id) => local("[data-scene=" + id + "]").click();
  await scene("pz");
  await local('[aria-label="移除补丁 1"]').click();
  await follow("empty PZ", "gain");
  await scene("cs");
  await follow("Bode", "gd");
  await isolate("CS magnitude + phase", 1, 2);
  await enlarge();
  await act("160 fF");
  assert.equal((await traces()).length, 2);
  assert.equal(await plot().locator("[data-reference]").count(), 0);
  await plot().locator("[data-show-all]").click();
  assert.equal((await traces()).length, 6);
  await scene("diff");
  await follow("CMRR");
  await isolate("tail impedance", 1, 1);
  await plot().locator("[data-show-all]").click();

  await chapter(3);
  await scene("mos");
  await press(local("[data-control=flickerOn]"), "仅热噪声");
  await follow("thermal only", "gm");
  await press(local("[data-control=bias]"), "ID / Vov");
  await follow("thermal bias mode", "id");
  await scene("pairNoise");
  await follow("tail noise", "mis");
  await act("匹配");
  await isolate("matched tail", -1, 0);
  assert.match(await plot().innerText(), /尾源噪声抵消/);
  assert.match(await local("[data-noise-readout]").innerText(), /ASD\s+0 /);
  await act("1%");
  assert.equal((await traces()).length, 1);
  assert.doesNotMatch(
    await local("[data-noise-readout]").innerText(),
    /ASD\s+0 /,
  );
  await plot().locator("[data-show-all]").click();
  await press(local(".sp-chart .sp-buttons"), "ASD");
  assert.equal(await plot().locator("[data-show-all]").count(), 0);

  await chapter(4);
  await scene("linearity");
  await isolate("local gain", 2, 1);
  await follow("feedback view restored");
  assert.equal((await traces()).length, 3);
  await scene("loop");
  await act("断开");
  await follow("open feedback", "b");
  await act("β = 10%");
  await follow("negative feedback", "a");
  assert.deepEqual(errors, []);
  console.log(
    "PASS",
    checked,
    "hint destinations, keyboard, patch routing, isolation, auto scale, linked ASD and restored split",
  );
} catch (e) {
  await page.screenshot({ path: resolve(out, "analog-ease-failure.png") });
  throw e;
} finally {
  await browser.close();
}
