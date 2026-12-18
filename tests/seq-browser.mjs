import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const out = resolve(process.env.COSMOS_QA_DIR ?? "test-results");
await mkdir(out, { recursive: true });
const base =
  process.env.COSMOS_URL ?? pathToFileURL(resolve("dist/COSMOS.html")).href;
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.COSMOS_BROWSER ??
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
const errors = [];
const args = process.argv.slice(2);
const page = await browser.newPage({ viewport: { width: 1450, height: 930 } });
page.setDefaultTimeout(5000);
page.on("pageerror", (error) => errors.push(error.message));
page.on("console", (msg) => {
  if (msg.type() === "error") errors.push(msg.text());
});
const loc = (s) => page.locator(s),
  button = (name) => page.getByRole("button", { name, exact: true }).first();
async function image(name, all = true) {
  await page.mouse.move(2, 2);
  await page.waitForTimeout(100);
  const path = resolve(out, name + ".png");
  if (all) await page.screenshot({ path });
  else await loc(".st-figure").screenshot({ path });
}
async function check(id) {
  const main = loc('main[data-lesson="' + id + '"]');
  await main.waitFor();
  const text = await main.textContent();
  assert.doesNotMatch(text, /NaN|undefined|Infinity|无法求解/, id);
  assert.ok(await main.locator("svg.st-schematic").count(), id);
  const bounds = await main.evaluate((el) => {
    const svg = el.querySelector(".st-schematic");
    const box = svg.getBoundingClientRect();
    const rects = [...svg.querySelectorAll("text")]
      .map((e) => ({ text: e.textContent, r: e.getBoundingClientRect() }))
      .filter((a) => a.text);
    const overlap = [];
    for (const [i, { text, r }] of rects.entries()) {
      if (
        r.left < box.left - 1 ||
        r.right > box.right + 1 ||
        r.top < box.top - 1 ||
        r.bottom > box.bottom + 1
      )
        overlap.push("out: " + text);
      for (const b of rects.slice(i + 1)) {
        const x = Math.min(r.right, b.r.right) - Math.max(r.left, b.r.left),
          y = Math.min(r.bottom, b.r.bottom) - Math.max(r.top, b.r.top);
        if (x > 3 && y > 2) overlap.push(text + " × " + b.text);
      }
    }
    const overflow = [
      ...el.querySelectorAll(
        ".st-main,.st-left,.st-summary,.st-scroll,.st-chart,.st-figure,.st-ctrl,.st-quick,.st-probe,.st-legend",
      ),
    ]
      .filter((node) => node.scrollWidth - node.clientWidth > 2)
      .map((node) => node.className);
    return { overlap, overflow };
  });
  if (bounds.overlap.length || bounds.overflow.length)
    console.log(id, JSON.stringify(bounds));
}
async function open(id) {
  await loc('[data-lesson-id="' + id + '"]').click();
  await check(id);
}
async function knob(k) {
  return loc('[data-param="' + k + '"] .st-value').innerText();
}
async function dragMarker(label, key, pixels) {
  const before = await knob(key);
  const where = await loc(".st-plot-box svg").evaluate((el, name) => {
    const title = [...el.querySelectorAll("title")].find((s) =>
      s.textContent.startsWith(name + " "),
    );
    const p = title?.parentNode.querySelector("path")?.getBoundingClientRect();
    return p ? { x: p.x + p.width / 2, y: p.y + p.height * 0.5 } : null;
  }, label);
  assert.ok(where, "missing marker " + label);
  await page.mouse.move(where.x, where.y);
  await page.mouse.down();
  await page.mouse.move(where.x + pixels, where.y, { steps: 5 });
  await page.mouse.up();
  assert.notEqual(await knob(key), before, "drag " + key);
}
async function sweep(id, k) {
  const before = await knob(k);
  const slider = loc('[data-param="' + k + '"] input[type=range]');
  await slider.focus();
  await slider.press("ArrowRight");
  if (before === (await knob(k))) await slider.press("ArrowLeft");
  assert.notEqual(before, await knob(k), k);
  await check(id);
}
async function clickToggle(k) {
  await loc('[data-param="' + k + '"] [role=switch]').click();
}
async function change(k, index) {
  const root = loc('[data-param="' + k + '"]');
  if (await root.locator("select").count())
    await root.locator("select").selectOption(String(index));
  else await root.locator("button").nth(index).click();
}
async function follow(id, target) {
  await loc('[data-send="' + target + '"]')
    .first()
    .click();
  const confirm = button("复制并查看");
  assert.ok(
    await confirm.isEnabled(),
    "transfer " +
      id +
      " -> " +
      target +
      " " +
      (await loc(".st-transfer").innerText()),
  );
  await confirm.click();
  await check(target);
}
async function interact(id) {
  const snap = async (label) => {
    await check(id);
    await image(id + "-" + label, false);
  };
  const quick = async (text) => {
    await loc(".st-quick")
      .getByRole("button", { name: text, exact: true })
      .click();
    await check(id);
  };
  if (id === "bistable") {
    await sweep(id, "q0");
    await button("撤销").click();
    await button("重做").click();
    await button("复位").click();
    await loc('[data-graph^="相平面"]').click();
    const graph = await loc(".st-plot-box svg").boundingBox();
    await page.mouse.click(
      graph.x + 0.6 * graph.width,
      graph.y + 0.72 * graph.height,
    );
    assert.notEqual(await knob("q0"), "610 mV");
    await image("bistable-xy");
    await button("复位").click();
    await loc('.st-schematic [data-part="I1"]').first().click();
    assert.ok(await button("复制并查看").isEnabled());
    await button("复制并查看").click();
    await check("inverter");
    await page.goto(base + "#sequential-lab");
    await open(id);
  }
  if (id === "seq-sr") {
    await quick("禁态");
    await quick("保持");
    assert.match(await loc(".st-summary").innerText(), /X/);
    await change("kind", 1);
    await snap("nand");
    await change("kind", 2);
    await quick("长透明窗");
    await snap("jk");
  }
  if (id === "seq-latch" || id === "seq-dff") {
    if (id === "seq-latch") {
      for (const [key, value] of [
        ["delay", "100 ps"],
        ["t3", "850 ps"],
      ]) {
        const panel = loc('[data-param="' + key + '"]');
        await panel.locator(".st-value").click();
        const editor = panel.locator("input[type=text]");
        await editor.fill(value);
        await editor.press("Enter");
      }
      await button("推导与解释").click();
      const falling = loc(".st-steps tr").filter({ hasText: /900\s*ps/ });
      assert.match(await falling.innerText(), /D=0\s*@\s*700\s*ps/);
      await image("seq-latch-origin");
      await button("收起").click();
      await button("复位").click();
    }
    await dragMarker("D1", "t1", 59);
    await quick("两路都开");
    await snap("contention");
    await quick("传输延迟");
    await clickToggle("reset");
    await snap("reset");
    if (id === "seq-latch") {
      await change("tri", 1);
      await snap("tri");
    }
  }
  if (id === "timing") {
    await dragMarker("s", "skew", 16);
    await dragMarker("T", "period", 42);
    await dragMarker("T/2", "period", -16);
    await button("复位").click();
    await quick("插入缓冲");
    await button("按最小周期").click();
    assert.match(await loc(".st-summary").innerText(), /10 ps/);
    await loc(".st-save button").nth(1).click();
    await loc(".st-compare").click();
    await button("恢复 A").click();
    assert.match(await loc(".st-summary").innerText(), /20 ps/);
    await button("1 s").click();
    await loc('[data-graph="同沿放大"]').click();
    await image("timing-hold");
    await quick("修复 hold");
    await snap("repaired");
  }
  if (id === "seq-window") {
    await dragMarker("D", "data", -64);
    await dragMarker("建立", "setup", -25);
    await dragMarker("保持", "hold", 24);
    await dragMarker("tₑ", "edge", 20);
  }
  if (id === "seq-schmitt") {
    await quick("上扫 / 下扫");
    await image(id + "-vtc");
    await quick("叠加纹波");
  }
  if (id === "seq-gating") await dragMarker("EN", "en", 140);
  if (id === "seq-borrow") {
    await dragMarker("D₂", "arrival", 66);
    await quick("重叠");
  }
  if (id === "dynamic-pass") {
    await quick("放电");
    await snap("low");
    await quick("U 驱栅");
    await snap("limited");
    await clickToggle("body");
    await snap("body");
    await change("topology", 2);
    await snap("tg");
    await follow(id, "dyn-hold");
    await open(id);
  }
  if (id === "dyn-register") {
    await quick("重叠 100 ps");
    assert.match(await loc(".st-summary").innerText(), /已传播/);
    await quick("重叠但延迟");
    assert.match(await loc(".st-summary").innerText(), /未观察到/);
    await quick("慢时钟");
    await snap("slow");
  }
  if (id === "dyn-pe") {
    await quick("00→11→00");
    assert.match(await loc(".st-warning").innerText(), /下次|下一/);
    await clickToggle("restart");
    await change("a", 0);
    await snap("resume");
  }
  if (id === "dyn-cascade") {
    await quick("加反相器");
    await snap("restore");
  }
  if (id === "dyn-sharing") {
    await quick("单 NMOS");
    await clickToggle("internal");
    await clickToggle("keeper");
    await snap("patches");
  }
  if (id === "dyn-keeper") {
    await quick("等强");
    await snap("tie");
    await quick("3 kΩ");
    await snap("too-strong");
  }
  if (id === "domino") {
    await clickToggle("keeper");
    await snap("keep");
    await change("glitch", 2);
    await snap("hazard");
  }
  if (id === "dyn-compare") {
    await change("mode", 0);
    await snap("static");
    await change("mode", 1);
    await snap("pe");
    await quick("带保持器");
    await snap("domino");
  }
  if (id.endsWith("advanced"))
    for (const i of [1, 2]) {
      await loc(".st-quick button").nth(i).click();
      await snap("view" + i);
    }
  await button("复位").click();
  await check(id);
}
try {
  for (const root of ["sequential-lab", "dynamic-lab"]) {
    await page.goto(base + "#" + root);
    await page.keyboard.press("Escape");
    await loc(".studio").waitFor({ timeout: 12000 });
    const ids = await loc("[data-lesson-id]").evaluateAll((els) =>
      els.map((e) => e.dataset.lessonId),
    );
    console.log(root, ids.join(", "));
    for (const id of ids) {
      if (
        args.some((x) => !x.startsWith("--")) &&
        !args.includes(id) &&
        !args.includes("all")
      )
        continue;
      await open(id);
      await image(id);
      for (const mode of await loc(".st-figure .st-modes button").all()) {
        await mode.click();
        await check(id);
      }
      for (const graph of await loc("[data-graph]").all()) {
        await graph.click();
        await check(id);
        if (await button("下一步").count()) {
          await button("下一步").click();
          await check(id);
        }
      }
      await button("复位").click();
      await page.setViewportSize({ width: 820, height: 865 });
      await page.waitForTimeout(50);
      await check(id);
      if (args.includes("all")) await image(id + "-narrow");
      await page.setViewportSize({ width: 1450, height: 930 });
      if (args.includes("--exercise")) await interact(id);
    }
  }
  assert.deepEqual(errors, []);
} catch (err) {
  await image("failed");
  console.log("Page error", errors);
  throw err;
} finally {
  await browser.close();
}
