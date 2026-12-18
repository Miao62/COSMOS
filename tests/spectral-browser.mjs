import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const dir = process.env.COSMOS_QA_DIR || "qa";
mkdirSync(dir, { recursive: true });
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
page.setDefaultTimeout(4000);
const errors = [];
page.on("pageerror", (e) => {
  errors.push(e.message);
  console.error(e.message);
});
page.on("console", (m) => {
  if (m.type() === "error") {
    errors.push(m.text());
    console.error(m.text().slice(0, 180));
  }
});
const shot = (name) => page.screenshot({ path: resolve(dir, name + ".png") });
try {
  await page.goto(
    (process.argv[2]??pathToFileURL(resolve("dist/COSMOS.html")).href).split("#")[0] + "#frequency-lab",
  );
  const go = (name) =>
    page.getByRole("button", { name: name + " Lab", exact: true }).click();
  let count = 0;
  for (const ch of ["Frequency", "Noise", "Feedback"]) {
    await go(ch);
    const lab = page.locator(".sp-lab:visible"),
      scene = lab.locator("[data-scene]");
    for (let j = 0; j < (await scene.count()); j++) {
      const btn = scene.nth(j),
        id = await btn.getAttribute("data-scene");
      await btn.click();
      count++;
      await lab.locator(".sp-scope svg").waitFor();
      if (
        [
          "pz",
          "cs",
          "diff",
          "stats",
          "ktc",
          "pairNoise",
          "loop",
          "two",
          "degen",
          "resistor",
          "ota",
          "single",
          "band",
        ].includes(id)
      )
        await shot(id);
      for (const tab of await lab.locator(".sp-chart .sp-buttons button").all())
        await tab.click();
      for (const tab of await lab
        .locator(".sp-stage .sp-buttons button")
        .all()) {
        await tab.click();
        if (["相量", "交流等效", "阻抗测试"].includes(await tab.innerText()))
          await shot(id + "-detail");
      }
      if (id === "pz") {
        const z = await lab
          .locator(".sp-plane [role=button]")
          .first()
          .boundingBox();
        const label = await lab.locator(".sp-list button").first().innerText();
        await page.mouse.move(z.x + z.width / 2, z.y + z.height / 2);
        await page.mouse.down();
        await page.mouse.move(z.x - 5, z.y + z.height / 2, { steps: 5 });
        await page.mouse.up();
        assert.notEqual(
          await lab.locator(".sp-list button").first().innerText(),
          label,
        );
      }
      if (id === "resistor") {
        await lab.getByText("诺顿", { exact: true }).click();
        await shot("norton");
      }
      if (id === "mos") {
        await lab.getByText("ID / Vov", { exact: true }).click();
      }
      if (id === "breaking") {
        await lab
          .locator(".sp-stage")
          .getByText("电路", { exact: true })
          .click();
        await lab.getByRole("button", { name: "切换断环" }).click();
      }
      if (id === "ktc")
        await lab.locator(".sp-chart .sp-buttons button").first().click();
      await lab.locator(".sp-foot button[aria-expanded]").click();
      assert.ok(await lab.locator(".sp-foot p").count());
      await lab.locator(".sp-foot button[aria-expanded]").click();
      await lab.locator(".sp-main header button").first().click();
      const slider = lab.locator("input[type=range]").first();
      await slider.focus();
      await slider.press("ArrowRight");
      await lab.getByText("恢复 A", { exact: true }).click();
      await lab.getByLabel("清除快照").click();
      if (id === "pz") {
        await lab.getByText("全通", { exact: true }).click();
        await lab.getByText("＋ 极点").click();
        await lab.getByText("共轭", { exact: true }).click();
        await lab.getByLabel("移除补丁 3").click();
      }
      if (id === "single") {
        const sel = lab.locator(".sp-choice select");
        for (let i = 0; i < 6; i++) await sel.selectOption(String(i));
      }
      if (
        id === "topology" ||
        id === "breaking" ||
        id === "virtual" ||
        id === "band"
      )
        for (const t of await lab.locator(".sp-choice button").all()) {
          const closed = t.locator(
            "xpath=ancestor::details[not(@open)]/summary",
          );
          if (await closed.count()) await closed.first().click();
          await t.click();
        }
      if (id === "pairNoise") {
        await lab.locator(".sp-inspect").getByText("噪声贡献").click();
        await lab.locator(".sp-parts button").first().click();
      }
      assert.equal(
        await lab.locator("path[d*=NaN],path[d*=Infinity]").count(),
        0,
        id,
      );
      if (errors.length) throw Error(id + " " + errors[0]);
    }
    console.log(ch, count);
  }
  assert.equal(count, 34);
  await go("Device");
  await go("Amplifier");
  await go("Differential");
  await go("Current Mirror");
  await go("Noise");
  const lab = page.locator(".sp-lab:visible");
  await lab.locator("[data-scene=single]").click();
  for (const n of ["Device", "Amplifier", "Differential", "Mirror"]) {
    await lab.locator(".sp-nav select").selectOption({ label: n });
    assert.match(await lab.locator("[role=status]").innerText(), /→/);
  }
  for (const [width, height] of [
    [1024, 700],
    [850, 640],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    await shot("w" + width);
    assert.ok(await lab.evaluate((e) => e.scrollWidth <= e.clientWidth + 1));
  }
  assert.deepEqual(errors, []);
  console.log(
    "OK 34 scenes, view switches, controls, snapshots, imports and widths",
  );
} finally {
  await browser.close();
}
