import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const out = resolve(process.env.COSMOS_QA_DIR ?? "test-results");
await mkdir(out, { recursive: true });
const base =
  process.env.COSMOS_URL ?? pathToFileURL(resolve("dist/COSMOS.html")).href;
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.COSMOS_BROWSER ??
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
const errors = [];
const issues = [];
const args = process.argv.slice(2);
const page = await browser.newPage({ viewport: { width: 1450, height: 930 } });
page.setDefaultTimeout(5000);
page.on("pageerror", (error) => errors.push(error.message));
page.on("console", (msg) => {
  if (msg.type() === "error") errors.push(msg.text());
});
const loc = (s) => page.locator(s),
  button = (name) => page.getByRole("button", { name, exact: true }).first();
async function image(name, all = true) {
  await page.mouse.move(2, 2);
  await page.waitForTimeout(100);
  const path = resolve(out, name + ".png");
  if (all) await page.screenshot({ path });
  else await loc(".st-figure").screenshot({ path });
}
async function check(id) {
  const main = loc('main[data-lesson="' + id + '"]');
  await main.waitFor();
  const text = await main.textContent();
  assert.doesNotMatch(text, /NaN|undefined|Infinity|无法求解/, id);
  assert.ok(await main.locator("svg.st-schematic").count(), id);
  const bounds = await main.evaluate((el) => {
    const svg = el.querySelector(".st-schematic");
    const box = svg.getBoundingClientRect();
    const rects = [...svg.querySelectorAll("text")]
      .map((e) => ({ text: e.textContent, r: e.getBoundingClientRect() }))
      .filter((a) => a.text);
    const overlap = [];
    for (const [i, { text, r }] of rects.entries()) {
      if (
        r.left < box.left - 1 ||
        r.right > box.right + 1 ||
        r.top < box.top - 1 ||
        r.bottom > box.bottom + 1
      )
        overlap.push("out: " + text);
      for (const b of rects.slice(i + 1)) {
        const x = Math.min(r.right, b.r.right) - Math.max(r.left, b.r.left),
          y = Math.min(r.bottom, b.r.bottom) - Math.max(r.top, b.r.top);
        if (x > 3 && y > 2) overlap.push(text + " × " + b.text);
      }
    }
    for (const graph of el.querySelectorAll(
      ".stability-bode svg, .stability-locus svg",
    )) {
      const area = graph.getBoundingClientRect();
      const texts = [...graph.querySelectorAll("text")].filter(
        (n) => n.textContent,
      );
      for (const [i, n] of texts.entries()) {
        const r = n.getBoundingClientRect();
        if (
          r.left < area.left - 1 ||
          r.right > area.right + 1 ||
          r.top < area.top - 2 ||
          r.bottom > area.bottom + 2
        )
          overlap.push("chart edge: " + n.textContent);
        for (const other of texts.slice(i + 1)) {
          const b = other.getBoundingClientRect();
          if (
            Math.min(r.right, b.right) - Math.max(r.left, b.left) > 3 &&
            Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) > 3
          )
            overlap.push("chart: " + n.textContent + " × " + other.textContent);
        }
      }
    }
    const overflow = [
      ...el.querySelectorAll(
        ".st-main,.st-left,.st-summary,.st-scroll,.st-chart,.st-figure,.st-ctrl,.st-quick,.st-probe,.st-legend",
      ),
    ]
      .filter((node) => node.scrollWidth - node.clientWidth > 2)
      .map((node) => node.className);
    return { overlap, overflow };
  });
  if (bounds.overlap.length || bounds.overflow.length)
    issues.push({ id, ...bounds });
}
async function open(id) {
  await loc('[data-lesson-id="' + id + '"]').click();
  await check(id);
}
async function knob(k) {
  return loc('[data-param="' + k + '"] .st-value').innerText();
}

const graph = (title) => loc('[data-graph="' + title + '"]').click();
const quick = (label) =>
  loc(".st-quick").getByRole("button", { name: label, exact: true }).click();
const reset = () => button("复位").click();
const view = (label) =>
  loc(".st-figure .st-modes")
    .getByRole("button", { name: label, exact: true })
    .click();
