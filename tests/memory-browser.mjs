/** Usage: node tests/memory-browser.mjs http://127.0.0.1:1420/
 * Defaults to the offline distribution. Uses an isolated browser context. */
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const base = (
  process.argv[2] ?? pathToFileURL(resolve("dist/COSMOS.html")).href
).split("#")[0];
const out = resolve(process.env.COSMOS_QA_DIR ?? "test-results/memory");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath:
    process.env.COSMOS_BROWSER ??
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.setDefaultTimeout(7000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error" && !m.text().includes("favicon"))
    errors.push(m.text());
});
const get = (s) => page.locator(s);
const read = async (s) => (await get(s).innerText()).replaceAll("\u00a0", " ");
const button = (s) =>
  page.getByRole("button", { name: s, exact: true }).first();
const click = async (s) => button(s).click();
const graph = async (s) => get('[data-graph="' + s + '"]').click();
const choose = async (s) => get('[data-lesson-id="' + s + '"]').click();
const knob = (k) => get('[data-param="' + k + '"]');
const toggle = (k) => knob(k).getByRole("switch").click();
const choice = (k, v) =>
  knob(k).getByRole("button", { name: v, exact: true }).click();
const shot = async (n) => {
  await page.mouse.move(0, 0);
  await page.waitForTimeout(140);
  await page.screenshot({ path: resolve(out, n + ".png") });
};
const fig = async (n) => {
  await page.mouse.move(0, 0);
  await page.waitForTimeout(80);
  await get(".st-svg-wrap").screenshot({ path: resolve(out, n + ".png") });
};
const ready = async (id) => {
  await page.goto(base + "#" + id);
  await page.keyboard.press("Escape");
  await get(".studio").waitFor();
  await get(".st-schematic").waitFor();
};
async function fits() {
  const state = await page.evaluate(() => {
    const b = document.querySelector(".st-schematic")?.getBoundingClientRect();
    const invalid = [...document.querySelectorAll(".st-main *")].filter((el) =>
      el
        .getAttributeNames()
        .some((k) => /NaN|Infinity|undefined/.test(el.getAttribute(k))),
    );
    return {
      width: document.documentElement.scrollWidth,
      w: innerWidth,
      svg: b?.height ?? 0,
      bad: invalid.map((e) => e.outerHTML.slice(0, 100)),
    };
  });
  assert.ok(state.width <= state.w + 1, JSON.stringify(state));
  assert.ok(state.svg > 80, JSON.stringify(state));
  assert.deepEqual(state.bad, []);
  assert.doesNotMatch(
    await read(".studio"),
    /NaN|undefined|Infinity|本组参数无法求解/,
  );
}
async function common(ids) {
  for (const id of ids) {
    await choose(id);
    await fits();
    await shot(id);
    const views = get(".st-figure .st-modes button");
    for (let j = 1; j < (await views.count()); j++) {
      await views.nth(j).click();
      await fits();
      await fig(id + "-v" + j);
    }
    if (await views.count()) await views.first().click();
    const graphs = get("[data-graph]");
    for (let j = 0; j < (await graphs.count()); j++) {
      await graphs.nth(j).click();
      const graph = get(".st-plot-box svg");
      await graph.press("End");
      await fits();
    }
    await graphs.first().click();
    await click("复位");
    const slider = get(".st-right input[type=range]:not([disabled])").first();
    if (await slider.count()) {
      await slider.press("ArrowRight");
      await slider.press("ArrowLeft");
      await fits();
    }
    await click("复位");
    if (await button("播放").count()) {
      await click("播放");
      await page.waitForTimeout(180);
      if (await button("暂停").count()) await click("暂停");
      await get('button[aria-label="下一步"]').click();
      await fits();
    }
    await click("复位");
    await click("推导与解释");
    assert.ok((await get(".st-steps li").count()) >= 2);
    await click("收起");
  }
}
const memory = [
  "dram",
  "mem-sense",
  "sram",
  "mem-array",
  "mem-rom",
  "mem-flash",
];
const io = [
  "io-pad",
  "io-ttl",
  "io-bus",
  "io-bounce",
  "clock-tree",
  "io-latchup",
];
async function transfer(id) {
  await get('[data-send="' + id + '"]')
    .first()
    .click();
  await get(".st-transfer").waitFor();
  assert.equal(
    await get(".st-transfer [role=alert]").count(),
    0,
    await read(".st-transfer"),
  );
  await click("复制并查看");
  await get('[data-lesson="' + id + '"]').waitFor();
  await fits();
}
async function narrow(ids) {
  await page.setViewportSize({ width: 820, height: 800 });
  for (const id of ids) {
    await choose(id);
    await fits();
  }
  await choose(ids[0]);
  await shot(ids[0] + "-narrow");
  await page.setViewportSize({ width: 1440, height: 900 });
}
try {
  await ready("memory-lab");
  await common(memory);
  await choose("dram");
  await click("只读不恢复");
  assert.match(await read(".st-summary"), /二读 ΔBL\s*6 mV/);
  await click("二读");
  await click("刷新");
  assert.match(await read(".st-warning"), /未达到刷新预算/);
  await click("复位");
  await click("等 2 ms");
  await graph("分享");
  await shot("dram-long");
  await click("复位");
  await click("不升压");
  await fits();
  await click("复位");
  await toggle("three");
  await click("读取");
  await fig("3t");
  await toggle("three");
  await choice("tech", "SRAM");
  await click("写 1");
  await click("读取");
  await fig("quick-sram");
  await choice("tech", "Flash");
  await click("写 0");
  await click("等待");
  await click("读取");
  await fig("quick-flash");
  await choice("tech", "DRAM");
  await click("复位");
  await transfer("mem-sense");
  assert.match(await read(".st-summary"), /1.111 ns/);
  await click("抵消失调");
  assert.match(await read(".st-summary"), /未决/);
  await click("复位");
  await transfer("bistable");
  await ready("memory-lab");
  await choose("sram");
  await graph("写争用");
  assert.equal(
    await get(".st-figure .st-modes button[aria-pressed=true]").innerText(),
    "写争用",
  );
  await click("写 0");
  assert.match(await read(".st-summary"), /锁存 0/);
  await toggle("sweep");
  await shot("area");
  await toggle("sweep");
  await click("读回");
  assert.match(await read(".st-summary"), /锁存 0/);
  await toggle("power");
  assert.match(await read(".st-summary"), /状态\s*X/);
  await toggle("power");
  await click("写 1");
  await fits();
  await click("读回");
  assert.match(await read(".st-summary"), /锁存 1/);
  await choose("mem-array");
  await get('[aria-label="单元 2,1"]').click();
  await click("写 0");
  assert.match(await read(".st-summary"), /10 01/);
  await choice("size", "8×8");
  await fits();
  await choose("mem-rom");
  await choice("nand", "NAND");
  await click("行 2");
  assert.match(await read(".st-summary"), /1101/);
  await fig("nand-rom");
  await choose("mem-flash");
  await choice("nand", "NAND");
  await click("擦一块");
  await click("编一页");
  await click("页与块");
  await graph("擦写事件");
  await fig("page");
  await click("单元截面");
  await click("断电");
  await click("上电");
  await click("读取");
  await fig("nand-flash");
  await narrow(memory);
  await ready("io-lab");
  await common(io);
  await choose("io-pad");
  await click("+2 kV");
  assert.match(await read(".st-summary"), /1.332 A/);
  await click("浮动电源");
  await fig("floating");
  await click("−2 kV");
  await fits();
  await choose("io-bus");
  await click("高阻 Z");
  await fits();
  await click("交接");
  await shot("handoff");
  await choose("io-latchup");
  await click("输入过冲");
  await click("下一阶段");
  await toggle("guard");
  await toggle("tap");
  await fig("rings");
  await choose("clock-tree");
  await click("插入补偿");
  await fig("trim");
  await click("撤下补偿");
  await click("交换 A/B");
  assert.match(await read(".st-summary"), /-13.86 ps/);
  await transfer("timing");
  assert.match(await read("[data-param=skew]"), /-13.863 ps/);
  await ready("io-lab");
  await narrow(io);
  await ready("digital-project");
  await choose("one-bit");
  for (const s of ["写 1", "断开", "等待", "读", "再读"]) await click(s);
  await click("只读不恢复");
  assert.match(await read(".st-summary"), /二读 ΔBL\s*5 mV/);
  await graph("DRAM 读出");
  await shot("one-bit");
  await get(".st-compare").click();
  await get(".st-compare-body").waitFor();
  await click("恢复 A");
  await fits();
  await narrow(["one-bit"]);
  assert.deepEqual(errors, []);
  console.log(
    "13 lessons · controls, views, plots, playback, memory events, snapshots, transfers and narrow layout verified.",
  );
} finally {
  if (errors.length) console.error(errors);
  await browser.close();
}
