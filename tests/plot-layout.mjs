// Inspect every lower chart at desk, compact-window and narrow browser sizes.
// Use the production file so text metrics and resize timing match the shipped UI.
import { chromium } from "playwright-core";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const dir = resolve(process.env.COSMOS_QA_DIR ?? "test-results", "geometry");
mkdirSync(dir, { recursive: true });
const file = "charts";
const sizes = [
  [1366, 768],
  [950, 625],
  [390, 800],
];
const url = (
  process.argv[2] ?? pathToFileURL(resolve("dist/COSMOS.html")).href
).split("#")[0];
const browser = await chromium.launch({
  executablePath:
    process.env.COSMOS_BROWSER ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
});
try {
  const page = await browser.newPage({
    viewport: { width: sizes[0][0], height: sizes[0][1] },
    reducedMotion: "reduce",
  });
  const click = async (s) => page.locator(s).first().click();
  const issues = [];
  page.on("pageerror", (e) => issues.push(e.message));
  await page.goto(url + "#digital-device");
  await page.keyboard.press("Escape");
  await page.locator(".splash").waitFor({ state: "detached", timeout: 12000 });
  await page.locator("[data-lesson-id]").first().waitFor();
  const paths = [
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
    "op-amp-lab",
    "stability-lab",
    "reference-lab",
  ];
  const E = [];
  page.setDefaultTimeout(6000);
  for (const ws of paths) {
    if (ws === "op-amp-lab")
      await click('.section-select button[aria-label="模拟 CMOS"]');
    await click('[data-workspace="' + ws + '"]');
    const ids = await page
      .locator("[data-lesson-id]")
      .evaluateAll((a) => a.map((t) => t.dataset.lessonId));
    for (const id of ids) {
      await click('[data-lesson-id="' + id + '"]');
      await page.locator('.studio[data-lesson="' + id + '"]').waitFor();
      const tabs = await page
        .locator("[data-graph]")
        .evaluateAll((a) => a.map((t) => t.dataset.graph));
      for (const tab of tabs) {
        await page
          .locator('[data-graph="' + tab + '"]')
          .click({ timeout: 4000 });
        for (const [width, height] of sizes) {
          await page.setViewportSize({ width, height });
          const v = await page.evaluate(async () => {
            await new Promise((r) =>
              requestAnimationFrame(() =>
                requestAnimationFrame(() => requestAnimationFrame(r)),
              ),
            );
            const get = (s) => document.querySelector(s);
            const delta = (s, axis = "Width") => {
              const el = get(s);
              return el ? el["scroll" + axis] - el["client" + axis] : 0;
            };
            const el = get(".st-svg-wrap"),
              plot = get(".st-plot-box"),
              chart = get(".st-chart"),
              st = get(".st-main"),
              svg = get(".st-plot-box svg");
            const rect = svg?.getBoundingClientRect(),
              els = svg
                ? [...svg.querySelectorAll("text")]
                    .filter(
                      (t) =>
                        t.getBoundingClientRect().width &&
                        getComputedStyle(t).visibility !== "hidden" &&
                        t.textContent.trim(),
                    )
                    .map((t) => ({
                      v: t.textContent,
                      b: t.getBoundingClientRect(),
                    }))
                : [];
            let clip = [],
              cross = [];
            for (let i = 0; i < els.length; i++) {
              const { b, v } = els[i];
              if (
                b.x < rect.x - 1 ||
                b.y < rect.y - 1 ||
                b.right > rect.right + 1 ||
                b.bottom > rect.bottom + 1
              )
                clip.push(v);
              for (const o of els.slice(i + 1)) {
                const dx =
                    Math.min(b.right, o.b.right) - Math.max(b.left, o.b.left),
                  dy =
                    Math.min(b.bottom, o.b.bottom) - Math.max(b.top, o.b.top);
                if (
                  dx > 2.1 &&
                  dy > 2.1 &&
                  dx * dy >
                    Math.min(b.width * b.height, o.b.width * o.b.height) * 0.1
                )
                  cross.push(v + "/" + o.v);
              }
            }
            const active = get("[data-graph][aria-pressed=true]");
            const strip = get(".st-chart .st-modes");
            const activeCut = active
              ? Math.max(
                  0,
                  active.getBoundingClientRect().right -
                    strip.getBoundingClientRect().right,
                  strip.getBoundingClientRect().left -
                    active.getBoundingClientRect().left,
                )
              : 0;
            const viewBox = svg?.viewBox.baseVal;
            return {
              clip,
              cross,
              w: el?.clientWidth,
              h: el?.clientHeight,
              plot: plot?.clientHeight,
              region: chart?.clientHeight,
              spill: delta(".st-chart", "Height"),
              cms: delta(".st-main", "Height"),
              qw: get(".st-quick")?.clientHeight,
              toolbar: delta(".st-chart .st-modes"),
              picker: !!get(".st-chart .st-pick"),
              activeCut,
              cmode: delta(".st-figure .st-modes"),
              legend: delta(".st-legend>div"),
              x: delta(".st-main"),
              cw: delta(".st-chart"),
              f: delta(".st-expression"),
              err: get(".st-error")?.innerText,
              svgs: Math.round(get(".st-schematic")?.getScreenCTM().a * 100),
              diff: svg
                ? [
                    Math.abs(viewBox.width - rect.width),
                    Math.abs(viewBox.height - rect.height),
                  ]
                : null,
            };
          });
          E.push({ ws, id, tab, width, height, ...v });
        }
      }
    }
    writeFileSync(resolve(dir, file + ".json"), JSON.stringify(E));
  }

  const bad = E.filter(
    (t) =>
      t.clip.length ||
      t.cross.length ||
      t.activeCut > 1 ||
      t.spill > 1 ||
      t.cw > 1 ||
      t.x > 1 ||
      t.err ||
      (t.toolbar > 2 && !t.picker) ||
      (t.plot !== undefined && t.plot < 77),
  );
  const count = new Set(E.map((t) => t.id));
  assert.ok(count.size >= 88, "Incomplete lesson set " + count.size);
  assert.deepEqual(issues, []);
  assert.ok(!bad.length, JSON.stringify(bad.slice(0, 8)));
  console.log(
    "PASS",
    count.size,
    "lessons",
    E.length / sizes.length,
    "charts at",
    sizes.length,
    "sizes",
    E.length,
    "measurements",
  );
} finally {
  await browser.close();
}
