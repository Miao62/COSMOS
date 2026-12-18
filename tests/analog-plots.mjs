// Enumerate every default chart and legend. Programmatic tab switching keeps
// the geometry pass fast. The separate interaction test uses native input.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";
const out = process.env.COSMOS_QA_DIR || "test-results";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.COSMOS_BROWSER ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
const page = await browser.newPage({
  viewport: {
    width: Number(process.env.COSMOS_TEST_WIDTH) || 940,
    height: Number(process.env.COSMOS_TEST_HEIGHT) || 620,
  },
  reducedMotion: "reduce",
});
const errors = [];
page.setDefaultTimeout(6000);
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});

const click = (selector) => page.locator(selector).first().click();
try {
  await page.goto(
    (process.argv[2] ?? pathToFileURL(resolve("dist/COSMOS.html")).href).split(
      "#",
    )[0] + "#differential-lab",
  );
  await page.locator(".experiment-bar:visible").waitFor();
  await page.keyboard.press("Escape");
  await page.locator(".splash").waitFor({ state: "detached" });
  const labs = [
    "differential-lab",
    "current-mirror-lab",
    "frequency-lab",
    "noise-lab",
    "feedback-lab",
  ];
  const chapters = [
    "differential",
    "current-mirror",
    "frequency",
    "noise",
    "feedback",
  ];
  const pickLab = (i) =>
    i === 0
      ? ".differential-lab:not(.mirror-lab):visible"
      : i === 1
        ? ".mirror-lab:visible"
        : ".sp-lab[data-chapter=" + chapters[i] + "]:visible";
  const delay = () =>
    page.evaluate(
      () =>
        new Promise((go) =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() => requestAnimationFrame(go)),
          ),
        ),
    );

  const issue = [];
  const sceneKey = (i) =>
    ["data-experiment", "data-mirror", "data-scene"][Math.min(i, 2)];
  const checks = async (i, lab, id) => {
    const inLab = (s) => lab.locator(s);
    const tabSelector =
      i < 2
        ? ".dx-tabs>div:first-child>button"
        : ".sp-chart>.sp-bar .sp-buttons button";
    const tabs = await inLab(tabSelector).allTextContents();
    const range = async () =>
      lab.evaluate((l) => {
        const g = l.querySelector(".dx-graph,.sp-scope");
        if (!g) return;
        const svg = g.querySelector("svg");
        const s = svg.getBoundingClientRect();
        const panel = [...g.querySelectorAll("[data-y-min]")].map((t) => [
          t.dataset.yMin,
          t.dataset.yMax,
        ]);
        const lines = [...g.querySelectorAll("[data-curve-line]")].map(
          (t) => t.dataset.curveLine,
        );
        const legend = [...g.querySelectorAll("[data-curve]")].map(
          (t) => t.dataset.curve,
        );
        const active = g.querySelector("[data-curve][aria-pressed=true]")
          ?.dataset.curve;
        const off = [...g.querySelectorAll("svg text")]
          .filter((t) => {
            const b = t.getBoundingClientRect();
            return (
              b.height > 0 &&
              (b.left < s.left - 2 ||
                b.right > s.right + 2 ||
                b.top < s.top - 2 ||
                b.bottom > s.bottom + 2)
            );
          })
          .map((t) => t.textContent);
        const bad =
          /NaN|Infinity|undefined/.test(svg.innerHTML) ||
          s.height < 48 ||
          s.width < 220;
        const heads = [...g.querySelectorAll("svg text")]
          .map((t) => [t.textContent, t.getBoundingClientRect()])
          .filter((t) => t[1].width > 3);
        const collision = [];
        for (let a = 0; a < heads.length - 1; a++)
          for (let b = a + 1; b < heads.length; b++) {
            const A = heads[a][1],
              B = heads[b][1];
            if (
              Math.min(A.right, B.right) - Math.max(A.left, B.left) > 2 &&
              Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top) > 3
            )
              collision.push([heads[a][0], heads[b][0]]);
          }
        return {
          legend,
          lines,
          active,
          panel,
          bad,
          off,
          collision,
          size: [s.width, s.height],
        };
      });
    for (const [t, label] of tabs.entries()) {
      const btn = inLab(tabSelector).nth(t);
      await btn.evaluate((b) => b.click());
      await delay();
      const before = await range();
      if (!before) {
        if (i < 2) {
          const overflow = await lab.evaluate((root) => {
            const tables = root.querySelectorAll(
              ".dx-dock .dx-heat,.dx-dock .dx-table",
            );
            return Array.from(tables, (n) => [
              n.scrollHeight - n.clientHeight,
              n.scrollWidth - n.clientWidth,
            ]);
          });
          if (overflow.length) stats.tables++;
          if (overflow.some(([dy, dx]) => dx > 3 || dy > 3))
            issue.push([id, label, "table", overflow]);
        }
        continue;
      }
      stats.graphs++;
      const check = (g, when) => {
        if (g.bad || g.off.length || g.collision.length)
          issue.push([
            id,
            label,
            when,
            { off: g.off, coll: g.collision, size: g.size, bad: g.bad },
          ]);
      };
      check(before, "all");
      for (const [j, value] of before.legend.entries()) {
        stats.buttons++;
        await inLab("[data-curve]")
          .nth(j)
          .evaluate((b) => b.click());
        await delay();
        const after = await range();
        check(after, j);
        if (
          after.active !== value ||
          after.lines.some((n) => n !== value) ||
          after.lines.length > 2
        )
          issue.push([id, label, "wrong", j, after.active, after.lines]);
      }
      if (before.legend.length) {
        const all = inLab("[data-show-all]");
        if (!(await all.count())) {
          issue.push([id, label, "no restore"]);
          continue;
        }
        await all.evaluate((b) => b.click());
        await delay();
        const reset = await range();
        if (
          reset.active ||
          JSON.stringify([before.lines, before.panel]) !==
            JSON.stringify([reset.lines, reset.panel])
        )
          issue.push([id, label, "not restored"]);
      }
    }
  };
  const stats = { graphs: 0, buttons: 0, tables: 0 };

  for (const [i, name] of labs.entries()) {
    if (i !== 0) await click('[data-workspace="' + name + '"]');
    const lab = page.locator(pickLab(i)).first();
    await lab.waitFor({ timeout: 7000 });
    const attr = sceneKey(i);
    const ids = await lab
      .locator("[" + attr + "]")
      .evaluateAll((ls, a) => ls.map((t) => t.getAttribute(a)), attr);
    for (const id of ids) {
      await lab
        .locator("[" + attr + '="' + id + '"]')
        .evaluate((b) => b.click());
      await delay();
      await checks(i, lab, id);
    }
  }
  const result = { stats, issue };

  writeFileSync(
    resolve(out, "checked-plots.json"),
    JSON.stringify(result, null, 2),
  );
  assert.ok(
    stats.graphs >= 185 && stats.buttons >= 350,
    "unexpected drop in chart coverage",
  );
  assert.deepEqual(issue, []);
  assert.deepEqual(errors, []);
  console.log(
    "PASS",
    stats.graphs,
    "graphs,",
    stats.tables,
    "table views and",
    stats.buttons,
    "legend choices · finite SVG, bounds, labels, isolation and restored scales",
  );
} finally {
  await browser.close();
}