const mode = async (k, i) => {
  const param = loc('[data-param="' + k + '"]');
  if (await param.locator("select").count())
    await param.locator("select").selectOption(String(i));
  else await param.locator("button").nth(i).click();
};
const current = async () => loc(".st-summary").innerText();
async function layout(ids) {
  for (const id of ids) {
    if (args.includes("--one") && id !== "st-loop") continue;
    await open(id);
    await reset();
    await check(id);
    await image(id);
    for (const mode of await loc(".st-figure .st-modes button").all()) {
      await mode.click();
      await check(id);
      await image(id + "-" + (await mode.innerText()), false);
    }
    for (const plot of await loc("[data-graph]").all()) {
      await plot.click();
      await check(id);
      if (id === "st-loop" || id === "st-factors")
        await image(id + "-" + (await plot.innerText()));
    }
    if (id === "st-buffer") {
      for (const label of ["直接跨接", "源跟随", "共栅", "套筒内节点"]) {
        await quick(label);
        await check(id);
        await image(id + "-" + label, false);
      }
    }
    if (id === "st-single") {
      await quick("套筒");
      await view("半电路");
      await check(id);
      await image("st-single-cascode", false);
    }
    await reset();
    for (const [width, height] of [
      [1100, 735],
      [820, 865],
      [395, 840],
    ]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(50);
      await check(id);
      if (id === "st-loop" || width === 820) await image(id + "-" + width);
    }
    await page.setViewportSize({ width: 1450, height: 930 });
  }
}
async function input(key, value) {
  const el = loc('[data-param="' + key + '"]');
  await el.locator(".st-value").click();
  const field = el.locator("input[type=text]");
  await field.fill(value);
  await field.press("Enter");
  assert.equal(await field.count(), 0, "Input rejected " + key);
}
async function drag(el, fx, fy, tx, ty) {
  const rect = await el.boundingBox();
  assert.ok(rect);
  await page.mouse.move(rect.x + rect.width * fx, rect.y + rect.height * fy);
  await page.mouse.down();
  await page.mouse.move(rect.x + rect.width * tx, rect.y + rect.height * ty, {
    steps: 6,
  });
  await page.mouse.up();
}
async function exercise() {
  await open("st-loop");
  await reset();
  assert.match(await current(), /61\.82/);
  const cursor = loc('[data-cursor="frequency"]');
  const f0 = await cursor.innerText();
  await quick("定位 PX");
  assert.notEqual(await cursor.innerText(), f0);
  assert.match(await loc(".st-schematic").textContent(), /衰减/);
  const pxRead = await loc(".st-schematic").textContent();
  await graph("根轨迹");
  assert.equal(await loc(".st-schematic").textContent(), pxRead);
  await graph("阶跃");
  assert.equal(await loc(".st-schematic").textContent(), pxRead);
  await quick("定位 GX");
  assert.equal(await cursor.innerText(), f0);
  await loc('[data-response="open"]').click();
  await loc('[data-response="cl"]').click();
  assert.equal(await loc("[data-bode-line]").count(), 6);
  const bode = loc(".stability-bode svg");
  await drag(bode, 0.2, 0.25, 0.42, 0.3);
  assert.notEqual(await cursor.innerText(), f0);
  const previous = await cursor.innerText();
  await bode.press("ArrowRight");
  assert.notEqual(await cursor.innerText(), previous);
  await loc('button[title="展开曲线"]').click();
  await image("bode-full");
  await loc('button[title="恢复布局"]').click();
  await loc('button[title="展开原理图"]').click();
  await loc('button[title="放大"]').click();
  await loc('button[title="复位视图"]').click();
  await loc('button[title="恢复布局"]').click();
  await loc('[data-term="beta"]').first().click();
  assert.ok((await loc('[data-part="beta"].is-lit').count()) > 0);
  await loc('[data-part="cl"]').first().dispatchEvent("click");
  assert.ok(
    await loc('[data-param="cl"] input[type=range]').evaluate(
      (el) => el === document.activeElement,
    ),
  );
  await button("推导与解释").click();
  assert.match(await loc(".st-steps").innerText(), /交越与根/);
  await button("收起").click();
  await quick("断开反馈");
  assert.match(await current(), /范围内未找到/);
  await check("st-loop");
  await quick("单位反馈");
  await reset();
  await button("保存 A").click();
  await input("cl", "10p");
  assert.notEqual(await current(), "");
  assert.match(await knob("cl"), /10 pF/);
  await button("保存 B").click();
  await loc('select[aria-label="对照曲线"]').selectOption("a");
  assert.ok(
    (await loc(".stability-bode path[stroke-dasharray='5 4']").count()) > 0,
  );
  await image("bode-compare");
  await loc(".st-compare").click();
  await button("恢复 A").click();
  assert.match(await knob("cl"), /5 pF/);
  await button("撤销").click();
  assert.match(await knob("cl"), /10 pF/);
  await button("重做").click();
  assert.match(await knob("cl"), /5 pF/);
  await input("cl", "8p");
  await quick("独立极零点");
  await check("st-factors");
  await reset();
  await graph("根轨迹");
  for (const [k, state] of [
    [4, "稳定"],
    [8, "临界振荡"],
    [16, "发散"],
  ]) {
    await quick("K = " + k);
    await check("st-factors");
    assert.match(await current(), new RegExp(state));
    assert.equal(await loc("[data-closed-root]").count(), 3);
    await image("locus-k" + k);
    await graph("阶跃");
    if (k !== 4) assert.match(await loc(".st-caption").innerText(), /未建立/);
    await image("step-k" + k);
    await graph("根轨迹");
  }
  await loc(".stability-locus svg").press("ArrowLeft");
  assert.notEqual(await knob("stGain"), "16 V/V");
  await loc("[data-locus-fit]").click();
  await loc("[data-locus-fit]").click();
  const beforeDrag = await knob("stGain");
  const axis = loc(".stability-locus svg");
  const anchor = await axis.locator("[data-closed-root]").last().boundingBox();
  assert.ok(anchor);
  await page.mouse.move(
    anchor.x + anchor.width / 2,
    anchor.y + anchor.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    anchor.x + anchor.width / 2 + 18,
    anchor.y + anchor.height / 2 + 3,
    { steps: 5 },
  );
  await page.mouse.up();
  assert.notEqual(await knob("stGain"), beforeDrag);
  await button("等比例").click();
  await button("适应宽度").click();
  await graph("Bode");
  await mode("stZero", 1);
  await image("zero-left");
  await mode("stZero", 2);
  await image("zero-right");
  await check("st-factors");
  await quick("K = 8");
  await loc('[data-response="cl"]').click();
  await loc('[data-landmark="GX"]').click();
  assert.match(await loc(".stability-legend").innerText(), /虚轴极点/);
  await check("st-factors");
  await image("axis-pole");
  await loc(".st-more").click();
  await loc('[data-param="stManual"] [role=switch]').click();
  await input("stHi", "100k");
  assert.match(await current(), /范围内未找到/);
  await graph("根轨迹");
  assert.match(await loc(".st-schematic").textContent(), /Bode 边界/);
  await button("恢复自动扫频").click();
  await graph("Bode");
  await reset();
  await mode("stZero", 2);
  await mode("stOrder", 0);
  assert.match(await loc(".st-warning").innerText(), /奇异/);
  await check("st-factors");
  await reset();
  await quick("回到 OTA");
  await check("st-loop");
  assert.match(await knob("cl"), /8 pF/);
  await open("st-miller");
  assert.match(await knob("cl"), /8 pF/);
  await reset();
  for (const [label, pm] of [
    ["无补偿", /支路断开/],
    ["只接 Cc", /57\.08/],
    ["Rz = 1\/gm₂", /61\.82/],
    ["Rz = 2\/gm₂", /66\.44/],
  ]) {
    await quick(label);
    await check("st-miller");
    assert.match(await current(), pm);
  }
  await button("试抵消 p₂").click();
  assert.match(await knob("rz"), /6 kΩ/);
  await input("cl", "12p");
  assert.match(await knob("rz"), /6 kΩ/);
  await loc("[data-term=rz]").click();
  assert.ok((await loc("[data-part=rz].is-lit").count()) > 0);
  await graph("阶跃");
  await button("限流 0.5 V").click();
  await check("st-miller");
  assert.match(await loc(".st-caption").innerText(), /PM/);
  await image("large-signal");
  await button("小信号 1 mV").click();
  await reset();
  await open("st-single");
  await quick("五管");
  await view("器件");
  const before = await knob("cl");
  await quick("CL ×3");
  assert.notEqual(await knob("cl"), before);
  await quick("套筒");
  await view("半电路");
  await check("st-single");
  await open("st-load");
  await reset();
  const oldCL = await knob("cl");
  await drag(loc(".st-chart .st-plot-box svg"), 0.4, 0.5, 0.74, 0.5);
  assert.notEqual(await knob("cl"), oldCL);
  await quick("5 pF");
  await mode("stCompare", 1);
  await check("st-load");
  await open("st-opt");
  await reset();
  await loc(".stability-run").click();
  const report = await loc("[data-feasible]").innerText();
  assert.match(report, /\d+ \/ \d+ 可行/);
  console.log(
    "Numerical search",
    report,
    await loc("[data-choose-design='0']").innerText(),
  );
  await loc("[data-rejected] summary").click();
  await image("search-results");
  await loc("[data-choose-design='0']").click();
  await check("st-opt");
  assert.match(await loc("[data-choose-design='0']").innerText(), /已用/);
  await open("st-loop");
  assert.notEqual(await knob("cc"), "1 pF");
  await reset();
  await loc(".st-more").click();
  await mode("mode", 0);
  await check("st-loop");
  await input("vdd", "0.7");
  assert.match(await loc(".st-warning").innerText(), /饱和|摆幅/);
  await check("st-loop");
  await image("invalid");
  await reset();
  await check("st-loop");
  await page.setViewportSize({ width: 395, height: 840 });
  for (const id of ["st-loop", "st-factors", "st-opt"]) {
    await open(id);
    await reset();
    for (const chart of ["Bode", "根轨迹", "阶跃"]) {
      await graph(chart);
      await page.waitForTimeout(90);
      await check(id);
      if (id === "st-factors") await image("phone-" + chart);
    }
  }
  await page.setViewportSize({ width: 1450, height: 930 });
  await open("st-loop");
  await reset();
  console.log("Interaction checks passed");
  if (!args.includes("--solo")) {
    const send = async (target) => {
      await loc('[data-send="' + target + '"]')
        .first()
        .click();
      const accept = button("复制并查看");
      if (await accept.count()) await accept.click();
      await loc('[data-lesson="' + target + '"]').waitFor();
    };
    await input("cl", "7p");
    await send("op-ota");
    assert.match(await knob("cl"), /7 pF/);
    await input("cl", "9p");
    await send("st-miller");
    assert.match(await knob("cl"), /9 pF/);
    await quick("Rz = 2/gm₂");
    await open("st-opt");
    await send("ref-bias");
    await quick("自偏置");
    await send("st-loop");
    assert.match(await knob("rz"), /2 kΩ/);
    assert.match(await knob("cl"), /9 pF/);
    assert.match(await loc(".stability-board").first().innerText(), /恒跨导/);
    await check("st-loop");
    await image("shared");
    await loc(".st-joint").click();
    await loc('[data-lesson="ota-chain"]').waitFor();
    await quick("器件标称");
    await send("st-loop");
    assert.match(await current(), /61\.82/);
    await check("st-loop");
    console.log("Connected chapter checks passed");
  }
}
try {
  await page.goto(base + "#stability-lab");
  await page.keyboard.press("Escape");
  await loc('[data-lesson="st-loop"]').waitFor({ timeout: 15000 });
  const ids = await loc("[data-lesson-id]").evaluateAll((xs) =>
    xs.map((x) => x.dataset.lessonId),
  );
  assert.deepEqual(ids, [
    "st-loop",
    "st-factors",
    "st-single",
    "st-miller",
    "st-buffer",
    "st-load",
    "st-opt",
  ]);
  console.log("Lessons", ids.join(" · "));
  if (!args.includes("--exercise-only")) await layout(ids);
  if (!args.includes("--layout-only")) await exercise();
  console.log("Layout issues", JSON.stringify(issues));
  assert.deepEqual(issues, []);
  assert.deepEqual(errors, []);
} catch (err) {
  await image("failed");
  console.log("Browser errors", errors, "Layout issues", issues);
  throw err;
} finally {
  await browser.close();
}
