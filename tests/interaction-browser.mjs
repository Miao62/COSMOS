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
page.setDefaultTimeout(4500);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
const lab = page.locator(".sp-lab:visible"),
  shot = (name) => page.screenshot({ path: resolve(out, name + ".png") });
const scene = (id) => lab.locator("[data-scene=" + id + "]").click();
const click = (t) => lab.getByRole("button", { name: t, exact: true }).click();
const button = (k) => lab.locator("[data-control=" + k + "] button");
const read = (k) => button(k).innerText();
const set = async (k, v) => {
  await button(k).click();
  const el = lab.locator("[data-control=" + k + "] input[type=text]");
  await el.fill(v);
  await el.press("Enter");
};
const slider = (k) => lab.locator("[data-control=" + k + "] input[type=range]");
const key = (k) => page.keyboard.press(k);
const go = (n) =>
  page.getByRole("button", { name: n + " Lab", exact: true }).click();
try {
  await page.goto(
    (process.argv[2]??pathToFileURL(resolve("dist/COSMOS.html")).href).split("#")[0] + "#frequency-lab",
  );
  await scene("cs");
  await click("全部读数");
  await lab.locator("[data-adjust=gd]").click();
  assert.ok(await slider("gd").evaluate((el) => document.activeElement === el));
  await key("Enter");
  const field = lab.locator("[data-control=gd] input[type=text]");
  assert.equal(await field.inputValue(), "40");
  await field.fill("0.08 pF");
  await field.press("Enter");
  assert.equal(await read("gd"), "80 fF");
  await button("gd").click();
  await field.fill("99 V");
  await key("Enter");
  assert.ok(await lab.getByRole("alert").isVisible());
  await key("Escape");
  assert.equal(await read("gd"), "80 fF");
  await set("gd", "40e-15");
  assert.equal(await read("gd"), "40 fF");
  await set("gd", "50");
  assert.equal(await read("gd"), "50 fF");
  await click("快照 A");
  const b = await slider("gd").boundingBox();
  await page.mouse.move(b.x + b.width * 0.35, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * 0.62, b.y + b.height / 2, {
    steps: 14,
  });
  await page.mouse.up();
  const changed = await read("gd");
  assert.notEqual(changed, "50 fF");
  await key("Control+z");
  assert.equal(await read("gd"), "50 fF");
  await key("Control+y");
  assert.equal(await read("gd"), changed);
  await click("复位");
  assert.equal(await read("gd"), "40 fF");
  await click("撤销");
  assert.equal(await read("gd"), changed);
  console.log(
    "PASS circuit navigation, engineering units, bad input rejection, grouped undo, redo, reset",
  );
  await click("交流等效");
  await click("幅值误差");
  const graph = lab.locator(".sp-scope svg"),
    probe = lab.locator(".sp-lock");
  await graph.click({ position: { x: 340, y: 80 } });
  const f = await probe.innerText();
  assert.match(f, /已固定/);
  await graph.hover({ position: { x: 480, y: 100 } });
  assert.equal(await probe.innerText(), f);
  await graph.press("ArrowRight");
  assert.notEqual(await probe.innerText(), f);
  const kept = await probe.innerText();
  await scene("pz");
  await click("共轭极点");
  await click("快照 A");
  await scene("cs");
  assert.equal(await probe.innerText(), kept);
  assert.equal(
    await lab
      .locator(".sp-stage .sp-buttons button[aria-pressed=true]")
      .innerText(),
    "交流等效",
  );
  assert.equal(
    await lab.locator(".sp-chart .sp-buttons [aria-pressed=true]").innerText(),
    "幅值误差",
  );
  await click("恢复 A");
  assert.equal(await read("gd"), "50 fF");
  await set("gd", "90 fF");
  await click("Bode");
  await click("电路");
  await shot("review-cs");
  await click("放大曲线");
  assert.equal(await lab.locator(".sp-stage").isVisible(), false);
  await lab.locator(".sp-legend button").nth(1).click();
  await shot("review-expanded");
  await key("Escape");
  assert.ok(await lab.locator(".sp-stage").isVisible());
  await scene("pz");
  assert.equal(await lab.locator(".sp-list>div").count(), 1);
  await click("＋ 零点");
  await click("恢复 A");
  assert.equal(await lab.locator(".sp-list>div").count(), 1);
  console.log(
    "PASS independent snapshots, chart focus, probe locking, navigation, zoom and view recall",
  );
  await scene("gbw");
  await slider("stages").press("ArrowRight");
  assert.equal(await read("stages"), "2");
  await go("Noise");
  await scene("pairNoise");
  await lab.getByRole("button", { name: "M1 器件贡献" }).click();
  assert.ok(
    await lab.locator(".sp-parts button[aria-pressed=true]").isVisible(),
  );
  await shot("review-noise");
  await click("参数");
  await set("low", "0");
  assert.equal(await lab.locator(".sp-scope").count(), 0);
  await click("定位 fL / fH");
  assert.ok(
    await slider("low").evaluate((el) => el === document.activeElement),
  );
  await click("仅恢复频带");
  assert.ok(await graph.isVisible());
  await click("撤销");
  assert.equal(await lab.locator(".sp-scope").count(), 0);
  await click("撤销");
  assert.ok(await graph.isVisible());
  await scene("mos");
  await set("gm", "3 mS");
  await click("ID / Vov");
  assert.equal(await read("id"), "300 µA");
  await click("直接 gₘ");
  assert.equal(await read("gm"), "3 mS");
  console.log(
    "PASS integer nudging, device contribution, invalid band recovery and bias transfer",
  );
  await go("Feedback");
  await scene("topology");
  await set("a", "75");
  await lab.locator(".sp-choice").first().getByText("电流 I").click();
  await set("a", "5 mS");
  await lab.locator(".sp-choice").first().getByText("电压 V").click();
  assert.equal(await read("a"), "75 V/V");
  await lab.locator(".sp-choice").first().getByText("电流 I").click();
  assert.equal(await read("a"), "5 mS");
  await scene("two");
  await set("m21", "3.2");
  await lab
    .locator(".sp-choice")
    .first()
    .getByText("Y", { exact: true })
    .click();
  await lab
    .locator(".sp-choice")
    .first()
    .getByText("G", { exact: true })
    .click();
  assert.equal(await read("m21"), "3.2");
  await scene("loop");
  await lab.locator("[data-adjust=b]").click();
  await key("ArrowRight");
  assert.equal(await read("b"), "0.101");
  await shot("review-feedback");
  console.log(
    "PASS topology-specific port settings, matrix conversion and feedback block shortcuts",
  );
  await click("快照 A");
  for (const [width, height] of [
    [940, 620],
    [1024, 700],
    [1380, 860],
  ]) {
    await page.setViewportSize({ width, height });
    await shot("review-" + width);
    assert.ok(
      await lab
        .locator(".sp-main")
        .evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
    );
  }
  assert.deepEqual(errors, []);
  console.log("PASS 3 desktop sizes and runtime checks");
} catch (e) {
  await shot("review-failure");
  console.error(errors);
  throw e;
} finally {
  await browser.close();
}
