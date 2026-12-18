// Collect text geometry from the actual rendered SVG, in CSS pixels.
import { chromium } from "playwright-core";
import { mkdirSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const url = process.argv[2] || pathToFileURL(resolve("dist/COSMOS.html")).href;
const mode = process.argv[3] || "digital";
const out = resolve(
  process.env.COSMOS_QA_DIR || "test-results",
  "geometry-" + mode,
);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath:
    process.env.COSMOS_BROWSER ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
});
const page = await browser.newPage({
  viewport: { width: 1400, height: 860 },
  deviceScaleFactor: 0.69,
  reducedMotion: "reduce",
});
page.setDefaultTimeout(4000);
const issues = [],
  found = [],
  errors = [];
page.on("pageerror", (e) => errors.push(e.message));
let rendered = 0;
const examine = (id) =>
  page.evaluate((id) => {
    const lab = document.querySelector(".studio");
    const s = lab?.querySelector(".st-schematic");
    if (!s) return { id, problem: "No schematic" };
    const box = s.getBoundingClientRect(),
      els = Array.from(s.querySelectorAll("text"))
        .map((el) => ({
          name: el.textContent.trim(),
          r: el.getBoundingClientRect(),
          a: el.getCTM(),
        }))
        .filter((t) => t.name && t.r.height && t.r.width);
    const overlap = [],
      outside = [];
    for (let i = 0; i < els.length; i++) {
      const { name, r, a } = els[i];
      if (
        r.left < box.left - 3 ||
        r.right > box.right + 3 ||
        r.top < box.top - 3 ||
        r.bottom > box.bottom + 3
      )
        outside.push(name);
      if (a.b || a.c) continue;
      for (let j = i + 1; j < els.length; j++) {
        const w = els[j].r;
        if (els[j].a.b || els[j].a.c) continue;
        const area =
          Math.max(0, Math.min(r.right, w.right) - Math.max(r.left, w.left)) *
          Math.max(0, Math.min(r.bottom, w.bottom) - Math.max(r.top, w.top));
        const frac = area / Math.min(r.width * r.height, w.width * w.height);
        if (frac > 0.12)
          overlap.push([name, els[j].name, Math.round(frac * 100)]);
      }
    }
    const missing = lab.querySelector(".st-error")?.textContent;
    const bad = /\b(NaN|undefined|Infinity)\b/.test(lab.innerText);
    const strict = lab.querySelector(".st-quick")?.getBoundingClientRect();
    const tiny = box.height < 156 || box.width < 380;
    const metrics = [...lab.querySelectorAll(".st-summary b")].map(
      (e) => e.innerText,
    );
    return {
      id,
      outside,
      overlap,
      missing,
      bad,
      tiny,
      metrics,
      height: Math.round(box.height),
      quick: Math.round(strict?.height || 0),
    };
  }, id);
try {
  const digital = [
    "digital-device",
    "inverter-lab",
    "switching-lab",
    "gate-lab",
    "sequential-lab",
    "dynamic-lab",
    "memory-lab",
    "io-lab",
    "method-lab",
    "digital-project",
  ];
  const list =
    mode === "digital"
      ? digital
      : mode === "analog"
        ? ["op-amp-lab", "stability-lab", "reference-lab"]
        : mode.split(",");
  await page.goto(url + "#" + list[0]);
  await page.keyboard.press("Escape");
  await page.locator(".splash").waitFor({ state: "detached", timeout: 9000 });
  await page.evaluate(() => document.fonts.ready);
  for (const workspace of list) {
    await page
      .locator('[data-workspace="' + workspace + '"]')
      .first()
      .click();
    await page.waitForTimeout(130);
    const ids = await page
      .locator(".studio [data-lesson-id]")
      .evaluateAll((list) => list.map((n) => n.dataset.lessonId));
    assert.ok(ids.length, "missing " + workspace);
    for (const id of ids) {
      await page.locator('[data-lesson-id="' + id + '"]').click();
      await page.locator('.studio[data-lesson="' + id + '"]').waitFor();
      const views = page.locator(".studio .st-figure .st-modes button");
      const n = await views.count();
      for (let k = 0; k < Math.max(n, 1); k++) {
        if (k) await views.nth(k).click();
        await page.waitForTimeout(k ? 30 : 75);
        const result = await examine(id + "-" + k);
        found.push(result);
        if (
          result.outside?.length ||
          result.overlap?.length ||
          result.problem ||
          result.bad ||
          result.tiny ||
          result.missing
        ) {
          issues.push(result);
          console.log(
            result.id,
            "out",
            result.outside?.join("|") || "",
            "overlap",
            JSON.stringify(result.overlap || []).slice(0, 400),
            result.missing || result.problem || "",
          );
        }
        if (!k || issues.at(-1) === result)
          await page.screenshot({ path: resolve(out, result.id + ".png") });
        rendered++;
      }
    }
  }
  console.log({ rendered, flagged: issues.length, errors });
  assert.equal(errors.length, 0, errors.join("\n"));
  assert.ok(
    !issues.some((o) => o.bad || o.problem),
    "invalid numeric labels or diagram",
  );
} finally {
  writeFileSync(resolve(out, "states.json"), JSON.stringify(found, null, 2));
  await browser.close();
}
