import { it, expect } from "vitest";
import {
  editDesign,
  receiveDesign,
  chooseDesign,
  activeDesign,
  type AmpHandoff,
} from "../src/amplifier/records";
import { design } from "../src/amplifier/topologies";
it("preserves independent editable branch copies when two named OTA stages use common source", () => {
  const origin = design("cs");
  const before = editDesign({}, origin);
  const handoff: AmpHandoff = {
    seq: 99,
    topology: "cs",
    name: "第一级",
    patch: { gm: 1e-4, id: 1e-5, rd: 1e6, vdd: 3 },
  };
  const one = receiveDesign(before, handoff);
  expect(receiveDesign(one, handoff)).toBe(one);
  expect(activeDesign(one, "cs").values.gm).toBe(1e-4);
  expect(activeDesign(one, "cs").values.rd).toBe(1e6);
  const stage = activeDesign(one, "cs");
  const edit = editDesign(one, {
    ...stage,
    values: { ...stage.values, gm: 4e-4 },
  });
  const two = receiveDesign(edit, {
    ...handoff,
    seq: 100,
    name: "第二级",
    patch: { ...handoff.patch, gm: 0.001 },
  });
  expect(two.cs?.list.map((v) => v.name)).toEqual([
    "本章设计",
    "第一级",
    "第二级",
  ]);
  expect(activeDesign(two, "cs").values.gm).toBe(0.001);
  expect(activeDesign(chooseDesign(two, "cs", 1), "cs").values.gm).toBe(4e-4);
  expect(activeDesign(chooseDesign(two, "cs", 0), "cs")).toEqual(origin);
  expect(activeDesign(before, "cs")).toEqual(origin);
  expect(chooseDesign(two, "cs", 9)).toBe(two);
});
it("copying a cascode preserves both intrinsic resistances without changing the common source", () => {
  const b = editDesign({}, design("cs"));
  const c = receiveDesign(b, {
    seq: 42,
    topology: "cascode",
    patch: {
      gm: 0.001,
      gm2: 0.002,
      gmb: 0.0002,
      ro1: 98765,
      ro2: 45678,
      enableRo: true,
      enableBody: true,
    },
  });
  expect(activeDesign(c, "cascode")).toMatchObject({
    patches: { body: true, ro1: true, ro2: true },
    values: { ro1: 98765, ro2: 45678, gm2: 0.002 },
  });
  expect(c.cs).toBe(b.cs);
  expect(receiveDesign(c, { seq: 43, topology: "cascode" })).toBe(c);
});
