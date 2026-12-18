/** Usage: node tests/reference-browser.mjs http://127.0.0.1:1420/
 * Defaults to the offline distribution. Uses an isolated browser context. */
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const base = (
  process.argv[2] ?? pathToFileURL(resolve("dist/COSMOS.html")).href
).split("#")[0];
const out = resolve(process.env.COSMOS_QA_DIR ?? "test-results/reference");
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
const names = [
  "bias",
  "self",
  "start",
  "gm",
  "ptat",
  "band",
  "low",
  "error",
  "load",
  "noise",
  "precision",
  "link",
].map((s) => "ref-" + s);
const summary = async (re) => assert.match(await read(".st-summary"), re);
const warn = async (re) => assert.match(await read(".st-warning"), re);
const sent = (id) => get('[data-send="' + id + '"]').first();
const reset = async () => click("复位");
async function reload() {
  await page.goto(base + "#reference-lab");
  await page.reload();
  await page.keyboard.press("Escape");
  await get('[data-lesson="ref-bias"]').waitFor();
}
async function setNumber(key, display) {
  const c = knob(key);
  await c.locator(".st-value").click();
  const input = c.locator("input[type=text]");
  await input.fill(String(display));
  await input.press("Enter");
}
const down = async (id) => {
  await choose("ref-" + id);
  await reset();
};
try {
  await ready("reference-lab");
  await common(names);
  console.log("12 lessons, views, controls, graphs and explanations passed");
  await narrow(names);
  for (const width of [390, 1024]) {
    await page.setViewportSize({ width, height: 800 });
    for (const id of names) {
      await choose(id);
      await fits();
    }
    await shot("reference-" + width);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await down("bias");
  await get('[aria-label="把理想 IREF 换成电阻偏置"]').click();
  await summary(/13.77 µA/);
  await get('[aria-label="换成自偏置"]').click();
  await summary(/10 µA/);
  await choose("ref-self");
  await click("两边除以 √I");
  assert.match(await read(".st-expression"), /I > 0/);
  await click("K = 1");
  await warn(/K 必须大于 1/);
  await click("K = 4");
  await choose("ref-start");
  await click("滞留零解");
  await warn(/初态为零/);
  await click("启动注入");
  await summary(/10 µA/);
  await down("gm");
  await click("迁移率减半");
  await summary(/20 µA/);
  await summary(/100 µS/);
  await click("撤销");
  await summary(/10 µA/);
  await click("重做");
  await summary(/20 µA/);
  await click("开关电容");
  await fig("reference-switch");
  await down("ptat");
  await summary(/53.76 mV/);
  await summary(/5.376 µA/);
  await click("面积 ×2 · 电流 ×4");
  await summary(/5.376 µA/);
  await get('[aria-label="追踪 X 端"]').first().click();
  assert.match(await read(".st-svg-wrap"), /X 取自/);
  await get('[aria-label="追踪 Y 端"]').first().click();
  assert.match(await read(".st-svg-wrap"), /Y 取自/);
  await click("反接反馈");
  await warn(/正反馈/);
  assert.equal(await sent("op-ota").isDisabled(), true);
  await click("恢复反馈");
  await click("n = 1");
  await warn(/n ≤ 1/);
  await down("band");
  await summary(/1.2 V/);
  await get(".st-expression [data-term=bgM]").first().click();
  await page.mouse.move(1, 1);
  assert.ok(await get(".st-svg-wrap [data-part=bgM].is-lit").count());
  await click("加入曲率");
  await summary(/19.27 mV/);
  await click("全温区峰峰最小");
  await summary(/13.61 mV/);
  assert.equal(await get("select[aria-label='对照曲线']").inputValue(), "last");
  await shot("reference-trim");
  await click("300 K 斜率归零");
  await summary(/19.27 mV/);
  await click("保存 A");
  await click("全温区峰峰最小");
  await click("保存 B");
  await get(".st-compare").click();
  await get(".st-compare-body").waitFor();
  await click("恢复 A");
  await summary(/19.27 mV/);
  await graph("温度补偿");
  const pl = get(".st-plot-box svg").first();
  const b = await pl.boundingBox();
  await page.mouse.move(b.x + b.width * 0.46, b.y + b.height * 0.45);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * 0.85, b.y + b.height * 0.45, {
    steps: 6,
  });
  await page.mouse.up();
  assert.doesNotMatch(await read("[data-param=temp]"), /300 K/);
  await down("low");
  await click("电流相加 ×½");
  await summary(/600 mV/);
  await click("VDD = 0.6 V");
  await warn(/饱和压降|输入共模/);
  await click("VDD = 1.1 V");
  await summary(/600 mV/);
  await down("error");
  await click("失调 +1 mV");
  await summary(/-4.685 mV/);
  await click("供电耦合");
  await fits();
  await shot("reference-psrr");
  await click("移除非理想");
  await summary(/600 mV/);
  await down("load");
  const undoPulse = await read(".st-summary");
  await click("并联 220 pF");
  await fits();
  assert.notEqual(undoPulse, await read(".st-summary"));
  await shot("reference-bypass");
  await choose("ref-noise");
  assert.match(await read(".st-summary"), /RMS/);
  const n = await read(".st-summary");
  await click("断开旁路");
  assert.notEqual(n, await read(".st-summary"));
  await down("precision");
  for (const name of ["局部稳压", "独立启动", "浮动输出"]) {
    await click(name);
    await fits();
    await fig("precision-" + name);
  }
  await down("link");
  await click("启动死锁");
  await warn(/互相等待/);
  assert.equal(await sent("op-cmfb").isDisabled(), true);
  await click("独立启动");
  await summary(/1.5 V/);
  await setNumber("cmScale", 4);
  await warn(/超出可用摆幅/);
  assert.equal(await sent("op-cmfb").isDisabled(), true);
  await setNumber("cmScale", 1.4);
  await summary(/1.68 V/);
  await transfer("op-cmfb");
  assert.match(await read("[data-param=cmScale]"), /1\.4/);
  await shot("reference-cmfb-09");
  await reload();
  await choose("ref-link");
  await click("V/I → 镜像");
  await summary(/20 µA/);
  await click("启动死锁");
  assert.equal(await sent("op-ota").isDisabled(), true);
  assert.equal(await sent("current-mirror-lab").isDisabled(), true);
  await click("独立启动");
  await setNumber("viR", 150);
  await summary(/16 µA/);
  await transfer("op-ota");
  assert.match(await read(".studio"), /16 [µμ]A/);
  await shot("reference-ota-09");
  await reload();
  await choose("ref-gm");
  await click("迁移率减半");
  await transfer("st-loop");
  await summary(/13\.83\d* MHz/);
  await summary(/62\.04\d*\s*°/);
  await shot("reference-loop-10");
  await reload();
  await choose("ref-link");
  await click("V/I → 镜像");
  await sent("current-mirror-lab").click();
  await get(".st-transfer").waitFor();
  await click("复制并查看");
  await page
    .getByText(/已复制/)
    .first()
    .waitFor();
  assert.match(await read("body"), /实际 20 [µμ]A/);
  await shot("reference-mirror-05");
  assert.deepEqual(errors, []);
  console.log(
    "Reference Lab: 12 lessons, startup, feedback, trims, bypass, A/B, drag, formula, faults and 05/09/10 transfers passed at 390–1440 px",
  );
} catch (e) {
  await shot("reference-failure");
  console.error((await read("body")).slice(-900));
  throw e;
} finally {
  await browser.close();
}
