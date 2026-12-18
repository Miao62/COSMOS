import { it, expect } from "vitest";
import { changes } from "../src/studio/changes";
import { pathLesson } from "../src/components/DigitalLogic";
it("keeps both sides of the delay-energy tradeoff in the live path study", () => {
  const a = pathLesson.solve({ ...pathLesson.initial, k: 1 }),
    b = pathLesson.solve({ ...pathLesson.initial, k: 2 });
  const d = changes(a.metrics, b.metrics);
  expect(d.map((x) => [x.label, x.kind])).toEqual([
    ["组合延迟", "gain"],
    ["两节点能量", "cost"],
  ]);
  expect(d[0].difference).toBe("-110.9 ps");
  expect(d[1].difference).toBe("+10.08 fJ");
  expect(changes(b.metrics, a.metrics).map((x) => x.label)).toEqual([
    "两节点能量",
    "组合延迟",
  ]);
});
it("does not optimize a raw node voltage, missing value, different unit or invalid operating point", () => {
  expect(
    changes(
      [
        ["V", "无效"],
        ["功耗", 0, "W"],
      ],
      [
        ["V", 3, "V"],
        ["功耗", 1, "mW"],
      ],
    ),
  ).toEqual([]);
  expect(changes([["增益", 4]], [["增益", 8]])[0].kind).toBe("change");
  expect(changes([["保持裕量", NaN]], [["保持裕量", 1.2]])[0].kind).toBe(
    "change",
  );
  expect(
    changes([["Setup", -1e-12, "s"]], [["Setup", 2e-12, "s"]], true)[0].kind,
  ).toBe("change");
  expect(
    changes([["Setup", -1e-12, "s"]], [["Setup", 2e-12, "s"]])[0].kind,
  ).toBe("gain");
  expect(changes([["延时", 1, "s"]], [["延时", 1 + 1e-12, "s"]])).toEqual([]);
});
