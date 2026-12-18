import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { mkdirSync } from "node:fs";
import { pathToFileURL } from "node:url";
const url = process.argv[2] || pathToFileURL(resolve("dist/COSMOS.html")).href;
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
let errors = [],
  location = "";
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text().slice(0, 350));
});
const el = (s) => page.locator(s).first();
const click = async (s) => el(s).click();
const press = async (name) =>
  page.getByRole("button", { name, exact: true }).first().click();
const rest = async (ms = 85) => page.waitForTimeout(ms);
const lab = async (k) => {
  location = k;
  await click('[data-workspace="' + k + '"]');
  await rest();
};
const go = async (k) => {
  location = k;
  await click('[data-lesson-id="' + k + '"]');
  await el('.studio[data-lesson="' + k + '"]').waitFor();
};
const shot = async (name) => {
  await rest(150);
  await page.screenshot({ path: resolve(out, "course-" + name + ".png") });
};
const send = async (k, name) => {
  location = "send " + k;
  if (k) await click('[data-send="' + k + '"]');
  const dlg = el(".st-transfer");
  await dlg.waitFor();
  if (name) await dlg.locator("input").fill(name);
  const issues = await dlg.locator(".st-warn").allTextContents();
  assert.equal(issues.length, 0, issues.join(" "));
  await dlg.locator("button[type=submit]").click();
  await dlg.waitFor({ state: "hidden" });
  await rest(125);
};
const see = async (re, s = ".st-summary") =>
  assert.match(await el(s).innerText(), re);
const verify = async () => {
  assert.equal(await page.locator(".st-error:visible").count(), 0, location);
  assert.equal(
    await page.locator(".st-schematic:visible").count(),
    1,
    location,
  );
  assert.equal(
    await page.locator(".st-chart svg[role=slider]:visible").count(),
    1,
    location,
  );
  assert.doesNotMatch(
    await el(".studio").innerText(),
    /\b(NaN|undefined|Infinity)\b/,
    location,
  );
  const widths = await page.evaluate(() => [
    document.documentElement.scrollWidth,
    innerWidth,
  ]);
  assert.ok(
    widths[0] <= widths[1] + 2,
    location + " horizontal overflow " + widths,
  );
};
try {
  await page.goto(url + "#synthesizer");
  await page.keyboard.press("Escape");
  await el(".splash").waitFor({ state: "detached", timeout: 9000 });
  await shot("logic");
  await press("物理分析");
  await send(null, "从原理图导入");
  await see(/8\s*\/\s*8/);
  await see(/从原理图导入/, ".st-title");
  await shot("gate");
  await press("AOI21");
  await click(".logic-truth tbody tr:nth-child(8) button");
  await see(/Y\s*0/);
  await click(".st-schematic [data-part=w0]");
  await el("[data-param=w0]").waitFor({ state: "visible" });
  await click("[data-param=w0] .st-value");
  await el("[data-param=w0] input[type=text]").fill("6");
  await el("[data-param=w0] input[type=text]").press("Enter");
  await send("synthesizer", "六管验证");
  await press("物理分析");
  await send(null);
  await click(".st-schematic [data-part=w0]");
  await see(/6/, "[data-param=w0] .st-value");
  await see(/Y\s*0/);
  console.log("PASS round trip net identity, inputs and widths");
  await go("pass");
  await see(/125\s*ps/);
  await press("同栅串接");
  await press("TG");
  await see(/1\.2 V/);
  await send("dyn-hold", "电压保持");
  await see(/电压保持/, ".st-title");
  await lab("method-lab");
  await go("route");
  await see(/152 ps/);
  const a = await el("[data-drag=jog] rect").boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + 8, a.y + 55, { steps: 8 });
  await page.mouse.up();
  await see(/480 fF/);
  await shot("route");
  await send("sw-wire", "金属线检查");
  await see(/1\.2 kΩ/, "[data-param=rw]");
  await see(/480 fF/, "[data-param=cw]");
  await lab("method-lab");
  await send("timing", "摆放时序");
  await see(/67\.5|67\.6/);
  console.log("PASS charged node, physical route → RC and timing");
  await lab("digital-project");
  await go("path");
  await see(/339\.6/);
  await press("k = 2");
  await see(/26\.2|26\.3/);
  await press("修复 Hold");
  await see(/6\.26/);
  await see(/\s5 ps/);
  await shot("path");
  await send("timing", "裕量验算");
  await see(/6\.26/);
  await see(/\s5 ps/);
  await lab("digital-project");
  await see(/6\.26/);
  await click(".st-compare");
  await see(/组合延迟/, ".st-compare-body .st-change");
  await see(/两节点能量/, ".st-compare-body .st-change");
  await press("恢复 A");
  await see(/339\.6/);
  await click(".st-compare");
  await press("恢复 B");
  await see(/228\.7/);
  await go("logic-tour");
  await press("动态级");
  await see(/极性/, ".st-warning");
  await click("[data-param=restore] button");
  assert.equal(await page.locator(".st-warning").count(), 0);
  await press("LUT");
  await click("[data-part=bit3]");
  await see(/7\s*\/\s*8/);
  await send("lut", "配置差异");
  await see(/7\s*\/\s*8/);
  await press("恢复函数");
  await see(/8\s*\/\s*8/);
  await shot("lut");
  await press("LUT6");
  await press("配置位 63");
  await see(/63\s*\/\s*64/);
  await press("CLB 与路由");
  await click("[data-param=tap] button");
  await see(/Z/);
  await press("模拟 CMOS");
  await el(".lab-shell:visible").waitFor();
  await lab("amplifier-lab");
  await press("数字 CMOS");
  await see(/63\s*\/\s*64/);
  await page.keyboard.press("Control+k");
  assert.equal(await page.locator(".course-catalog button").count(), 21);
  await click('.course-catalog button[title="Feedback Lab"]');
  await el(".sp-lab:visible").waitFor();
  await press("数字 CMOS");
  await see(/63\s*\/\s*64/);
  console.log(
    "PASS A/B timing, restored domino polarity, 64-bit LUT, digital/analog tab retention",
  );
  let count = 0;
  for (const width of [1380, 860]) {
    await page.setViewportSize({ width, height: width < 1000 ? 680 : 860 });
    for (const name of ["gate-lab", "method-lab", "digital-project"]) {
      await lab(name);
      const all = await page
        .locator("[data-lesson-id]")
        .evaluateAll((nodes) => nodes.map((el) => el.dataset.lessonId));
      for (const k of all) {
        await go(k);
        await rest(45);
        await verify();
        if (width > 1000) {
          await click(".st-history button:last-child");
          for (const btn of await page
            .locator(".st-figure .st-modes button")
            .all()) {
            await btn.click();
            await verify();
          }
          for (const btn of await page
            .locator(".st-chart .st-modes button")
            .all()) {
            await btn.click();
            await verify();
          }
          await click(".st-formula button[aria-expanded]");
          await el(".st-steps").waitFor();
          await click(".st-formula button[aria-expanded]");
          if (
            await page.locator(".st-scroll input[type=range]:enabled").count()
          ) {
            const slider = el(".st-scroll input[type=range]:enabled");
            await slider.focus();
            await slider.press("ArrowRight");
            await verify();
          }
        }
        count++;
      }
    }
  }
  assert.deepEqual(errors, []);
  console.log("PASS desktop and narrow interaction sweeps", count);
} catch (err) {
  console.log("FAILED", location, errors.slice(0, 4));
  await shot("failure");
  throw err;
} finally {
  await browser.close();
}
