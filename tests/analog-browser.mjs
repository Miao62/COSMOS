// End-to-end only. Values are read from the rendered workbench.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { mkdirSync } from "node:fs";
const out = resolve(process.env.COSMOS_QA_DIR || "test-results", "analog");
mkdirSync(out, { recursive: true });
const url = process.argv[2] || pathToFileURL(resolve("dist/COSMOS.html")).href;
const browser = await chromium.launch({
  executablePath:
    process.env.COSMOS_BROWSER ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
});
const page = await browser.newPage({
  viewport: { width: 1440, height: 890 },
  reducedMotion: "reduce",
});
page.setDefaultTimeout(5400);
let stage = "";
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => {
  if (["error", "warning"].includes(m.type()))
    errors.push(m.text().slice(0, 250));
});
const el = (s) => page.locator(s).first();
const click = async (s) => el(s).click();
const press = async (name) =>
  page.getByRole("button", { name, exact: true }).first().click();
const settle = async (ms = 80) => await page.waitForTimeout(ms);
const shot = async (name) => {
  await settle(125);
  await page.screenshot({ path: resolve(out, name + ".png") });
};
const see = async (re, s = ".st-summary") =>
  assert.match(await el(s).innerText(), re, stage + " " + s);
const expectLesson = async (id) => {
  await el('.studio[data-lesson="' + id + '"]').waitFor({ state: "visible" });
  await settle();
  stage = id;
};
const go = async (id) => {
  await click('[data-lesson-id="' + id + '"]');
  await expectLesson(id);
};
const lab = async (id) => {
  await click('[data-workspace="' + id + '"]');
  await settle(150);
};
const link = async (id) => {
  await click('.studio [data-send="' + id + '"]');
  await settle();
};
const open = async (id) => {
  stage = id;
  await page.goto(url + "#" + id);
  await el(".coursebar").waitFor();
  await page.keyboard.press("Escape");
  await el(".splash").waitFor({ state: "detached", timeout: 9500 });
  await settle(180);
};
const jump = async (text, dir = 0) => {
  stage = "search " + text;
  await page.keyboard.press("Control+k");
  const box = el(".catalog-find input");
  await box.waitFor();
  await box.fill(text);
  assert.ok(
    (await page.locator(".catalog-hits [role=option]").count()) > 0,
    text,
  );
  for (let i = 0; i < dir; i++) await box.press("ArrowDown");
  await box.press("Enter");
  await box.waitFor({ state: "hidden" });
  await settle(150);
};
const apply = async (name) => {
  const d = el(".st-transfer");
  await d.waitFor();
  const message = await d.locator(".st-warn").allInnerTexts();
  assert.deepEqual(message, []);
  if (name) await d.locator("input").fill(name);
  await d.locator("[type=submit]").click();
  await d.waitFor({ state: "hidden" });
  await settle(190);
};
const value = async (key, v) => {
  const f = el('[data-param="' + key + '"]');
  await f.locator(".st-value").click();
  const field = f.locator("input[type=text]");
  await field.fill(v);
  await field.press("Enter");
  await field.waitFor({ state: "hidden" });
  await settle();
};
try {
  await open("synthesizer");
  await jump("虚交流地");
  await see(/公共源极节点/, "main:visible h1");
  await jump("低压 Cascode");
  await see(/低压/, "main:visible h1");
  await jump("kT/C");
  await see(/采样/, "main:visible h1");
  await jump("CVF");
  await see(/反馈组态/, "main:visible h1");
  await jump("数字 10 SRAM");
  await expectLesson("sram");
  await jump("OTA", 1);
  await expectLesson("ota-chain");
  console.log("PASS direct Ctrl+K lookup and cross-domain keyboard selection");
  await press("两级起点");
  await press("复位");
  await see(/61\.8/);
  await see(/10000/);
  await press("断开 Cc");
  await see(/修改前/, ".st-legend");
  await press("接回 Cc");
  await press("2/gm₂");
  await see(/66\.4/);
  await value("cc", "1.2 pF");
  await click(".st-save button:first-child");
  await click(".joint-note");
  await see(/1\.2 pF/, "[data-param=cc]");
  await see(/2 kΩ/, "[data-param=rz]");
  await link("st-loop");
  await expectLesson("st-loop");
  await go("st-miller");
  await click(".st-compare");
  await press("整机指标");
  await see(/1\.2 pF/, ".st-records");
  await see(/2 kΩ/, ".st-records");
  await click(".st-records tbody tr:has-text('补偿 Cc') button");
  await expectLesson("ota-chain");
  await el("[data-param=cc] input[type=range]:focus").waitFor();
  await press("半 μ · 恒流");
  await see(/70\.71/);
  await see(/7071/);
  await press("半 μ · 恒 gm");
  await see(/5000/);
  await see(/62\.0/);
  await see(/540 µW/, ".st-probe");
  await click(".st-save button:last-child");
  await press("三组对照");
  await see(/13\.884/, ".st-figure");
  await see(/10\.318/, ".st-figure");
  await shot("comparison");
  await press("小信号");
  await see(/无有限零点/, ".st-figure");
  await press("电流路径");
  await shot("current");
  await link("current-mirror-lab");
  await apply("20 µA 参考 · 验算");
  await see(/40\s*[µμ]A/, "main:visible");
  await lab("op-amp-lab");
  await expectLesson("ota-chain");
  await press("μ → gm");
  await see(/100 µS/, ".st-probe");
  await link("ref-gm");
  await expectLesson("ref-gm");
  await see(/20 µA/);
  await see(/100 µS/);
  await click(".st-compare");
  await press("整机指标");
  await see(/5000/, ".st-records");
  await shot("ab");
  await press("恢复 A");
  await click(".st-joint");
  await expectLesson("ota-chain");
  await see(/1\.2 pF/, "[data-param=cc]");
  await see(/2 kΩ/, "[data-param=rz]");
  await press("撤销");
  await see(/5000/);
  await click(".st-compare");
  await press("恢复 B");
  await see(/5000/);
  console.log(
    "PASS preserve Cc/Rz through device handover, reference → mirror, cross-chapter A/B restore, undo",
  );
  await lab("reference-lab");
  await go("ref-link");
  await press("V/I → 镜像");
  await press("启动死锁");
  assert.equal(await el("[data-send=op-ota]").isDisabled(), true);
  await press("独立启动");
  await link("op-ota");
  await apply("带隙驱动");
  await expectLesson("op-ota");
  await click(".st-joint");
  await expectLesson("ota-chain");
  await see(/20 µA/, ".st-probe");
  await see(/7071/);
  await see(/0\.5/, "[data-param=mu]");
  await lab("reference-lab");
  await go("ref-link");
  await press("电压 → CMFB");
  await link("op-cmfb");
  await apply("输出目标");
  await expectLesson("op-cmfb");
  await click(".st-joint");
  await expectLesson("ota-chain");
  await see(/全差分/, ".st-title");
  await click(".st-more");
  await see(/1\.25/, "[data-param=cmScale]");
  await shot("common");
  console.log("PASS startup interlock, V/I and scaled common-mode design");
  await press("器件标称");
  await link("amplifier-lab");
  await apply("等效负载");
  await see(/共源放大器/, "main:visible h1");
  const versions = el(".al-versions select");
  await see(/等效负载/, ".al-versions");
  const readGM = async () =>
    el(".amplifier [data-param=gm] .al-number").innerText();
  const captured = await readGM();
  await versions.selectOption("0");
  assert.notEqual(await readGM(), captured);
  await versions.selectOption("1");
  assert.equal(await readGM(), captured);
  await lab("op-amp-lab");
  await expectLesson("ota-chain");
  await link("differential-lab");
  await apply("NMOS 输入对");
  await see(/20\s*[µμ]A/, "main:visible");
  await lab("frequency-lab");
  await click("[data-scene=ota]");
  await el(
    "main:visible select:has(option[value=OTA]),.sp-nav:visible select:has(option[value=OTA]),select:visible:has(option[value=OTA])",
  ).selectOption("OTA");
  await settle(150);
  await see(/100\s*[µμ]S/, ".lab-shell:visible");
  console.log(
    "PASS handoffs to amplifier, differential pair and frequency equivalent",
  );
  await lab("op-amp-lab");
  await expectLesson("ota-chain");
  for (const [w, h] of [
    [1430, 860],
    [1110, 750],
    [830, 840],
    [394, 850],
  ]) {
    await page.setViewportSize({ width: w, height: h });
    await press("器件标称");
    await shot("layout-" + w);
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    await press("推导与解释");
    await el(".st-steps").waitFor();
    await press("收起");
    await click(".st-compare");
    await press("恢复 B");
    await see(/5000/);
  }
  await page.setViewportSize({ width: 1410, height: 850 });
  await press("器件标称");
  await go("op-ota");
  await value("cc", "50 pF");
  await lab("stability-lab");
  await go("st-loop");
  await see(/50 pF/, "[data-param=cc]");
  await press("断开反馈");
  await click(".st-joint");
  await expectLesson("ota-chain");
  await see(/50 pF/, "[data-param=cc]");
  await see(/量程扩至/, "[data-param=cc]");
  await see(/量程扩至/, "[data-param=beta]");
  const cc = el("[data-param=cc] input[type=range]");
  assert.equal(await cc.inputValue(), "5000");
  assert.equal(
    await el("[data-param=beta] input[type=range]").inputValue(),
    "0",
  );
  await cc.focus();
  await cc.press("ArrowLeft");
  await see(/49\.99 pF/, "[data-param=cc]");
  await cc.press("Home");
  await see(/0 F/, "[data-param=cc]");
  await press("撤销");
  await see(/49\.99 pF/, "[data-param=cc]");
  await shot("shared-scale");
  console.log(
    "PASS inherited 50 pF and open-loop beta, live slider scale and undo",
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS cross-lab route at 4 viewport sizes, browser console clean",
  );
} catch (e) {
  console.error(
    "FAILED",
    stage,
    errors.slice(0, 2),
    (
      await el(".st-summary:visible,main:visible h1")
        .innerText({ timeout: 1000 })
        .catch(() => "")
    )?.slice(0, 220),
  );
  await shot("failure");
  throw e;
} finally {
  await browser.close();
}
