import { chromium } from "playwright-core";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { writeFileSync } from "node:fs";
const [file = "dist/COSMOS.html", width = "1920", runs = "3", name = "perf"] =
  process.argv.slice(2);
const browser = await chromium.launch({
  executablePath:
    process.env.COSMOS_BROWSER ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
});
const rows = [];
try {
  const page = await browser.newPage({
    viewport: { width: +width, height: Math.round((width * 9) / 16) },
    reducedMotion: "no-preference",
  });
  await page.goto(pathToFileURL(resolve(file)).href);
  await page.keyboard.press("Escape");
  await page.locator(".splash").waitFor({ state: "detached", timeout: 6000 });
  for (let n = 0; n < +runs; n++) {
    const stats = await page.evaluate(
      () =>
        new Promise((done, fail) => {
          const timer = setTimeout(() => fail(Error("Replay timeout")), 7000);
          document.querySelector(".brand").click();
          let first,
            prev,
            writes = 0;
          const times = [];
          const obs = new MutationObserver((items) => (writes += items.length));
          function tick(now) {
            if (!first) first = now;
            const elapsed = now - first;
            if (elapsed >= 2960 && prev - first < 3650) {
              if (!times.length && document.querySelector(".splash"))
                obs.observe(document.querySelector(".splash"), {
                  subtree: true,
                  attributes: true,
                });
              times.push(+(now - prev).toFixed(2));
            }
            prev = now;
            if (elapsed < 3650) requestAnimationFrame(tick);
            else {
              clearTimeout(timer);
              obs.disconnect();
              const sorted = times.slice().sort((a, b) => a - b);
              done({
                frames: times.length,
                over25: times.filter((v) => v > 25).length,
                p95: sorted[Math.ceil(0.95 * times.length) - 1],
                longest: sorted.at(-1),
                writes,
                times,
              });
            }
          }
          requestAnimationFrame(tick);
        }),
    );
    rows.push(stats);
    const { times, ...summary } = stats;
    console.log(summary);
    await page.locator(".splash").waitFor({ state: "detached", timeout: 6000 });
  }
  if (process.env.COSMOS_QA_DIR)
    writeFileSync(
      resolve(process.env.COSMOS_QA_DIR, name + ".json"),
      JSON.stringify({ width, rows }, null, 2),
    );
} finally {
  await browser.close();
}
