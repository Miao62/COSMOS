import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const out = resolve(process.env.COSMOS_QA_DIR ?? "test-results");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.COSMOS_BROWSER ??
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
const page = await browser.newPage({ viewport: { width: 1380, height: 860 } });
page.setDefaultTimeout(5000);
const error = [];
page.on("pageerror", (e) => error.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error") error.push(m.text());
});
const el = (s) => page.locator(s),
  click = (s) => el(s).first().click(),
  button = (s) => page.getByRole("button", { name: s, exact: true }).click();
const model = (s) => click("[data-model='" + s + "']"),
  patch = (s) => click("[data-patch=" + s + "]"),
  load = (s) => click("[data-load=" + s + "]");
const snap = async (name) => {
  await page.mouse.move(0, 0);
  await page.waitForTimeout(460);
  await page.screenshot({ path: resolve(out, "amplifier-" + name + ".png") });
};
const value = () => el(".al-math strong").textContent();
const phase = () => el("[data-phase]").getAttribute("data-phase");
async function fits() {
  const failures = await page.evaluate(() => {
    const nodes = [
      document.documentElement,
      ...document.querySelectorAll(
        ".amplifier,.al-math,.al-canvas,.al-wave,.al-actions,.al-side,.al-right,.al-center,.al-stage",
      ),
    ];
    return nodes
      .filter(
        (n) =>
          n.scrollWidth > n.clientWidth + 1 ||
          n.scrollHeight > n.clientHeight + 1,
      )
      .map((n) => [
        n.className,
        n.scrollWidth,
        n.clientWidth,
        n.scrollHeight,
        n.clientHeight,
      ]);
  });
  assert.deepEqual(
    failures,
    [],
    JSON.stringify([
      await el("[data-model][aria-pressed=true]").textContent(),
      await el("[data-load][aria-pressed=true]").textContent(),
      await el(".al-right .al-tabs [aria-pressed=true]").textContent(),
      failures,
    ]),
  );
  assert.doesNotMatch(
    await el(".amplifier").textContent(),
    /NaN|undefined|Infinity/,
  );
}
async function exact(k, n) {
  await el('[data-param="' + k + '"] .al-number')
    .first()
    .dblclick();
  const input = page.getByRole("spinbutton", {
    name: "精确输入 " + k,
    exact: true,
  });
  await input.fill(String(n));
  await input.press("Enter");
  await input.waitFor({ state: "detached" });
}
try {
  await page.addInitScript(() => localStorage.setItem("cosmos.fast", "1"));
  const url =
    process.argv[2] ??
    pathToFileURL(resolve("dist/COSMOS-Amplifier-Lab.html")).href;
  await page.goto(url);
  await el(".amplifier").waitFor();
  assert.equal(await el(".synth-shell,.device-lab").count(), 0);
  await snap("home");
  await fits();
  const start = await value();
  await patch("rs");
  assert.notEqual(await value(), start);
  assert.equal(await el('.al-math [data-symbol="D"]').count(), 0);
  assert.equal(await el('[data-part~="rs"]').count(), 0);
  await patch("rs");
  await patch("body");
  await fits();
  const term = el(".al-defs [data-symbol=gmb]").first();
  assert.equal(
    await term.evaluate((e) => getComputedStyle(e).color),
    "rgb(213, 163, 115)",
  );
  await term.hover();
  assert.ok(await el('[data-part~="gmb"][data-lit]').count());
  await button("Derivation");
  await el(".al-drawer").waitFor();
  await button("Insight");
  assert.match(await el(".al-drawer").textContent(), /交流等效/);
  await button("Compact");
  await load("diode");
  await snap("diode");
  await fits();
  const wire = () => el(".al-rewire path").first().getAttribute("d");
  const diode = await wire();
  assert.ok(diode.includes("H358"));
  assert.equal(
    await el(".al-rewire path")
      .first()
      .evaluate(
        (e) =>
          e.getAnimations().filter((a) => a.playState !== "finished").length,
      ),
    0,
  );
  await load("pmos");
  assert.notEqual(await wire(), diode);
  await snap("pmos");
  await fits();
  await button("恢复理想模型");
  await load("pmos");
  assert.equal(await value(), "无界");
  await patch("ro2");
  assert.notEqual(await value(), "无界");
  await load("resistor");
  await patch("ro1");
  await exact("rd", 12400);
  const precise = await value();
  assert.equal(precise, "-22.06");
  await click("[data-param=rd] .al-infty");
  assert.equal(await value(), "-200");
  await click("[data-param=rd] .al-infty");
  assert.equal(await value(), precise);
  await button("Device-Linked Mode");
  assert.equal(await el("[data-param=gm]").count(), 0);
  const before = await value();
  await exact("width", 14);
  assert.notEqual(await value(), before);
  await snap("linked");
  await fits();
  await click(".al-right .al-tabs button");
  assert.equal(await value(), precise);
  console.log(
    "PASS formula diff, schematic coupling, PMOS rewiring, singularity, exact and linked controls",
  );
  const initial = await phase();
  await button("播放");
  await page.waitForTimeout(350);
  await button("暂停");
  const frozen = await phase();
  assert.notEqual(frozen, initial);
  await page.waitForTimeout(90);
  assert.equal(await phase(), frozen);
  await button("单步");
  assert.notEqual(await phase(), frozen);
  await page.getByLabel("速度", { exact: true }).selectOption("2");
  await page.getByLabel("信号源幅度").selectOption("0.1");
  await el(".al-caption [role=alert]").waitFor();
  await page.getByLabel("信号源幅度").selectOption("0.001");
  await button("数字 CMOS");
  await page.getByRole("switch", { name: "Toggle C" }).click();
  const y = await el("[data-readout]").textContent();
  await page.keyboard.press("Control+k");
  await click(".course-catalog [title='Device Lab']");
  const width = el('[data-device="A"] .dl-values [data-var=width]');
  await width.press("ArrowRight");
  const w = await width.getAttribute("aria-valuenow");
  await button("Amplifier Lab");
  assert.ok(page.url().endsWith("#amplifier-lab"));
  assert.equal(await value(), precise);
  await page.mouse.click(258, 402);
  await page.keyboard.press("Space");
  await page.keyboard.press("?");
  assert.equal(await el("[role=dialog]").count(), 0);
  await button("数字 CMOS");
  assert.equal(await el("[data-readout]").textContent(), y);
  assert.equal(
    await el(".flow .active")
      .innerText()
      .then((x) => x.includes("FLOW")),
    true,
  );
  await page.keyboard.press("Control+k");
  await click(".course-catalog [title='Device Lab']");
  assert.equal(await width.getAttribute("aria-valuenow"), w);
  await page.goBack();
  assert.ok(await el(".synth-shell").isVisible());
  await page.keyboard.press("Control+k");
  await click(".course-catalog [title='Amplifier Lab']");
  assert.equal(await value(), precise);
  console.log(
    "PASS play, pause, step, amplitude warning, hash history, three workspaces retained, shortcut isolation",
  );
  await button("保存为 A");
  await model("sf");
  await click("[data-compare]");
  assert.equal(
    await el(".al-compare tbody tr").first().locator("td").nth(1).textContent(),
    "Common Source",
  );
  const scenarios = new Set();
  for (let i = 0; i < 8; i++) {
    await click('[data-preset="' + i + '"]');
    const content = await el(".al-compare tbody").innerText();
    assert.doesNotMatch(content, /NaN|Infinity|undefined/);
    scenarios.add(content);
    assert.equal(await el(".al-compare tbody tr").count(), 13);
    if (i === 4) await snap("compare");
  }
  assert.equal(scenarios.size, 8);
  await page.keyboard.press("Escape");
  console.log("PASS user capture, live B and all 8 comparison presets");
  for (const k of ["cs", "sf", "cg", "cascode", "comp-cs"]) {
    await model(k);
    await button("恢复理想模型");
    if (k === "cs") {
      await patch("rs");
      await patch("ro1");
    }
    if (k === "cascode") {
      await patch("ro1");
      await patch("ro2");
      await load("stack");
    }
    if (k === "comp-cs") {
      await patch("ro1");
      await patch("ro2");
    }
    if (k !== "comp-cs") {
      await patch("body");
      const original = await value();
      await el('[aria-label="Body Tie"]').selectOption("source");
      assert.equal(
        await el(
          ".al-math [data-symbol=gmb],.al-defs [data-symbol=gmb]",
        ).count(),
        0,
      );
      if (k !== "cascode") assert.notEqual(await value(), original);
      await el('[aria-label="Body Tie"]').selectOption("ground");
    }
    if (k === "cg") await patch("ro1");
    for (const [i, v] of [
      "Original Circuit",
      "Small-Signal",
      "Equivalent",
    ].entries()) {
      await el(".al-canvas")
        .getByRole("button", { name: v, exact: true })
        .click();
      await fits();
      assert.equal(await el(".al-canvas").getAttribute("data-view"), String(i));
      assert.ok((await el(".al-svg path").count()) > 6);
      if (k === "cascode" || k === "cg" || (k === "sf" && i === 2))
        await snap(k + i);
    }
    await button("Original Circuit");
    await click("[data-context]");
    await el(".al-experiment").waitFor();
    await snap("lab-" + k);
    if (k === "cg") {
      await button("匹配 50 Ω");
      assert.ok((await el(".al-pairs").innerText()).includes("50 Ω"));
    }
    if (k === "sf") await click(".al-btns button");
    await page.keyboard.press("Escape");
    await el(".al-experiment").waitFor({ state: "detached" });
  }
  console.log(
    "PASS 15 schematic views, body ties, 5 micro labs, 1380 x 860 layout",
  );

  // Stress the longest control lists and the linked operating-point readout.
  let layouts = 0;
  for (const id of ["cs", "sf", "cg", "cascode", "comp-cs"]) {
    await model(id);
    for (const option of await el("[data-load]").all()) {
      await option.click();
      for (
        let i = 0;
        i < 6 && (await el(".al-patches [aria-checked=false]").count());
        i++
      )
        await click(".al-patches [aria-checked=false]");
      assert.equal(await el(".al-patches [aria-checked=false]").count(), 0);
      for (const mode of ["Small-Signal Mode", "Device-Linked Mode"]) {
        await button(mode);
        await fits();
        layouts++;
      }
    }
  }
  assert.equal(layouts, 22);
  console.log("PASS 22 load / parameter-mode layouts with all legal patches");
  assert.deepEqual(error, []);
  console.log("PASS no console errors or runtime errors");
} finally {
  if (error.length) console.error(error);
  await browser.close();
}
