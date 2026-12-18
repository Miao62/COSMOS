// Run against the live development server or pass a standalone file URL.
// A private headless context isolates all experiment edits and screenshots.
import { chromium } from "playwright-core";
import { resolve } from "node:path";
import { mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
const url =
  (process.argv[2] ?? "http://127.0.0.1:1436/").split("#")[0] + "#op-amp-lab";
const qa = resolve(process.argv[3] ?? "test-results/opamp");
const mode = process.argv[4] ?? "full";
await mkdir(qa, { recursive: true });
const browser = await chromium.launch({
  executablePath:
    process.env.COSMOS_BROWSER ??
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error" && !/favicon/.test(m.text())) errors.push(m.text());
});
page.setDefaultTimeout(7500);
page.setDefaultNavigationTimeout(30000);
await page.addInitScript(() => localStorage.setItem("cosmos.fast", "1"));
const el = (s) => page.locator(s);
const btn = (s) => page.getByRole("button", { name: s, exact: true }).first();
const click = (s) => btn(s).click();
const graph = (s) => el('[data-graph="' + s + '"]').click();
const sel = (k) => el('[data-param="' + k + '"]');
const part = (id) => el('.st-schematic [data-part="' + id + '"]').first();
const shot = async (name, small = false) => {
  await page.mouse.move(1, 1);
  await page.waitForTimeout(70);
  if (small)
    await el(".st-schematic").screenshot({ path: resolve(qa, name + ".png") });
  else await page.screenshot({ path: resolve(qa, name + ".png") });
};
const summary = () => el(".st-summary").innerText();
const ids = [
  "op-spec",
  "op-ota",
  "op-telescope",
  "op-compare",
  "op-boost",
  "op-cmfb",
  "op-slew",
  "op-error",
];
async function active(id) {
  await el('[data-lesson="' + id + '"]').waitFor();
}
async function open(id, reset = true) {
  await el('[data-lesson-id="' + id + '"]').click();
  await active(id);
  if (reset) await click("复位");
  await el(".st-schematic").waitFor();
}
async function set(k, v) {
  if (!(await sel(k).count())) await el(".st-more").first().click();
  await sel(k).locator(".st-value").click();
  const box = sel(k).locator("input[type=text]");
  await box.fill(String(v));
  await box.press("Enter");
  await box.waitFor({ state: "detached" });
}
async function check(id) {
  const info = await page.evaluate(() => {
    const svg = document.querySelector(".st-schematic"),
      box = svg.getBoundingClientRect();
    const nodes = [...svg.querySelectorAll("text")].map((t) => ({
      s: t.textContent,
      r: t.getBoundingClientRect(),
    }));
    const overlaps = [];
    nodes.forEach(({ s, r }, k) => {
      if (
        r.x < box.x - 1 ||
        r.right > box.right + 1 ||
        r.y < box.y - 1 ||
        r.bottom > box.bottom + 1
      )
        overlaps.push("edge " + s);
      for (const other of nodes.slice(k + 1)) {
        const z = other.r,
          w = Math.min(z.right, r.right) - Math.max(z.x, r.x),
          h = Math.min(z.bottom, r.bottom) - Math.max(z.y, r.y);
        if (
          w > Math.max(1, 0.08 * Math.min(z.width, r.width)) &&
          h > 0.34 * Math.min(z.height, r.height)
        )
          overlaps.push(s + " × " + other.s);
      }
    });
    const bad = [...document.querySelectorAll(".st-main *")].filter((n) =>
      n
        .getAttributeNames()
        .some((a) => /NaN|undefined|Infinity/.test(n.getAttribute(a))),
    );
    return {
      overlaps,
      bad: bad.map((n) => n.outerHTML.slice(0, 90)),
      overflow: document.documentElement.scrollWidth - innerWidth,
      w: box.width,
      h: box.height,
    };
  });
  assert.ok(
    info.w > 230 && info.h > 95 && info.overflow < 2,
    id + " " + JSON.stringify(info),
  );
  assert.deepEqual(info.bad, [], id);
  assert.doesNotMatch(
    await el(".studio").innerText(),
    /NaN|undefined|Infinity|本组参数无法求解/,
  );
  if (info.overlaps.length) console.log("LAYOUT", id, info.overlaps);
  return info.overlaps.length;
}
async function inventory() {
  let issues = 0;
  for (const id of ids) {
    await open(id);
    await shot(id);
    issues += await check(id);
    console.log(id, (await summary()).replaceAll("\n", " "));
    if (id === "op-ota") {
      for (let t = 0; t < 5; t++) {
        await sel("topo").locator("select").selectOption(String(t));
        for (const name of [
          "晶体管",
          "节点电压",
          "交流等效",
          ...([2, 3].includes(t) ? ["半电路"] : []),
        ]) {
          await click(name);
          issues += await check(id + " " + t + " " + name);
          await shot("ota-" + t + "-" + name, true);
        }
      }
    }
    if (id === "op-cmfb") {
      await click("检测电路");
      for (const s of ["电阻", "源跟随器", "深三极区"]) {
        await click(s);
        issues += await check(id + " " + s);
        await shot("cm-" + s, true);
      }
    }
    if (id === "op-slew") {
      await sel("topo").locator("select").selectOption("4");
      await click("大阶跃");
      issues += await check("slew 2");
      await shot("slew-two");
    }
  }
  return issues;
}
async function screens() {
  for (const width of [1280, 820, 390]) {
    await page.setViewportSize({ width, height: width === 1280 ? 740 : 844 });
    for (const id of ids) {
      await open(id);
      await check(id);
      await shot(id + "-" + width);
    }
    console.log("viewport", width, "OK");
  }
}
async function interactions() {
  for (const id of ids) {
    await open(id);
    for (const b of await el(".st-figure .st-modes button").all()) {
      await b.click();
      await check(id);
    }
    for (const g of await el("[data-graph]").all()) {
      await g.click();
      await el(".st-plot-box svg").press("ArrowRight");
      await check(id);
    }
    await click("复位");
    const slider = el(".st-right input[type=range]:not([disabled])").first();
    await slider.press("ArrowRight");
    await slider.press("ArrowLeft");
    await check(id);
    await click("复位");
    await click("推导与解释");
    assert.ok((await el(".st-steps li").count()) >= 3);
    await click("收起");
    console.log("controls", id, "OK");
  }
}
const transferButton = (to, index = 0) =>
  el('[data-send="' + to + '"]').nth(index);
const choose = async (k, v) => sel(k).locator("select").selectOption(String(v));
const valueOf = async (k) => sel(k).locator(".st-value").innerText();
async function transfer(to, name, external = false, index = 0) {
  await transferButton(to, index).click();
  if (name) {
    const panel = el(".st-transfer");
    await panel.waitFor();
    assert.equal(
      await panel.locator("[role=alert]").count(),
      0,
      await panel.innerText(),
    );
    await panel.locator("input").fill(name);
    await panel.locator("button[type=submit]").click();
    await panel.waitFor({ state: "detached" });
  }
  if (!external) {
    await active(to);
    await check(to);
  }
}
async function dragHandle(k, dy) {
  const h = el('[data-drag="' + k + '"]');
  await h.scrollIntoViewIfNeeded();
  const b = await h.locator("circle").last().boundingBox();
  const x = b.x + b.width / 2,
    y = b.y + b.height / 2;
  const before = Number(await h.getAttribute("aria-valuenow"));
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + dy, { steps: 8 });
  await page.mouse.up();
  const after = Number(await h.getAttribute("aria-valuenow"));
  assert.ok(
    (k === "opP" ? 1 : -1) * dy * (after - before) > 0,
    k + " drag " + before + " → " + after,
  );
  return after;
}
async function walk() {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open("op-spec");
  assert.match(await summary(), /1\.466 GHz/);
  await click("静态边界");
  await click("理想目标");
  assert.match(await summary(), /无有限解/);
  await click("复位");
  await set("targetGain", "5");
  await set("cl", "7 pF");
  assert.match(await summary(), /50 mV/);
  await transfer("st-loop", "09 测试闭环");
  assert.match(await el(".studio").innerText(), /09 测试闭环/);
  await page.goto(url);
  await open("op-spec");
  await transfer("op-ota", "单级等效");
  assert.match(await summary(), /1000 V\/V/);
  assert.match(await summary(), /1\.467 GHz/);
  console.log("spec → 10 / device equivalent OK");
  await open("op-telescope");
  assert.match(await summary(), /1429 V\/V/);
  for (const key of ["opN", "opTail", "opP", "outCm"]) {
    await click("复位");
    await dragHandle(key, key === "opP" ? 13 : -13);
    assert.doesNotMatch(await summary(), /\n3 V\n/);
    await check("ruler " + key);
  }
  await click("复位");
  await el('[data-drag="opN"]').press("ArrowUp");
  assert.equal(
    await el('[data-drag="opN"]').getAttribute("aria-valuenow"),
    "0.21",
  );
  await click("复位");
  await el('.st-icons button[title="放大"]').first().click();
  await dragHandle("opN", -9);
  await el('.st-icons button[title="复位视图"]').first().click();
  await click("复位");
  await el(".st-save button").first().click();
  await click("PMOS 的 W、L ×2");
  assert.match(await summary(), /4000 V\/V/);
  await el(".st-save button").last().click();
  await el(".st-compare").click();
  await click("恢复 A");
  assert.match(await summary(), /1429 V\/V/);
  await el(".st-compare").click();
  await click("恢复 B");
  assert.match(await summary(), /4000 V\/V/);
  await transfer("op-ota", "3 V 套筒");
  assert.match(await summary(), /9\.9 mW/);
  assert.equal(await sel("topo").locator("select").inputValue(), "2");
  console.log("ruler ×4 / keyboard / zoom / A/B / sizing transfer OK");
  await open("op-ota");
  assert.match(await summary(), /100 V\/V/);
  const gm = el('[data-term="M1"]').first();
  await gm.click();
  await page.mouse.move(1, 1);
  await el('.st-schematic [data-part="M1"].is-lit').first().waitFor();
  await click("交流等效");
  await el('.st-schematic [data-part="M1"].is-lit').first().waitFor();
  await click("晶体管");
  await part("M1").hover();
  await el('[data-term="M1"].st-mark').first().waitFor();
  const plot = el(".st-plot-box svg").first();
  const box = await plot.boundingBox();
  await page.mouse.move(box.x + box.width * 0.54, box.y + box.height * 0.6);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.61, box.y + box.height * 0.5, {
    steps: 7,
  });
  await page.mouse.up();
  assert.doesNotMatch(await valueOf("vdiff"), /^0 V$/);
  await click("平衡输入");
  await click("Rₒ ×2");
  assert.match(await summary(), /200 V\/V/);
  assert.match(await summary(), /3\.183 MHz/);
  await click("复位");
  await part("E").click();
  assert.equal(await sel("topo").locator("select").inputValue(), "4");
  assert.match(await summary(), /10000 V\/V/);
  await set("cl", "7 pF");
  await transfer("st-miller");
  assert.match(await el(".studio").innerText(), /7 pF/);
  await page.goto(url);
  await open("op-ota", false);
  assert.match(await valueOf("cl"), /7 pF/);
  await transfer("ref-bias");
  await page.goto(url);
  await open("op-ota", false);
  assert.match(await valueOf("cl"), /7 pF/);
  console.log("curve drag / formula / port E / 09 → 10 → 12 OK");
  await open("op-boost");
  await part("opBoostP").click();
  assert.match(await summary(), /420200 V\/V/);
  await click("带宽过高");
  assert.match(await el(".studio").innerText(), /不稳定/);
  await check("local loop");
  await open("op-cmfb");
  await click("断开");
  assert.match(await summary(), /2\.95 V/);
  await click("反向连接");
  assert.match(await summary(), /正反馈/);
  await click("恢复负反馈");
  assert.match(await summary(), /1\.569 V/);
  await click("提高环路增益");
  assert.match(await summary(), /不稳定/);
  await open("op-slew");
  await click("大阶跃");
  assert.match(await summary(), /限流/);
  await click("触及摆幅");
  assert.match(await summary(), /削顶/);
  assert.match(await summary(), /未建立/);
  await click("小阶跃");
  assert.match(await summary(), /线性/);
  await open("op-error");
  await click("断开耦合");
  assert.match(await summary(), /未建模/);
  await check("no coupling");
  for (const label of ["只加差模", "只加共模", "只加电源"]) {
    await click(label);
    await check(label);
  }
  console.log("auxiliary / CM steering / slew / error paths OK");
  for (const [to, root] of [
    ["amplifier-lab", "main.amplifier"],
    ["differential-lab", "main.dx-workbench"],
    ["current-mirror-lab", "main.mirror-lab"],
  ]) {
    await page.goto(url);
    await open("op-ota");
    await set("iss", "40 µA");
    await transfer(to, "09 外部复核", true);
    const lab = el(root + ":visible").first();
    await lab.waitFor();
    const s = await lab.innerText();
    assert.doesNotMatch(s, /NaN|undefined|Infinity/);
    await shot("transfer-" + to);
    assert.match(s, to === "amplifier-lab" ? /70\.71/ : /40\s*[µμ]A/);
    console.log("external", to, "custom 40 µA OK");
  }
  await page.goto(url);
  await open("op-telescope");
  await page.setViewportSize({ width: 390, height: 844 });
  await dragHandle("opTail", -8);
  await check("narrow drag");
  await click("复位");
  console.log("narrow drag OK");
}
try {
  await page.goto(url);
  await active("op-spec");
  assert.ok(
    ["full", "shots", "sizes", "controls", "behavior"].includes(mode),
    "Unknown test mode " + mode,
  );
  if (mode === "full" || mode === "shots") {
    const issues = await inventory();
    console.log("diagram flags", issues);
    assert.equal(issues, 0, "Overlapping or out-of-bounds schematic labels");
  }
  if (mode === "full" || mode === "sizes") await screens();
  if (mode === "full" || mode === "controls") await interactions();
  if (mode === "full" || mode === "behavior") await walk();
  assert.deepEqual(errors, []);
} finally {
  if (errors.length) console.log("errors", errors.slice(0, 5));
  await browser.close();
}
