import { describe, expect, it } from "vitest";
import { searchCourses, catalogue } from "../src/components/TopBar/find";
import { lessons } from "../src/studio/registry";
describe("one directory covers the original and expanded labs", () => {
  it.each([
    ["OTA", "op-amp-lab", "op-ota"],
    ["电流镜", "current-mirror-lab", "basic"],
    ["CMRR", "differential-lab", "mismatch"],
    ["虚交流地", "differential-lab", "vp"],
    ["低压 Cascode", "current-mirror-lab", "wide"],
    ["kT/C", "noise-lab", "ktc"],
    ["VVF", "feedback-lab", "topology"],
    ["带隙", "reference-lab", "ref-band"],
    ["振铃", "stability-lab", "st-loop"],
    ["Hold", "sequential-lab", "timing"],
    ["DRAM", "memory-lab", "dram"],
    ["数字 10 SRAM", "memory-lab", "sram"],
  ])(
    "ranks %s by physics rather than tab order",
    (query, workspace, lesson) => {
      const r = searchCourses(query);
      expect(r[0]).toMatchObject({ workspace, lesson });
    },
  );
  it("indexes every generated lesson once and uses no results for invalid strings", () => {
    const seen = catalogue.map((v) => v.workspace + "/" + v.lesson);
    expect(new Set(seen).size).toBe(seen.length);
    for (const { lesson, workspace } of lessons)
      expect(seen).toContain(workspace + "/" + lesson.id);
    expect(searchCourses("unknown12345")).toHaveLength(0);
    expect(searchCourses("")).toHaveLength(0);
    expect(searchCourses("OTA")[1].lesson).toBe("ota-chain");
  });
});
