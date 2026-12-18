import { it, expect } from "vitest";
import {
  design,
  experiments,
  ratio,
  solveMirror,
  type Lesson,
} from "../src/mirror/model";
import {
  initial,
  snapshot,
  tabs,
  chart,
  diagram,
  record,
  travel,
  revise,
  selected,
  fromTransfer,
} from "../src/components/MirrorLab/session";

it.each(Object.keys(experiments) as Lesson[])(
  "keeps the default diagram and valid chart for %s",
  (id) => {
    const h = initial(id);
    expect(h.current.tab).toBe(experiments[id][2]);
    expect(tabs(h.current.d)).toContain(h.current.tab);
    expect(h.current.view).toBe(id === "network" ? "叠加" : "原理图");
    expect(travel(h)).toBe(h);
    expect(travel(h, true)).toBe(h);
    expect(record(h, snapshot(design(id)))).toBe(h);
  },
);

it.each([
  { clm: false, mis: false, out: 1 },
  { clm: true, mis: true, out: 0.8 },
  { clm: true, mis: true, out: 0.07 },
])(
  "measures the chosen branch without changing common gate or supply at Vout=$out",
  (patch) => {
    const d = {
      ...design("distribution"),
      ...patch,
      w: 14.2,
      l2: 0.6,
      dv: 0.004,
      dk: 0.07,
      lambda2: 0.11,
      branches: [0.1, 0.4, 1, 2.5, 4.7, 8],
    };
    const baseline = solveMirror(d);
    const points = d.branches.map((n, i) => {
      const k = selected(d, i),
        m = solveMirror(k);
      expect(m.r.n).toBeCloseTo(n, 12);
      expect(m.r.gate).toBeCloseTo(baseline.r.gate, 12);
      expect(m.o.i).toBeCloseTo((n * baseline.o.i) / baseline.r.n, 12);
      expect(m.totalOutput).toBeCloseTo(baseline.totalOutput, 12);
      expect(m.power).toBeCloseTo(baseline.power, 12);
      expect(m.o.eps).toBeCloseTo(baseline.o.eps, 12);
      return m.o.i;
    });
    expect(points.reduce((x, y) => x + y, 0)).toBeCloseTo(
      baseline.totalOutput,
      12,
    );
    expect(d.w2).toBe(12.5);
  },
);
it("selects a new leg, preserves the prior selection on undo and clamps selection after removal", () => {
  let h = initial("distribution");
  const k = { ...h.current.d, branches: [...h.current.d.branches, 2] };
  h = record(h, revise(h.current, k));
  expect(h.current.branch).toBe(5);
  expect(travel(h).current.branch).toBe(0);
  const before = structuredClone(h.current);
  h = record(h, revise(h.current, { ...k, branches: k.branches.slice(0, -1) }));
  expect(h.current.branch).toBe(4);
  expect(travel(h).current).toEqual(before);
});
it("coalesces a gesture only, restores the chosen measurement, and invalidates redo after another edit", () => {
  let h = initial("wide");
  h.current = { ...h.current, tab: "屏蔽", view: "小信号", level: "推导" };
  const start = h.current;
  for (const out of [1.1, 1.24, 1.39, 1.5])
    h = record(h, revise(h.current, { ...h.current.d, out }), 1);
  expect(h.past).toEqual([start]);
  h = record(h, revise(h.current, { ...h.current.d, out: 1.4 }), 2);
  expect(h.past.length).toBe(2);
  h = travel(h);
  expect(h.current.d.out).toBe(1.5);
  expect(travel(h).current).toEqual(start);
  expect(travel(h, true).current.d.out).toBe(1.4);
  h = record(h, snapshot(design("wide")));
  expect(h.future).toHaveLength(0);
  expect(travel(h).current).toMatchObject({
    tab: "屏蔽",
    view: "小信号",
    level: "推导",
    d: { out: 1.5 },
  });
});
it("keeps the nearest valid chart when a circuit or array option changes", () => {
  const c = snapshot(design("cascode"));
  const basic = { ...c.d, circuit: "basic" as const };
  expect(revise(c, basic).tab).toBe("电流");
  expect(revise({ ...c, tab: "余量" }, basic).tab).toBe("余量");
  const b = { ...snapshot(design()), tab: "阵列" };
  expect(revise(b, b.d).tab).toBe("电流");
  expect(revise(b, { ...b.d, array: true }).tab).toBe("阵列");
  const network = { ...snapshot(design("network")), ideal: true };
  expect(revise(network, { ...network.d, application: "tail" }).ideal).toBe(
    true,
  );
  expect(revise(network, { ...network.d, application: "load" }).ideal).toBe(
    false,
  );
});
it("pairs OTA experiments with the appropriate test configuration", () => {
  const s = snapshot(design("ota"));
  for (const [tab, view] of [
    ["跨导", "短路跨导"],
    ["测阻", "测 Rout"],
    ["增益", "小信号"],
  ]) {
    expect(chart(s, tab)).toEqual({ view, tab });
    expect(diagram(s, view)).toEqual({ view, tab });
  }
  expect(diagram(snapshot(design("wide")), "小信号").tab).toBe("余量");
});
it("loads a copy in SI units and supports returning to the prior basic design and chart", () => {
  const previous = {
    ...snapshot({ ...design(), ref: 127e-6, pmos: true }),
    tab: "测阻",
    view: "小信号",
  };
  const h = { ...initial("basic"), current: previous };
  const t = {
    target: "current-mirror-lab",
    name: "基准",
    values: { ref: 2.75e-6, ratio: 14.25 },
  };
  const incoming = fromTransfer(t)!;
  expect(incoming.d.ref).toBe(2.75e-6);
  expect(ratio(incoming.d)).toBeCloseTo(14.25, 12);
  const edited = record(h, incoming);
  expect(edited.current.source).toBe("基准");
  expect(travel(edited).current).toEqual(previous);
  expect(travel(travel(edited), true).current).toEqual(incoming);
  expect(ratio(fromTransfer({ ...t, values: { ref: 125e-6 } })!.d)).toBe(1);
  expect(t.values).toEqual({ ref: 2.75e-6, ratio: 14.25 });
});
it.each([0, -1, Infinity, NaN])(
  "rejects invalid source current or scale %s without constructing a mirror",
  (value) => {
    const target = "current-mirror-lab";
    expect(fromTransfer({ target, values: { ref: value } })).toBeUndefined();
    expect(
      fromTransfer({ target, values: { ref: 100e-6, ratio: value } }),
    ).toBeUndefined();
  },
);
