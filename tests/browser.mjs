import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
const out = resolve(process.env.COSMOS_QA_DIR ?? "test-results");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath:
    process.env.COSMOS_BROWSER ??
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 920 },
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
const button = (name) => page.getByRole("button", { name, exact: true });
const check = async (name, fn) => {
  await fn();
  console.log("PASS " + name);
};
const value = () => page.locator("[data-readout]").textContent();
const choose = async (name) => {
  await page.locator('[data-preset="' + name + '"]').click();
  await page.waitForTimeout(420);
};
const write = async (s) => {
  await page.locator(".math").click();
  await page.getByRole("textbox", { name: "Boolean expression" }).fill(s);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(430);
};
try {
  await page.goto(process.argv[2] ?? "http://127.0.0.1:1420/");
  await check(
    "Genesis expansion, timeline completion, replay, skip and fast-start",
    async () => {
      await page.locator(".genesis-name.expanded").waitFor();
      assert.equal(await page.locator(".root-letter").count(), 4);
      assert.equal(
        await page.locator(".root-letter").last().textContent(),
        "MOS",
      );
      await page
        .locator(".splash")
        .waitFor({ state: "detached", timeout: 7000 });
      await button("COSMOS").click();
      await page.getByRole("checkbox").check();
      await page.keyboard.press("Escape");
      await page.reload();
      await page.locator("h1").waitFor();
      assert.equal(await page.locator(".splash").count(), 0);
    },
  );
  await check(
    "Initial AOI21, inputs, truth-table selection and static view",
    async () => {
      assert.equal(await value(), "1");
      assert.equal(await page.locator(".circuit-view [data-fet]").count(), 6);
      await page.screenshot({ path: resolve(out, "workbench.png") });
      await page.getByRole("switch", { name: "Toggle C" }).click();
      assert.equal(await value(), "0");
      await page.getByLabel("Input vector 000").click();
      assert.equal(await value(), "1");
      await page.keyboard.press("Space");
      assert.equal(await page.locator(".travel").count(), 0);
      await button("FLOW Live").click();
    },
  );
  await check("Camera zoom, pan and fit", async () => {
    await button("Zoom in").click();
    assert.match(await page.locator(".zoom-value").textContent(), /125/);
    await button("Pan tool").click();
    const svg = page.locator(".circuit-view"),
      g = svg.locator(":scope > g"),
      before = await g.getAttribute("transform"),
      box = await svg.boundingBox();
    const x = box.x + 50,
      y = box.y + 50;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 48, y + 34);
    await page.mouse.up();
    assert.notEqual(await g.getAttribute("transform"), before);
    await button("Fit to view").click();
    assert.equal(await page.locator(".zoom-value").textContent(), "100%");
    await button("Select tool").click();
  });
  await check(
    "Syntax error, factorization, polarity and physical stage accounting",
    async () => {
      await page.locator(".math").click();
      await page.getByRole("textbox").fill("A+");
      assert.match(await page.getByRole("alert").textContent(), /column 3/);
      await page.keyboard.press("Escape");
      await write("~(AC+AD+BC+BD)");
      assert.equal(await page.locator(".circuit-view [data-fet]").count(), 16);
      await button("Factored").click();
      await page.waitForTimeout(450);
      assert.equal(await page.locator(".circuit-view [data-fet]").count(), 8);
      await choose("AND2");
      await page.locator('[data-output="Y_int"]').waitFor();
      await button("Dual-Rail").click();
      await page.waitForTimeout(430);
      assert.equal(await page.locator('[data-output="Y_int"]').count(), 0);
    },
  );
  await check(
    "Dual network preview from palette and retained drop",
    async () => {
      await choose("AOI21");
      const b = await page.locator('[data-fet="core/pdn/C#0"]').boundingBox();
      const dt = await page.evaluateHandle(() => new DataTransfer());
      await button("Drag transistor").dispatchEvent("dragstart", {
        dataTransfer: dt,
      });
      const args = {
        dataTransfer: dt,
        clientX: b.x + b.width * 0.9,
        clientY: b.y + b.height * 0.5,
      };
      await page.locator(".circuit-view").dispatchEvent("dragover", args);
      await page
        .locator(".canvas-caption")
        .filter({ hasText: "Topology preview" })
        .waitFor();
      assert.equal(await page.locator(".circuit-view .diagram").count(), 2);
      await page.locator(".circuit-view").dispatchEvent("drop", args);
      await page.waitForTimeout(430);
      assert.equal(await page.locator(".circuit-view [data-fet]").count(), 8);
    },
  );
  await check(
    "Repeated insertions keep unique IDs through undo and redo",
    async () => {
      await button("Drag transistor").click();
      await page.waitForTimeout(440);
      const ids = await page
        .locator(".circuit-view [data-fet]")
        .evaluateAll((els) => els.map((el) => el.dataset.fet));
      assert.equal(new Set(ids).size, ids.length);
      assert.equal(ids.length, 10);
      await button("Undo").click();
      await page.waitForTimeout(440);
      assert.equal(await page.locator(".circuit-view [data-fet]").count(), 8);
      await button("Redo").click();
      await page.waitForTimeout(440);
      assert.equal(await page.locator(".circuit-view [data-fet]").count(), 10);
    },
  );
  await check(
    "Device move, parent selection, reverse synthesis and keyboard growth",
    async () => {
      await choose("AOI21");
      const source = page.locator('[data-fet="core/pdn/B#0"]'),
        target = page.locator('[data-fet="core/pdn/C#0"]');
      const a = await source.boundingBox(),
        b = await target.boundingBox();
      await page.mouse.move(a.x + a.width * 0.65, a.y + a.height * 0.5);
      await page.mouse.down();
      await page.mouse.move(b.x + b.width * 0.85, b.y + b.height * 0.5, {
        steps: 10,
      });
      await page.mouse.up();
      await page.waitForTimeout(450);
      assert.equal(await page.locator("h1").textContent(), "Custom");
      assert.equal(await page.locator(".circuit-view [data-fet]").count(), 6);
      assert.ok(
        (await page.locator(".math").getAttribute("title")).includes(
          "A + C + B",
        ),
      );
      await target.click();
      await page.keyboard.press("Tab");
      await page.keyboard.press("s");
      await page.waitForTimeout(440);
      assert.equal(await page.locator(".circuit-view [data-fet]").count(), 8);
      await page.keyboard.press("Control+z");
    },
  );
  await check(
    "Formula occurrence hover selects only its dual transistor pair",
    async () => {
      await write("~(AB+AC)");
      const source = page
        .locator(".math .subexpr")
        .filter({ hasText: /^A$/ })
        .last();
      await source.hover();
      const tinted = page.locator(
        '.circuit-view [data-fet] rect[fill="#162437"]',
      );
      assert.equal(await tinted.count(), 2);
      await button("Factored").click();
      assert.ok(
        (await page.locator(".math").getAttribute("title")).includes(
          "A · (B + C)",
        ),
      );
      await page.mouse.move(1, 1);
    },
  );
  await check(
    "Decoupled high-Z and contention, undo, redo and relock",
    async () => {
      await choose("INV");
      await button("Dual Lock").click();
      const fet = page.locator('[data-fet="core/pun/A#0"]');
      await fet.click();
      await page.keyboard.press("Delete");
      assert.equal(await value(), "Z");
      await page.keyboard.press("Control+z");
      assert.equal(await value(), "1");
      await page.keyboard.press("Control+Shift+z");
      assert.equal(await value(), "Z");
      await page.keyboard.press("Control+z");
      await page.waitForTimeout(440);
      await fet.click();
      await page.keyboard.press("!");
      await page.getByRole("switch", { name: "Toggle A" }).click();
      assert.equal(await value(), "X");
      await button("Decoupled").click();
      assert.equal(await value(), "0");
    },
  );
  await check("Direct preset selection and file-free workspace", async () => {
    await choose("XOR2");
    assert.equal(await page.locator("[data-preset]").count(), 9);
    assert.equal(await page.locator("input[type=file]").count(), 0);
    for (const label of ["Save project", "Open project", "Export", "Presets"])
      assert.equal(await button(label).count(), 0);
    const drop = await page.evaluate(() => {
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(new File(["{}"], "test.cosmos"));
      return document.querySelector(".canvas-area").dispatchEvent(
        new DragEvent("drop", {
          dataTransfer,
          bubbles: true,
          cancelable: true,
        }),
      );
    });
    assert.equal(drop, false);
    assert.equal(await page.locator("h1").textContent(), "XOR2");
    assert.equal(await page.locator(".toast").count(), 0);
    assert.equal(await page.locator(".circuit-view [data-fet]").count(), 14);
  });
  await check(
    "Inspector collapse, tree selection, paginated truth table, narrow viewport",
    async () => {
      await button("Collapse inspector").click();
      await button("Open inspector").click();
      await button("SP-Tree").click();
      assert.ok((await page.locator(".tree li").count()) > 0);
      await write("ABCDEFG");
      await page.locator(".pager").getByRole("button").last().click();
      assert.match(await page.locator(".pager").textContent(), /Page 2/);
      await choose("AOI21");
      await page.setViewportSize({ width: 800, height: 600 });
      await page.screenshot({ path: resolve(out, "compact.png") });
      await page.setViewportSize({ width: 390, height: 810 });
      await button("Open inspector").waitFor();
      await button("Open inspector").click();
      await button("Collapse inspector").click();
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        true,
      );
    },
  );
  assert.deepEqual(errors, []);
  console.log("PASS no browser console or runtime errors");
} finally {
  await browser.close();
}
