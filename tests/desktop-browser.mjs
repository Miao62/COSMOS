// Pass the path of the unpacked Windows COSMOS.exe. This test never connects
// to a user's running profile and closes only the application started here.
import { _electron as electron } from "playwright-core";
import assert from "node:assert/strict";
import { mkdir, mkdtemp } from "node:fs/promises";
import { resolve } from "node:path";
const dir = resolve(process.env.COSMOS_QA_DIR ?? "test-results", "desktop");
await mkdir(dir, { recursive: true });
const profile = await mkdtemp(resolve(dir, "qa-profile-"));
const executablePath = resolve(
  process.argv[2] ?? "release/win-unpacked/COSMOS.exe",
);
const args = ["--user-data-dir=" + profile, "--headless"];
const app = await electron.launch({ executablePath, args, timeout: 20000 });
let page;
const issues = [];
try {
  page = await app.firstWindow({ timeout: 14000 });
  page.setDefaultTimeout(5400);
  page.on("pageerror", (e) => issues.push(e.message));
  page.on("requestfailed", (r) => issues.push(r.url().slice(0, 100)));
  const el = (s) => page.locator(s).first();
  const click = async (s) => el(s).click();
  const shot = async (n) => {
    await page.waitForTimeout(260);
    await page.screenshot({ path: resolve(dir, n + ".png") });
  };
  const { packaged, userData } = await app.evaluate(({ app }) => ({
    packaged: app.isPackaged,
    userData: app.getPath("userData"),
  }));
  assert.equal(packaged, true);
  assert.equal(userData.toLowerCase(), profile.toLowerCase());
  await el(".desktop-titlebar").waitFor();
  await page.keyboard.press("Escape");
  await el(".splash").waitFor({ state: "detached", timeout: 9500 });
  assert.match(page.url(), /^file:.*app\.asar\/dist\/index\.html/);
  assert.equal(await page.locator(".window-controls button").count(), 3);
  assert.equal(
    await page.evaluate(() => window.cosmosDesktop.platform),
    "win32",
  );
  assert.equal(await page.evaluate(() => typeof window.require), "undefined");
  const resize = async (w, h) => {
    await app.evaluate(
      ({ BrowserWindow }, [w, h]) =>
        BrowserWindow.getAllWindows()[0].setContentSize(w, h),
      [w, h],
    );
    await page.waitForTimeout(330);
    const info = await page.evaluate(() => {
      const handles = Array.from(
        document.querySelectorAll(
          ".window-controls button,.section-select button,.all-labs",
        ),
      );
      return {
        w: innerWidth,
        h: innerHeight,
        overflow: document.documentElement.scrollWidth > innerWidth + 1,
        hidden: handles
          .filter((b) => {
            const r = b.getBoundingClientRect();
            return (
              r.width < 8 ||
              r.right > innerWidth + 1 ||
              r.left < 0 ||
              !b.contains(
                document.elementFromPoint(
                  r.x + r.width / 2,
                  r.y + r.height / 2,
                ),
              )
            );
          })
          .map((b) => b.title || b.textContent),
      };
    });
    console.log("window", JSON.stringify(info));
    assert.ok(Math.abs(info.w - w) < 3 && Math.abs(info.h - h) < 3);
    assert.equal(info.overflow, false);
    assert.deepEqual(info.hidden, []);
  };
  const tab = async (id) => {
    await click('[data-workspace="' + id + '"]');
    await el('[aria-current=page][data-workspace="' + id + '"]').waitFor();
    await page.waitForTimeout(165);
  };
  const lesson = async (id) => {
    await click('[data-lesson-id="' + id + '"]');
    await el('.studio[data-lesson="' + id + '"]').waitFor();
  };
  const checkSplit = async (name) => {
    const handle = el(".scope-grip");
    await handle.waitFor({ state: "visible" });
    const layout = await el(".scope-split").evaluate((host) => {
      const size = (s) => host.querySelector(s)?.getBoundingClientRect().height;
      return {
        sizing: host.dataset.sizing,
        circuit: size(".st-svg-wrap"),
        plot: size(".st-plot-box"),
        excess:
          host.closest(".st-main").scrollHeight -
          host.closest(".st-main").clientHeight,
      };
    });
    console.log("scope", name, JSON.stringify(layout));
    assert.equal(layout.sizing, "自动");
    assert.ok(layout.plot > 76 && layout.circuit > 85 && layout.excess < 2);
    const start = +(await handle.getAttribute("aria-valuenow"));
    const room = +(await handle.getAttribute("aria-valuemax")) - start;
    const rect = await handle.boundingBox();
    await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
    await page.mouse.down();
    await page.mouse.move(
      rect.x + rect.width / 2,
      rect.y + rect.height / 2 + (room >= 15 ? -23 : 23),
      { steps: 6 },
    );
    await page.mouse.up();
    await page.waitForTimeout(140);
    assert.notEqual(+(await handle.getAttribute("aria-valuenow")), start);
    await click(".scope-auto");
    await page.waitForTimeout(140);
    assert.equal(+(await handle.getAttribute("aria-valuenow")), start);
  };
  await resize(1380, 860);
  await tab("digital-project");
  await lesson("path");
  await el(".st-summary")
    .getByText(/339\.6/)
    .first()
    .waitFor();
  await page
    .getByRole("button", { name: "k = 2", exact: true })
    .first()
    .click();
  await page
    .getByRole("button", { name: "推导与解释", exact: true })
    .first()
    .click();
  await el(".st-steps .st-change").waitFor();
  assert.match(await el(".st-change").innerText(), /两节点能量/);
  assert.match(await el(".st-change").innerText(), /-110\.9 ps/);
  assert.equal(
    await el(".st-change small").evaluate(
      (node) => getComputedStyle(node).animationName,
    ),
    "none",
  );
  await shot("path");
  await page.keyboard.press("Escape");
  await click('.section-select button[aria-label="模拟 CMOS"]');
  await tab("op-amp-lab");
  await lesson("ota-chain");
  await page
    .getByRole("button", { name: "半 μ · 恒 gm", exact: true })
    .first()
    .click();
  assert.match(await el(".st-summary").innerText(), /5000/);
  await shot("ota");
  await resize(940, 620);
  await tab("stability-lab");
  await lesson("st-miller");
  await checkSplit("Miller");
  await shot("minimum");
  await click('.section-select button[aria-label="数字 CMOS"]');
  await el('.studio[data-lesson="path"]').waitFor();
  assert.match(await el(".st-summary").innerText(), /228\.7/);
  await checkSplit("digital path");
  await tab("memory-lab");
  await lesson("sram");
  await click("[data-start=ax]");
  await el(".st-plane-info").waitFor();
  await checkSplit("SRAM");
  await shot("sram-minimum");
  await click('button[title="展开曲线"]');
  await el(".st-left").waitFor({ state: "hidden" });
  await shot("sram-plot");
  await page.keyboard.press("Escape");
  await el(".scope-grip").waitFor();
  await page.keyboard.press("Control+k");
  await el(".catalog-find input").fill("带隙");
  await el(".catalog-find input").press("Enter");
  await el('[data-workspace="reference-lab"][aria-current=page]').waitFor();
  await checkSplit("bandgap");
  await shot("reference");
  await resize(1220, 754);
  await click(".st-joint");
  await el('.studio[data-lesson="ota-chain"] .st-plot-box').waitFor();
  await checkSplit("shared OTA");
  await el('.studio[data-lesson="ota-chain"]').waitFor();
  assert.match(await el(".st-summary").innerText(), /5000/);
  assert.deepEqual(issues, []);
  console.log(
    "PASS packaged desktop, isolated profile, title bar, retained edits, search, shared OTA",
  );
} catch (e) {
  if (page && !page.isClosed())
    await page
      .screenshot({ path: resolve(dir, "failure.png") })
      .catch(() => {});
  console.error("Windows", issues);
  throw e;
} finally {
  await app.close();
}
