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
    viewport: { width: 1380, height: 860 },
  }),
  page = await context.newPage(),
  errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
const A = page.locator('[data-device="A"]'),
  B = page.locator('[data-device="B"]');
const button = (n) => page.getByRole("button", { name: n, exact: true }),
  stat = (p, k) => p.getAttribute("data-" + k).then(Number);
const chip = (p, k) => p.locator('.dl-values [data-var="' + k + '"]');
const nearly = (x, y, tol = 0.00001) =>
  assert.ok(
    Math.abs(x - y) <= tol * Math.max(1e-9, Math.abs(y)),
    x + " vs " + y,
  );
async function drag(el, dx, dy) {
  const b = await el.boundingBox();
  assert.ok(b);
  const x = b.x + b.width / 2,
    y = b.y + b.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 12 });
  await page.mouse.up();
}
async function exact(p, k, v) {
  await chip(p, k).dblclick();
  const input = page.getByRole("spinbutton", { name: "精确数值" });
  await input.fill(String(v));
  await input.press("Enter");
  await input.waitFor({ state: "detached" });
}
async function check(n, fn) {
  await fn();
  console.log("PASS " + n);
}
const demos = (d) => page.locator('[data-demo="' + d + '"]');
async function allVisible() {
  assert.equal(
    await page.evaluate(
      () =>
        document.documentElement.scrollHeight <= innerHeight &&
        document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  for (const el of await page
    .locator(
      ".dl-library button,.dl-footer button,.dl-view-switch button,.dl-pane .dl-values [data-var],.dl-metrics button,.dl-physical [data-handle],.dl-equation",
    )
    .all()) {
    const b = await el.boundingBox();
    assert.ok(
      b &&
        b.x >= -1 &&
        b.y >= 0 &&
        b.x + b.width <= 1381 &&
        b.y + b.height <= 861,
      "clipped control",
    );
  }
  const b = await page.locator(".dl-stage").boundingBox();
  assert.ok(b.height / 860 > 0.8, "canvas area");
  for (const figure of await page.locator(".dl-figure").all()) {
    const rect = await figure.boundingBox();
    assert.ok(rect.width > 480 && rect.height > 380, "usable device drawing");
  }
}
try {
  await page.addInitScript(() => {
    try {
      localStorage.setItem("cosmos.fast", "1");
    } catch {}
  });
  await page.goto(process.argv[2] ?? "http://127.0.0.1:1420/#device-lab");
  if (!(await A.isVisible())) await button("Device Lab").click();
  await A.waitFor();
  await check(
    "1380×860 single-screen structure, scannable terms, no charts",
    async () => {
      await allVisible();
      assert.equal(await A.locator("table,canvas").count(), 0);
      assert.equal(await A.locator(".dl-metrics button").count(), 4);
      assert.equal(await A.getAttribute("data-region"), "saturation");
      await page.screenshot({ path: resolve(out, "device-lab.png") });
    },
  );
  await check(
    "Sidebar sliders, keyboard precision, polarity, and reset",
    async () => {
      const gate = A.locator(".dl-dial[data-key=gate] input");
      await gate.press("ArrowRight");
      nearly(
        Number(await chip(A, "gate").getAttribute("aria-valuenow")),
        0.905,
      );
      await gate.press("Enter");
      const entry = page.getByRole("spinbutton", { name: "精确数值" });
      await entry.fill("1.12", { timeout: 3000 });
      await entry.press("Enter");
      nearly(Number(await gate.inputValue()), 1.12);
      await button("PMOS").click();
      assert.ok((await stat(A, "id")) < 0);
      assert.ok(
        !(
          await A.locator(
            ".dl-equation:not([aria-hidden]) .dl-answer",
          ).textContent()
        ).includes("-"),
      );
      await button("锁定 Iᴅ").click();
      assert.ok(await A.locator(".dl-dial[data-key=width] input").isDisabled());
      const locked = await stat(A, "id");
      await gate.press("ArrowLeft");
      nearly(await stat(A, "id"), locked);
      await button("重置实验").click();
      nearly(Number(await gate.inputValue()), 0.9);
      await gate.click({ position: { x: 15, y: 12 } });
      assert.equal(await A.getAttribute("data-region"), "cutoff");
      await button("重置实验").click();
    },
  );
  await check(
    "Bidirectional highlights, geometry handles, cutoff/triode/saturation",
    async () => {
      await A.locator(".dl-equation [data-var=length]").hover();
      assert.equal(
        await A.locator("[data-feature=length]").getAttribute("data-lit"),
        "true",
      );
      await A.locator("[data-feature=width] text").first().hover();
      assert.equal(await chip(A, "width").getAttribute("data-focus"), "true");
      const h = (k) => A.locator('[data-handle="' + k + '"]');
      await drag(h("gate"), 0, 115);
      assert.equal(await A.getAttribute("data-region"), "cutoff");
      assert.equal(await A.locator("[data-feature=channel]").count(), 0);
      await drag(h("gate"), 0, -116);
      await drag(h("drain"), 0, 133);
      assert.equal(await A.getAttribute("data-region"), "triode");
      await exact(A, "drain", 0);
      nearly(
        Number(await A.locator(".dl-physical").getAttribute("data-channel")),
        Number(
          await A.locator(".dl-physical").getAttribute("data-channel-drain"),
        ),
      );
      await exact(A, "drain", 1.25);
      assert.equal(await A.getAttribute("data-region"), "saturation");
      const id = await stat(A, "id");
      await drag(h("width"), 30, -15);
      assert.ok((await stat(A, "id")) > id);
      const length = Number(
        await chip(A, "length").getAttribute("aria-valuenow"),
      );
      await drag(h("length"), 25, 0);
      assert.ok(
        Number(await chip(A, "length").getAttribute("aria-valuenow")) > length,
      );
      const th = Number(
        await chip(A, "threshold").getAttribute("aria-valuenow"),
      );
      await drag(h("body"), 0, 70);
      assert.ok(
        Number(await chip(A, "threshold").getAttribute("aria-valuenow")) > th,
      );
    },
  );
  await check(
    "Equation scrubbing, precise threshold entry, model switches and process constants",
    async () => {
      const before = await stat(A, "id");
      await drag(A.locator(".dl-equation [data-var=gate]").first(), 24, 0);
      assert.ok((await stat(A, "id")) > before);
      await exact(A, "threshold", 0.51);
      nearly(
        Number(await chip(A, "threshold").getAttribute("aria-valuenow")),
        0.51,
      );
      await page.getByRole("switch", { name: "λ 沟道调制" }).click();
      await A.locator(".dl-clm").waitFor({ state: "detached" });
      assert.equal(await A.locator(".dl-clm").count(), 0);
      assert.equal(await stat(A, "ro"), Infinity);
      await page.getByRole("switch", { name: "γ 体效应" }).click();
      assert.equal(await chip(A, "body").count(), 0);
      await button("工艺常量").click();
      const temp = page.getByRole("spinbutton", { name: "temperature" });
      await temp.fill("335");
      await temp.press("Enter");
      assert.ok(
        (await page.locator(".dl-model").textContent()).includes("335"),
      );
      await button("关闭工艺设置").click();
    },
  );
  await check(
    "Four derived readouts and physical-to-symbol equivalence",
    async () => {
      for (const k of ["id", "gm", "ro", "gain"]) {
        await A.locator('[data-metric="' + k + '"]').click();
        assert.ok(await A.locator(".dl-derived").isVisible());
        assert.ok(await A.locator('[data-probe="' + k + '"]').isVisible());
      }
      const id = await stat(A, "id");
      await button("符号").click();
      assert.ok(await A.locator(".dl-symbol").isVisible());
      nearly(await stat(A, "id"), id);
      await page.screenshot({ path: resolve(out, "device-symbol.png") });
      await button("剖面").click();
    },
  );
  await check(
    "Native palette drop, independent PMOS and NMOS, current lock",
    async () => {
      const stage = page.locator(".dl-stage"),
        box = await stage.boundingBox(),
        idA = await stat(A, "id");
      await page.locator("[data-palette=PMOS]").dragTo(stage, {
        targetPosition: {
          x: Math.round(box.width * 0.78),
          y: Math.round(box.height * 0.58),
        },
      });
      await B.waitFor();
      assert.ok((await stat(B, "id")) < 0);
      await exact(B, "gate", 1.1);
      nearly(await stat(A, "id"), idA);
      await button("锁定 Iᴅ").click();
      const fixed = await stat(B, "id"),
        w = await stat(B, "width");
      await exact(B, "gate", 0.9);
      nearly(await stat(B, "id"), fixed);
      assert.ok((await stat(B, "width")) > w);
      assert.equal(
        await chip(B, "width").getAttribute("aria-disabled"),
        "true",
      );
      await allVisible();
      await button("A · NMOS").click();
      const clm = page.getByRole("switch", { name: "λ 沟道调制" });
      assert.equal(await clm.getAttribute("aria-checked"), "false");
      await button("B · PMOS").click();
      assert.equal(await clm.getAttribute("aria-checked"), "true");
      await clm.click();
      assert.equal(await stat(B, "ro"), Infinity);
      nearly(await stat(A, "id"), idA);
      await button("重置实验").click();
    },
  );
  await check(
    "Guided formation, pinch-off, width doubling, matched-current comparison",
    async () => {
      await demos("formation").click();
      assert.equal(await A.getAttribute("data-region"), "cutoff");
      await page.waitForTimeout(2230);
      nearly(Number(await chip(A, "gate").getAttribute("aria-valuenow")), 0.9);
      await demos("pinch").click();
      assert.equal(await A.getAttribute("data-region"), "triode");
      await page.waitForTimeout(2230);
      assert.equal(await A.getAttribute("data-region"), "saturation");
      nearly(Number(await chip(A, "drain").getAttribute("aria-valuenow")), 1.4);
      const id = await stat(A, "id"),
        gm = await stat(A, "gm"),
        ro = await stat(A, "ro");
      await demos("scaling").click();
      await page.waitForTimeout(2250);
      nearly(await stat(A, "id"), id * 2);
      nearly(await stat(A, "gm"), gm * 2);
      nearly(await stat(A, "ro"), ro / 2);
      await demos("efficiency").click();
      await page.waitForTimeout(980);
      nearly(await stat(A, "id"), await stat(B, "id"));
      await page.waitForTimeout(1250);
      nearly(await stat(A, "id"), await stat(B, "id"));
      nearly(await stat(B, "width"), (await stat(A, "width")) * 4);
      nearly(await stat(B, "gm"), (await stat(A, "gm")) * 2);
      await page.screenshot({ path: resolve(out, "device-compare.png") });
    },
  );
  await check(
    "Drag takes over running animation, page switches preserve both workspaces",
    async () => {
      await demos("pinch").click();
      await page.waitForTimeout(330);
      await drag(B.locator("[data-handle=drain]"), 0, -25);
      const v = await stat(B, "id");
      await page.waitForTimeout(1900);
      nearly(await stat(B, "id"), v);
      assert.equal(await page.locator(".dl-demos .playing").count(), 0);
      await button("数字 CMOS").click();
      await page.getByRole("switch", { name: "Toggle C" }).click();
      const y = await page.locator("[data-readout]").textContent();
      await button("模拟 CMOS").click();
      nearly(await stat(B, "id"), v);
      await button("数字 CMOS").click();
      assert.equal(await page.locator("[data-readout]").textContent(), y);
    },
  );
  assert.deepEqual(errors, []);
  console.log("PASS no runtime or console errors");
} finally {
  await browser.close();
}
