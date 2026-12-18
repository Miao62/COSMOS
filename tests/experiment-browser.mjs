import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const out = process.env.COSMOS_QA_DIR || "test-results";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath:
    process.env.COSMOS_BROWSER ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
});
const page = await browser.newPage({
  viewport: { width: 1380, height: 860 },
  reducedMotion: "reduce",
});
page.setDefaultTimeout(4000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
const get = (s) => page.locator(s);
const shot = (name) => page.screenshot({ path: resolve(out, name + ".png") });
const go = (name) =>
  page.getByRole("button", { name: name + " Lab", exact: true }).click();
const lab = get(".sp-lab:visible");
const bar = get(".experiment-bar:visible");
const chip = (name) => bar.getByRole("button", { name, exact: true });
const act = (name) => chip(name).click();
const click = (name) => lab.getByRole("button", { name, exact: true }).click();
const scene = (id) => lab.locator("[data-scene=" + id + "]").click();
const knob = (k) =>
  get('[data-knob="' + k + '"]:visible input:not([type=range])').first();
const change = async (k, value) => {
  await knob(k).fill(String(value));
  await knob(k).press("Enter");
};
const read = (k) =>
  lab
    .locator("[data-control=" + k + "] button")
    .first()
    .innerText();
const put = async (k, value) => {
  const el = lab.locator("[data-control=" + k + "]");
  await el.locator("button").first().click();
  const input = el.locator("input[type=text]");
  await input.fill(value);
  await input.press("Enter");
};
const ready = async () => {
  await page.goto(
    (process.argv[2] ?? pathToFileURL(resolve("dist/COSMOS.html")).href).split(
      "#",
    )[0] + "#differential-lab",
  );
  await bar.waitFor();
};
try {
  await ready();
  await change("iss", 170);
  await act("+120 mV");
  assert.equal(+(await knob("vdiff").inputValue()), 120);
  assert.equal(+(await knob("iss").inputValue()), 170);
  assert.match(await bar.innerText(), /170/);
  await change("vdiff", 83);
  assert.equal(await chip("+120 mV").getAttribute("aria-pressed"), "false");
  await get("[data-diff-patch=rs]").click();
  await act("−120 mV");
  assert.ok(await knob("rs").isVisible());
  await get("[data-experiment=vp]").click();
  await act("1.15 V");
  assert.equal(+(await knob("vcm").inputValue()), 1.15);
  await get("[data-experiment=basic]").click();
  assert.equal(+(await knob("vdiff").inputValue()), -120);
  await shot("unified-04");
  await go("Current Mirror");
  await change("mirror-ref", 125);
  await act("2 ×");
  assert.equal(+(await knob("mirror-ratio").inputValue()), 2);
  assert.equal(+(await knob("mirror-ref").inputValue()), 125);
  await get("[data-mirror=wide]").click();
  await act("压降 0.6 V");
  await act("普通偏置");
  assert.equal(+(await knob("mirror-out").inputValue()), 0.6);
  const before = await get(".mx-strip:visible").innerText();
  await act("低压偏置");
  assert.notEqual(await get(".mx-strip:visible").innerText(), before);
  assert.equal(+(await knob("mirror-out").inputValue()), 0.6);
  await shot("unified-05");
  console.log(
    "PASS 04–05 quick edits preserve bias, patches, direct knob values and outputs across experiments",
  );
  await go("Frequency");
  assert.equal(await chip("拐点 fc").getAttribute("aria-pressed"), "true");
  const corner = await bar.innerText();
  await put("rd", "25 kΩ");
  assert.notEqual(await bar.innerText(), corner);
  assert.equal(await chip("拐点 fc").getAttribute("aria-pressed"), "true");
  await shot("unified-06");
  await act("10 fc");
  assert.equal(await chip("10 fc").getAttribute("aria-pressed"), "true");
  await scene("pz");
  await put("gain", "12");
  await put("hz", "21 kHz");
  await act("全通");
  assert.equal(await read("gain"), "12");
  assert.equal(await read("hz"), "21 kHz");
  await click("拆解 H(s)");
  assert.equal(await lab.locator(".experiment-factors button").count(), 2);
  await lab.locator(".experiment-factors button").last().click();
  assert.match(
    await lab
      .locator(".experiment-factors button[aria-pressed=true]")
      .innerText(),
    /RHP/,
  );
  await shot("unified-pz");
  await click("撤销");
  assert.equal(await lab.locator(".experiment-factors button").count(), 1);
  await go("Noise");
  await act("4 kΩ");
  assert.equal(await read("rd"), "4 kΩ");
  await scene("mos");
  await put("w", "12 µm");
  await act("W、L 各 ×2");
  assert.equal(await read("w"), "24 µm");
  assert.equal(await read("l"), "1 µm");
  await shot("unified-07");
  await click("撤销");
  assert.equal(await read("w"), "12 µm");
  await go("Feedback");
  await act("β = 25%");
  assert.equal(await read("b"), "0.25");
  await scene("topology");
  await put("a", "75");
  await act("CVF");
  await put("a", "5 mS");
  await act("VCF");
  await act("CCF");
  await act("VVF");
  assert.equal(await read("a"), "75 V/V");
  await act("CVF");
  assert.equal(await read("a"), "5 mS");
  await shot("unified-08");
  await go("Frequency");
  assert.equal(await read("gain"), "12");
  console.log(
    "PASS 06–08 moving corner, individual factors, undo, coupled geometry, topology units and chapter recall",
  );
  await page.reload();
  await bar.waitFor();
  let count = 0;
  for (const [name, attr, total] of [
    ["Differential", "data-experiment", 12],
    ["Current Mirror", "data-mirror", 10],
    ["Frequency", "data-scene", 10],
    ["Noise", "data-scene", 12],
    ["Feedback", "data-scene", 12],
  ]) {
    await go(name);
    const nav = get("[" + attr + "]:visible");
    assert.equal(await nav.count(), total);
    for (const btn of await nav.all()) {
      await btn.click();
      const id = await btn.getAttribute(attr);
      assert.equal(await bar.count(), 1, id);
      const buttons = bar.locator(".experiment-actions button:enabled");
      assert.ok((await buttons.count()) >= 1, id);
      const alternative = bar.locator(
        ".experiment-actions button:enabled:not([aria-pressed=true])",
      );
      if (await alternative.count()) await alternative.first().click();
      else await buttons.first().click();
      const txt = await bar.innerText();
      assert.doesNotMatch(txt, /NaN|Infinity|undefined|null|—/, id + " " + txt);
      assert.equal(
        await page.getByText(/主线实验|全部实验|带入完整实验/).count(),
        0,
        id,
      );
      count++;
    }
    console.log("PASS " + name + " " + total + " experiments");
  }
  assert.equal(count, 56);
  for (const [width, height] of [
    [1380, 860],
    [1024, 700],
    [940, 620],
    [850, 640],
  ]) {
    await page.setViewportSize({ width, height });
    for (const [name, attr, id] of [
      ["Differential", "data-experiment", "basic"],
      ["Current Mirror", "data-mirror", "wide"],
      ["Frequency", "data-scene", "pz"],
      ["Noise", "data-scene", "mos"],
      ["Feedback", "data-scene", "topology"],
    ]) {
      await go(name);
      await get("[" + attr + "=" + id + "]:visible").click();
      const sizes = await bar.evaluate((el) => ({
        body: document.body.scrollWidth - innerWidth,
        bar: el.scrollWidth - el.clientWidth,
        buttons:
          el.lastElementChild.scrollWidth - el.lastElementChild.clientWidth,
        inside: el.getBoundingClientRect().right <= innerWidth + 1,
      }));
      assert.ok(
        sizes.body <= 1 && sizes.bar <= 1 && sizes.buttons <= 1 && sizes.inside,
        JSON.stringify({ name, width, sizes }),
      );
      if (width === 940 && id === "pz") await shot("unified-compact");
    }
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS 56 experiments with integrated actions, 4 window sizes, no runtime errors",
  );
} catch (e) {
  await shot("unified-failure");
  throw e;
} finally {
  await browser.close();
}
