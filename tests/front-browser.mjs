/** Run with an existing development URL, or without arguments after standalone build.
 * All custom state lives in an isolated browser profile. */
import { chromium } from "playwright-core";
import { resolve } from "node:path";
import { mkdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const output = resolve(process.env.COSMOS_QA_DIR ?? "test-results/front");
const site = (
  process.argv[2] ?? pathToFileURL(resolve("dist/COSMOS.html")).href
).split("#")[0];
await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  executablePath:
    process.env.COSMOS_BROWSER ??
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
});
const page = await browser.newPage({ viewport: { width: 1400, height: 860 } });
page.setDefaultTimeout(8500);
page.setDefaultNavigationTimeout(30000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error" && !/favicon/.test(m.text())) errors.push(m.text());
});
await page.addInitScript(() => localStorage.setItem("cosmos.fast", "1"));
const el = (s) => page.locator(s);
const current = (id) => el('[data-lesson="' + id + '"]').waitFor();
const label = (s) => page.getByRole("button", { name: s, exact: true }).first();
const button = (s) => label(s).click();
const graph = (g) => el('[data-graph="' + g + '"]').click();
const lesson = (id) => el('[data-lesson-id="' + id + '"]').click();
const control = (key) => el('[data-param="' + key + '"]');
const toggle = (key) => control(key).getByRole("switch").click();
const summary = async () => await el(".st-summary").innerText();
const text = async () => await el(".studio").innerText();
const shot = async (name) => {
  await page.mouse.move(1, 1);
  await page.waitForTimeout(80);
  await page.screenshot({ path: resolve(output, "front-" + name + ".png") });
};
async function set(key, value) {
  const c = control(key);
  if (!(await c.count()) && (await el(".st-more").count()))
    await el(".st-more").click();
  await c.locator(".st-value").click();
  const input = c.locator("input[type=text]");
  await input.fill(String(value));
  await input.press("Enter");
  await input.waitFor({ state: "detached" });
}
async function visit(workspace, id) {
  await page.goto(site + "#" + workspace);
  await lesson(id);
  await current(id);
}
async function ready() {
  await el(".st-schematic").waitFor();
  await el(".st-plot-box svg").waitFor();
  const check = await page.evaluate(() => {
    const root = document.querySelector(".studio");
    const svg = root.querySelector(".st-schematic");
    const chart = root.querySelector(".st-plot-box");
    const malformed = [...root.querySelectorAll(".st-main *")].filter((e) =>
      e
        .getAttributeNames()
        .some((k) => /NaN|Infinity|undefined/.test(e.getAttribute(k))),
    );
    return {
      id: root.dataset.lesson,
      overflow: document.documentElement.scrollWidth - innerWidth,
      w: svg.getBoundingClientRect().width,
      h: svg.getBoundingClientRect().height,
      plot: chart.getBoundingClientRect().height,
      malformed: malformed.map((e) => e.outerHTML.slice(0, 120)),
    };
  });
  assert.ok(
    check.overflow < 2 && check.w > 220 && check.h > 90 && check.plot > 50,
    JSON.stringify(check),
  );
  assert.deepEqual(check.malformed, []);
  assert.doesNotMatch(await text(), /NaN|Infinity|undefined|本组参数无法求解/);
}
async function transfer(target, name, confirm = true) {
  await el('[data-send="' + target + '"]')
    .first()
    .click();
  await el(".st-transfer").waitFor();
  const warning = el(".st-transfer [role=alert]");
  assert.equal(await warning.count(), 0, await el(".st-transfer").innerText());
  if (name) await el(".st-transfer input").fill(name);
  if (!confirm) {
    await button("取消");
    return;
  }
  await el(".st-transfer button[type=submit]").click();
  await current(target);
  await ready();
  if (name) assert.ok((await text()).includes(name));
}
async function dragGraph(name) {
  await graph(name);
  const g = el(".st-plot-box svg");
  const b = await g.boundingBox();
  await page.mouse.move(b.x + b.width * 0.31, b.y + b.height * 0.48);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * 0.61, b.y + b.height * 0.54, {
    steps: 7,
  });
  await page.mouse.up();
  await ready();
}
const courses = [
  ["digital-device", ["switch-device", "switch-pass", "switch-scale"]],
  ["inverter-lab", ["inverter", "dc-noise"]],
  [
    "switching-lab",
    ["switching", "sw-size", "sw-power", "sw-wire", "sw-buffer", "sw-ring"],
  ],
];
async function checkAll() {
  for (const [ws, ids] of courses) {
    await visit(ws, ids[0]);
    for (const id of ids) {
      await lesson(id);
      await current(id);
      await button("复位");
      await ready();
      await shot(id);
      const modes = el(".st-figure .st-modes button");
      const charts = el("[data-graph]");
      for (let j = 0; j < (await modes.count()); j++) {
        await modes.nth(j).click();
        await ready();
      }
      for (let j = 0; j < (await charts.count()); j++) {
        await charts.nth(j).click();
        await el(".st-plot-box svg").press("ArrowRight");
        await ready();
      }
      await button("复位");
      const slider = el(".st-right input[type=range]:not([disabled])").first();
      await slider.press("ArrowRight");
      await slider.press("ArrowLeft");
      await ready();
      await button("复位");
      await button("推导与解释");
      assert.ok((await el(".st-steps li").count()) >= 2);
      await button("收起");
      console.log("PASS", id);
    }
    for (const width of [840, 390]) {
      await page.setViewportSize({ width, height: 820 });
      for (const id of ids) {
        await lesson(id);
        await ready();
      }
      await shot(ws + "-" + width);
    }
    await page.setViewportSize({ width: 1400, height: 860 });
  }
}
async function runDevice() {
  await visit("digital-device", "switch-device");
  assert.match(await summary(), /15 µA/);
  await button("零压差");
  assert.match(await summary(), /6.25 kΩ/);
  assert.equal(await el(".st-figure .st-current").count(), 0);
  await button("满摆幅");
  await toggle("clm");
  assert.match(await summary(), /66.56 µA/);
  await toggle("clm");
  await toggle("velocity");
  assert.match(await summary(), /39 µA/);
  await toggle("velocity");
  await toggle("body");
  assert.match(await text(), /490.2 mV/);
  await button("PMOS");
  await button("寄生电容");
  await ready();
  await toggle("sub");
  await dragGraph("关断漏电");
  await button("复位");
  await el(".st-schematic [data-drag=D]").press("End");
  assert.match(await summary(), /64 µA/);
  await transfer("switch-pass", "测试 · 传输");
  await button("传 0");
  assert.match(await summary(), /[-−]64 µA/);
  await button("传 1");
  await toggle("body");
  await graph("释放 X");
  await button("下一步");
  await transfer("pass", "传输到组合", false);
  await lesson("switch-scale");
  await button("κ = 2");
  assert.match(await summary(), /1.8 fJ/);
  await toggle("lock");
  assert.match(await summary(), /7.2 fJ/);
  await toggle("cost");
  await graph("成本");
  await ready();
  assert.match(await text(), /良率/);
  console.log("PASS device, independent patches and named transfer");
}
async function runDC() {
  await visit("inverter-lab", "inverter");
  await button("10 kΩ · 低态");
  await el(".st-save button").first().click();
  await button("20 kΩ · 低态");
  assert.match(await summary(), /135 µW/);
  await el(".st-save button").last().click();
  await el(".st-compare").click();
  await button("恢复 A");
  assert.match(await summary(), /224.2 µW/);
  await toggle("verify");
  assert.match(await summary(), /未通过/);
  await button("20 kΩ · 低态");
  assert.doesNotMatch(await summary(), /未通过/);
  assert.match(await summary(), /通过/);
  await toggle("verify");
  await button("增强 NMOS");
  await button("输入 0");
  assert.match(await summary(), /1.4 V/);
  await toggle("body");
  await ready();
  await button("伪 NMOS");
  await toggle("body");
  await button("输入 1");
  assert.match(await summary(), /88.2 µW/);
  await graph("VTC");
  await button("互补 CMOS");
  await button("到 VM");
  assert.match(await text(), /\[0.5, 1.3\] V/);
  for (const k of ["A", "B", "C", "D", "E"]) {
    const region = el(".st-inline").getByRole("button", {
      name: k,
      exact: true,
    });
    await region.click();
    assert.equal(await region.getAttribute("aria-pressed"), "true");
  }
  await button("保守");
  assert.match(await summary(), /650 mV/);
  await button("β 比 = 4");
  assert.match(await summary(), /733.3 mV/);
  await button("反解 VM");
  assert.match(await summary(), /900 mV/);
  await dragGraph("电流交点");
  assert.ok(await label("回稳态").count());
  await button("释放探针");
  await button("播放");
  await page.waitForTimeout(140);
  if (await label("暂停").count()) await button("暂停");
  await button("下一步");
  await ready();
  await lesson("dc-noise");
  for (const key of ["低态界内", "低态越界", "高态界内", "高态越界"]) {
    await button(key);
    const obs = await el(".st-schematic").textContent();
    if (key.endsWith("越界")) assert.match(obs, /· X/);
    assert.match(obs, /仍可恢复/);
  }
  await lesson("inverter");
  await button("复位");
  await button("互补 CMOS");
  await graph("VTC");
  await toggle("overlay");
  await shot("four-vtc");
  await transfer("bistable", "双稳态", false);
  await transfer("sram", "静态存储", false);
  await transfer("one-bit", "一位存储", false);
  await transfer("switching", "测试 · MOS 与 C");
  assert.equal(
    await control("mode")
      .getByRole("button", { name: "MOS 积分" })
      .getAttribute("aria-pressed"),
    "true",
  );
  assert.match(await text(), /1.8 V/);
  console.log("PASS DC equilibrium, A/B restore and MOS parameter handoff");
}
async function runSwitch() {
  await visit("switching-lab", "switching");
  await button("复位");
  assert.match(await summary(), /20.79 ps/);
  await button("窄脉冲");
  assert.match(await summary(), /未完成/);
  await button("有限边沿");
  await toggle("parasitic");
  await graph("电流");
  await ready();
  await button("等效 RC");
  await shot("reference");
  assert.match(await text(), /RC 净电流/);
  await button("复位");
  await transfer("clock-tree", "时钟树", false);
  await transfer("timing", "时序预算", false);
  await transfer("sw-ring", "测试 · 振荡");
  assert.match(await summary(), /4.80[0-9] GHz|4.81 GHz/);
  await button("对称初态");
  assert.match(await text(), /不保证启动/);
  await button("施加扰动");
  assert.doesNotMatch(await text(), /不保证启动/);
  await button("6 级闭环");
  assert.match(await text(), /不保证启动/);
  await button("5 级闭环");
  await button("开环");
  assert.match(await text(), /开环没有反馈/);
  await lesson("sw-size");
  await button("只增大 Wp");
  await button("联动 CL");
  assert.match(await summary(), /15.25 ps/);
  await button("等面积平衡");
  await ready();
  await lesson("sw-power");
  assert.match(await summary(), /3.6 µW/);
  await button("两管同导");
  await toggle("leaky");
  await button("能量扫描");
  await ready();
  await shot("pareto-ui");
  await button("用最低能量点");
  await dragGraph("Pareto");
  await button("输入序列");
  await button("输入第 3 位");
  await ready();
  await lesson("sw-buffer");
  assert.match(await summary(), /200 ps/);
  await button("本级加宽");
  assert.match(await summary(), /220 ps/);
  await button("p = 0");
  await button("最短延时");
  assert.match(await summary(), /6 级/);
  await transfer("effort", "逻辑努力", false);
  await lesson("sw-wire");
  assert.match(await summary(), /190 ps/);
  await el('.st-schematic [data-part="R3"]').first().click();
  assert.match(await text(), /R3 驱动 30 fF/);
  await control("segments").locator("select").selectOption({ value: "4" });
  assert.equal(await control("segments").locator("select").inputValue(), "4");
  await shot("wire-16");
  await toggle("geometry");
  await button("金属截面");
  await ready();
  await button("网络");
  await toggle("coupled");
  await button("反向");
  await graph("相邻线");
  await ready();
  await button("中继器");
  await set("m", 12);
  await ready();
  assert.match(await text(), /没有满足延时和功耗预算/);
  assert.equal(await label("载入可行点中功耗最低者").isDisabled(), true);
  await set("maxPower", "300");
  await button("载入可行点中功耗最低者");
  await ready();
  console.log(
    "PASS edge measurement, current, energy search, wire, ring and buffer",
  );
}

try {
  await checkAll();
  await runDevice();
  await runDC();
  await runSwitch();
  assert.deepEqual(errors, []);
  console.log("PASS front chapter browser suite");
} catch (error) {
  console.error(
    "at",
    page.url(),
    await el(".studio")
      .getAttribute("data-lesson", { timeout: 500 })
      .catch(() => "?"),
  );
  await shot("issue");
  throw error;
} finally {
  await browser.close();
}
