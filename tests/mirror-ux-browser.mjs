import { chromium } from "playwright-core";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const out = resolve(process.env.COSMOS_QA_DIR ?? "test-results");
await mkdir(out, { recursive: true });
const url =
  process.argv[2] ??
  pathToFileURL(resolve("dist/COSMOS-Current-Mirror-Lab.html")).href;
const browser = await chromium.launch({
  executablePath:
    process.env.COSMOS_BROWSER ??
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.setDefaultTimeout(5000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
const lab = page.locator(".mirror-lab:visible");
const get = (s) => lab.locator(s);
const label = (s) => lab.getByRole("button", { name: s, exact: true });
const click = (s) => label(s).first().click();
const choose = (id) => get("[data-mirror=" + id + "]").click();
const tab = (t) =>
  get(".dx-tabs").getByRole("button", { name: t, exact: true }).click();
const knob = (k) =>
  get('[data-knob="mirror-' + k + '"] input:not([type=range])');
const number = async (k, v) => {
  await knob(k).fill(String(v));
  await knob(k).press("Enter");
};
const read = async (k, v) =>
  assert.equal(Number(await knob(k).inputValue()), v, k);
const snap = async (name) => {
  await page.mouse.move(0, 0);
  await page.waitForTimeout(120);
  await page.screenshot({ path: resolve(out, "05-ux-" + name + ".png") });
};
const links = async () => {
  const report = await lab.evaluate((root) => {
    const targets = [...root.querySelectorAll("[data-target]")].map(
      (x) => x.dataset.target,
    );
    const fields = [...root.querySelectorAll("[data-knob]")].map((x) =>
      x.dataset.knob.slice(7),
    );
    return {
      dropped: targets.filter((t) => !fields.includes(t)),
      repeated: fields.filter((k, i) => fields.indexOf(k) !== i),
    };
  });
  assert.deepEqual(report, { dropped: [], repeated: [] });
};
async function fits() {
  await page.waitForTimeout(85);
  const over = await lab.evaluate((root) =>
    [
      root,
      ...root.querySelectorAll(
        ".dx-right,.dx-main,.dx-schematic,.mx-head,.mx-split",
      ),
    ]
      .filter((node) => node.scrollWidth > node.clientWidth + 1)
      .map((node) => [node.className, node.scrollWidth, node.clientWidth]),
  );
  assert.deepEqual(over, []);
  assert.doesNotMatch(await lab.innerText(), /undefined|NaN|Infinity/);
}
const keyboardFocus = (k) =>
  knob(k).evaluate((e) => e === document.activeElement);
const drag = async (selector, start, end) => {
  const field = get(selector);
  await field.scrollIntoViewIfNeeded();
  const box = await field.boundingBox();
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width * start, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * end, y, { steps: 12 });
  await page.mouse.up();
};
try {
  await page.goto(url);
  await page.keyboard.press("Escape");
  await lab.waitFor();
  for (const id of [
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
    await choose(id);
    await links();
    await fits();
  }
  await choose("basic");
  await get(".mx-node[data-target=w2]").press("Enter");
  assert.ok(await keyboardFocus("w2"));
  await number("w2", 25);
  await read("ratio", 2);
  await click("撤销");
  await read("ratio", 1);
  await click("重做");
  await read("ratio", 2);
  await get(".mx-strip [data-target=ref]").click();
  assert.ok(await keyboardFocus("ref"));
  await number("ref", 125);
  await drag("[data-knob=mirror-out] input[type=range]", 0.35, 0.85);
  const voltage = Number(await knob("out").inputValue());
  assert.ok(voltage > 1.32);
  await page.keyboard.press("Control+z");
  await read("out", 1);
  await page.keyboard.press("Control+Shift+z");
  await read("out", voltage);
  await drag(".dx-graph svg", 0.25, 0.58);
  assert.ok(Number(await knob("out").inputValue()) < 1.2);
  await click("撤销");
  await read("out", voltage);
  await tab("误差");
  await click("小信号");
  await click("推导");
  await choose("wide");
  await choose("basic");
  await read("ref", 125);
  assert.equal(
    await get(".dx-tabs button[aria-pressed=true]").innerText(),
    "误差",
  );
  assert.equal(
    await get(".dx-view button[aria-pressed=true]").innerText(),
    "小信号",
  );
  assert.ok(await get(".dx-formula.expanded").isVisible());
  await click("精简");
  console.log(
    "PASS diagram and reading focus, slider + chart gesture undo, keyboard redo, per-experiment views",
  );

  await choose("distribution");
  await get('.mx-node[data-target="copies-4"]').click();
  assert.ok(await keyboardFocus("copies-4"));
  await number("copies-4", 3);
  assert.match(await get(".mx-strip").innerText(), /支路 4\s+300 [μµ]A/);
  assert.match(await get(".dx-metrics").innerText(), /1.15 mA/);
  await tab("电流");
  assert.match(await get(".dx-legend").innerText(), /支路 4\s+300/);
  await tab("分配");
  await click("保存 A");
  await click("＋ 2 倍");
  assert.equal(await get(".mx-branch").count(), 6);
  assert.match(await get(".mx-strip").innerText(), /支路 6\s+200 [μµ]A/);
  assert.match(await get(".dx-metrics").innerText(), /1.35 mA/);
  await click("保存 B");
  await snap("six");
  await get(".dx-compare").click();
  assert.match(await get(".df-cmp-table").innerText(), /支路 6/);
  await snap("compare");
  await click("加载 A");
  assert.equal(await get(".mx-branch").count(), 5);
  assert.match(await get(".mx-strip").innerText(), /支路 4/);
  await click("撤销");
  assert.equal(await get(".mx-branch").count(), 6);
  await click("移除支路 1");
  assert.match(await get(".mx-strip").innerText(), /支路 5\s+200 [μµ]A/);
  await click("重置");
  assert.match(await get(".mx-strip").innerText(), /支路 1\s+50 [μµ]A/);
  await click("撤销");
  assert.match(await get(".mx-strip").innerText(), /支路 5\s+200 [μµ]A/);
  await get(".dx-compare").click();
  await click("加载 B");
  assert.equal(await get(".mx-branch").count(), 6);
  await get(".mx-shares button").first().click();
  assert.ok(await keyboardFocus("copies"));
  console.log(
    "PASS six-branch selection, independent currents, A/B round-trip, reset + undo",
  );

  await choose("wide");
  await click("压降 0.6 V");
  await get(".mx-head [data-circuit=cascode]").click();
  await read("out", 0.6);
  assert.match(await get(".dx-status").innerText(), /线性区/);
  await get(".mx-head [data-circuit=wide]").click();
  assert.match(await get(".dx-status").innerText(), /饱和区/);
  await get(".mx-node[data-target=extra]").first().click();
  assert.ok(await keyboardFocus("extra"));
  await number("extra", 50);
  assert.match(
    await get(".mx-head [data-circuit=wide] strong").innerText(),
    /450 mV/,
  );
  await snap("wide");
  await get('[aria-label="偏置方案"]').selectOption("manual");
  await number("vb", 0.9);
  assert.match(
    await get(".mx-head [data-circuit=wide] strong").innerText(),
    /500 mV/,
  );
  await click("Vo = VB");
  await read("out", 0.9);
  await click("重置");
  await read("extra", 0);
  await click("撤销");
  await read("vb", 0.9);
  for (const b of [
    "manual",
    "follower",
    "stack",
    "diode",
    "resistor",
    "scale",
    "auto",
  ]) {
    await get('[aria-label="偏置方案"]').selectOption(b);
    await links();
  }
  await choose("ota");
  await tab("测阻");
  await choose("network");
  await get("[aria-label=偏置对象]").selectOption("tail");
  await click("理想电流源");
  await click("交流");
  await choose("ota");
  assert.equal(
    await get(".dx-view button[aria-pressed=true]").innerText(),
    "测 Rout",
  );
  await choose("network");
  assert.equal(await label("理想电流源").getAttribute("aria-pressed"), "true");
  assert.equal(
    await get(".dx-view button[aria-pressed=true]").innerText(),
    "交流",
  );
  await choose("ota");
  await click("小信号模式");
  await tab("增益");
  await links();
  await get(".mx-node[data-target=gmP]").first().click();
  assert.ok(await keyboardFocus("gmP"));
  await click("重置");
  console.log(
    "PASS measured Cascode limits, bias schemes and ideal source / OTA view memory",
  );
  for (const [width, height] of [
    [1280, 720],
    [960, 680],
    [800, 600],
    [390, 810],
    [360, 740],
  ]) {
    await page.setViewportSize({ width, height });
    for (const id of ["wide", "distribution", "ota"]) {
      await choose(id);
      await fits();
      if (width === 800 || width === 390) await snap(id + "-" + width);
    }
    if (width < 700) {
      await choose("wide");
      await click("调参");
      await label("看图").waitFor();
      if (width === 390) await snap("controls-mobile");
      await click("看图");
      await label("调参").waitFor();
      await get(".mx-node[data-target=extra]").first().click();
      assert.ok(await keyboardFocus("extra"));
      await click("看图");
    }
  }
  console.log(
    "PASS 5 narrow viewports down to 360 px, mobile controls and return to schematic",
  );
  if (url.startsWith("http")) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(new URL("/#device-lab", url).href);
    await page.reload();
    await page.keyboard.press("Escape");
    await page.evaluate(async () => {
      (await import("/tests/mirror-ux-transfer.tsx")).mount();
    });
    await lab.waitFor();
    await number("ref", 132);
    await click("PMOS 上拉");
    await tab("测阻");
    await choose("wide");
    await number("out", 0.75);
    await page.locator("[data-fixture-transfer]").click();
    await get("[data-mirror=basic][aria-pressed=true]").waitFor();
    await read("ref", 2.75);
    await read("ratio", 14.25);
    assert.match(await get(".mx-sub").innerText(), /基准样例/);
    await click("撤销");
    await read("ref", 132);
    assert.equal(await label("PMOS 上拉").getAttribute("aria-pressed"), "true");
    assert.equal(
      await get(".dx-tabs button[aria-pressed=true]").innerText(),
      "测阻",
    );
    await choose("wide");
    await read("out", 0.75);
    await choose("basic");
    await click("重做");
    await read("ref", 2.75);
    console.log(
      "PASS incoming copy, prior PMOS + chart restore, independent wide design and redo",
    );
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
