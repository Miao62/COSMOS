import { describe, it, expect } from "vitest";
import {
  analyze,
  exact,
  design,
  network,
  models,
  ids,
  effective,
  degeneration,
  casResistance,
  swing,
  patches,
  loadG,
} from "../src/amplifier/topologies";
import { solve, conductance } from "../src/amplifier/mna";
import { deviceLink } from "../src/amplifier/deviceLink";
import { physics } from "../src/device/physics";
import { evaluate, formula } from "../src/amplifier/formulas";
import { compare, presets, directGain } from "../src/amplifier/compare";
import { toLog, fromLog, fmt, db } from "../src/amplifier/units";
import type { Ports, Design } from "../src/amplifier/types";

function close(a: number | null, b: number | null, label = "") {
  if (b === 0) expect(a === 0, label).toBe(true);
  else if (b === null || !isFinite(b)) expect(a, label).toBe(b);
  else {
    expect(a, label).not.toBeNull();
    expect(Math.abs((a! - b) / b), label + " " + a + " vs " + b).toBeLessThan(
      1e-9,
    );
  }
}
function check(d: Design) {
  const a = analyze(d),
    b = exact(d),
    f = formula(d, a),
    v = effective(d);
  const label = [
    d.topology,
    d.load,
    d.tie,
    ...patches(d).filter((k) => d.patches[k]),
  ].join(" ");
  for (const k of Object.keys(b) as (keyof Ports)[])
    close(a[k], b[k], label + " " + k);
  if (a.avNode !== null) {
    close(evaluate(f.exact, v, f.definitions), a.avNode, label + " AST");
    close(-a.gmEff! * a.routClamped, a.avNode, label + " Norton Vinput");
  }
  if (a.avTotal !== null)
    close(-a.gmSystem! * a.routLoaded, a.avTotal, label + " Norton Vsig");
  for (const n of Object.values(a)) expect(Number.isNaN(n), label).toBe(false);
}
describe("Complete legal switch space · textbook / MNA / live AST", () => {
  for (const id of ids)
    for (const load of models[id].loads) {
      it(id + " / " + load, () => {
        const keys = models[id].patches,
          seen = new Set<string>();
        for (let mask = 0; mask < 2 ** keys.length; mask++) {
          const d = design(id, true);
          d.load = load;
          keys.forEach((k, i) => (d.patches[k] = !!(mask & (1 << i))));
          if (keys.some((k) => !patches(d).includes(k) && d.patches[k]))
            continue;
          const defaults = d.values;
          for (const tie of (d.patches.body
            ? ["source", "ground"]
            : ["ground"]) as Design["tie"][]) {
            d.tie = tie;
            d.values = defaults;
            seen.add(tie + mask);
            check(d);
            d.values = {
              ...d.values,
              gm: 0.0093,
              gm2: 0.001123,
              gm3: 0.00055,
              ro1: 22701.3,
              ro2: 690033,
              ro3: 207000,
              ro4: 1056200,
              rl: 8119.5,
              rd: 5901,
              rs: 300.67,
              rsig: 5432.1,
              gmb: 0.00013,
            };
            check(d);
            d.linked = true;
            check(d);
            d.linked = false;
          }
        }
        expect(seen.size).toBeGreaterThan(1);
      });
    }
});
describe("4-terminal stamps and ideal terminations", () => {
  it("PMOS and NMOS currents add, gmb vanishes when tied", () => {
    const d = design("comp-cs"),
      n = network(d);
    n.mos[0].gmb = 0.2;
    n.mos[1].gmb = 0.3;
    close(solve(n).gmEff, 0.004);
    const sf = design("sf");
    sf.tie = "source";
    expect(network(sf).mos[0].b).toBe("out");
    close(analyze(sf).gmEff, -sf.values.gm);
  });
  it("distinguishes internal floating nodes, infinite gain and an open input", () => {
    const d = design("cs", true);
    d.load = "pmos";
    expect(analyze(d)).toMatchObject({
      status: "unbounded",
      avNode: null,
      rout: Infinity,
    });
    const n = network(d);
    n.branches.push({ a: "unused", b: "0", g: 0 });
    expect(solve(n).status).toBe("floating");
    d.patches.rl = true;
    d.patches.rsig = true;
    d.values.rsig = Infinity;
    expect(analyze(d)).toMatchObject({ status: "disconnected", avTotal: null });
    expect(conductance(Infinity)).toBe(0);
  });
  it("keeps tiny finite shunts even after exact feedback cancellation", () => {
    const d = design("cascode", true);
    d.load = "stack";
    d.values.ro3 = Infinity;
    expect(analyze(d).status).toBe("unbounded");
    d.patches.rl = true;
    d.values.rl = 1e25;
    check(d);
    close(analyze(d).routLoaded, 1e25);
  });
  it("detects an invalid load and hides ineffective patches", () => {
    const d = design("cs", true);
    expect(patches(d)).not.toContain("body");
    expect(patches(d)).not.toContain("ro2");
    d.load = "ideal";
    expect(() => network(d)).toThrow();
  });
});
describe("CS", () => {
  it("ro → ∞, RS = 0 and gm RS ≫ 1", () => {
    const d = design("cs", true);
    close(analyze(d).avNode, -10);
    d.patches.rs = true;
    d.values.rs = 0;
    close(analyze(d).avNode, -10);
    d.values.rs = 5e7;
    expect(
      Math.abs(analyze(d).avNode! / (-d.values.rd / d.values.rs) - 1),
    ).toBeLessThan(0.00002);
  });
  it("D-factor preserves intrinsic gain", () => {
    const d = design();
    d.patches.body = true;
    d.values.rd = Infinity;
    const z = degeneration(
      d.values.gm,
      d.values.gmb,
      d.values.ro1,
      d.values.rs,
    );
    const a = analyze(d);
    close(a.rout, z.R);
    close(a.gmEff, z.G);
    close(a.gmEff! * a.rout, 200);
    d.values.rs = Infinity;
    d.values.rd = 4000;
    check(d);
  });
  it("gate rewiring changes only the PMOS control", () => {
    const d = design();
    d.load = "diode";
    const g = loadG(d);
    expect(network(d).mos[1].g).toBe("out");
    d.load = "pmos";
    expect(network(d).mos[1].g).toBe("0");
    close(g - loadG(d), d.values.gm2);
  });
});
describe("Source follower", () => {
  it("unity voltage gain with finite 1/gm, load removed for Rout", () => {
    const d = design("sf", true);
    let a = analyze(d);
    close(a.avNode, 1);
    close(a.rout, 500);
    d.patches.rl = true;
    d.values.rl = 500;
    a = analyze(d);
    close(a.avNode, 0.5);
    close(a.rout, 500);
    close(a.routLoaded, 250);
  });
  it("body feedback does not drive gate transconductance", () => {
    const d = design("sf");
    const a = analyze(d);
    close(a.avNode, 0.002 / 0.00241);
    d.tie = "source";
    const b = analyze(d);
    close(a.gmEff, b.gmEff);
    close(b.avNode, 0.002 / 0.00201);
    expect(b.avNode!).toBeGreaterThan(a.avNode!);
  });
});
describe("Common gate", () => {
  it("50 ohm with infinite ro and exact dependence on RD || RL", () => {
    const d = design("cg");
    d.values.ro1 = Infinity;
    close(analyze(d).rin, 50);
    d.values.ro1 = 100000;
    const low = analyze(d);
    d.values.rd = 1e6;
    const high = analyze(d);
    expect(high.rin).toBeGreaterThan(low.rin);
    expect(high.avTotal!).toBeLessThan(high.avNode!);
    d.patches.rl = true;
    expect(analyze(d).rin).toBeLessThan(high.rin);
    check(d);
  });
  it("input termination modifies output resistance, consistently paired Norton tests", () => {
    const d = design("cg");
    d.patches.rl = true;
    const a = analyze(d);
    expect(a.routLoaded).toBeGreaterThan(a.routClamped);
    close(a.avTotal, (a.avNode! * a.rin) / (a.rin + d.values.rsig));
    check(d);
  });
});
describe("Cascode", () => {
  it("RS = ro1 gives exact output resistance and tends toward gm2 ro1 ro2", () => {
    const d = design("cascode");
    d.values.rd = Infinity;
    const v = effective(d),
      a = analyze(d);
    close(a.rout, casResistance(v.ro1, v.ro2, v.gm2 + v.gmb));
    close(a.rout, degeneration(v.gm2, v.gmb, v.ro2, v.ro1).R);
    d.patches.body = false;
    d.values.ro1 = d.values.ro2 = 1e8;
    expect(analyze(d).rout / (v.gm2 * 1e16)).toBeCloseTo(1, 4);
  });
  it("low RL limits gain advantage", () => {
    const d = design("cascode"),
      b = design("cs");
    b.patches.rs = false;
    for (const q of [d, b]) {
      q.values.rd = Infinity;
      q.patches.rl = true;
      q.values.rl = 100;
    }
    expect(analyze(d).avNode! / analyze(b).avNode!).toBeCloseTo(1, 2);
  });
  it("separates ideal minimum, M1 desaturation and M2 limit", () => {
    const d = design("cascode");
    const h = swing(d, 0.51);
    close(h.theoretical, 0.4);
    close(h.minimum, 0.6);
    expect(h.limit).toContain("M2");
    d.values.vx = 0.1;
    expect(swing(d, 1).limit).toContain("M1");
    expect(swing(d, 1).span).toBe(0);
  });
});
it("Complementary CS shares bias current and adds gm", () => {
  const d = design("comp-cs");
  d.patches.rl = true;
  d.values.gm2 = 0.003;
  const a = analyze(d);
  close(a.gmEff, 0.005);
  close(a.avNode, -0.005 / (1 / 1e5 + 1 / 8e4 + 1 / 1e4));
});
it("Device-linked ignores independent signal controls and links auxiliary widths", () => {
  const d = design("comp-cs");
  d.linked = true;
  d.values.gm = 5;
  d.values.ro1 = 10;
  d.device.lambda = 0.19;
  const op = physics(d.device),
    link = deviceLink(d);
  close(link.values.gm, op.gm);
  close(link.values.gmb, op.gmb);
  close(link.values.ro1, op.ro);
  close(link.values.id, op.current);
  close(physics(link.aux).current, op.current);
  d.device.width *= 2;
  close(effective(d).gm, 2 * op.gm);
  close(effective(d).ro1, op.ro / 2);
});
it("handles linked cutoff without NaN", () => {
  for (const id of ids) {
    const d = design(id);
    d.linked = true;
    d.device.gate = 0.1;
    expect(Object.values(analyze(d)).some(Number.isNaN)).toBe(false);
    expect(compare(d).join(" ")).not.toContain("NaN");
  }
});
it("all eight presets have distinct responses", () => {
  expect(presets).toHaveLength(8);
  for (const p of presets)
    expect(compare(p.a, p.direct)).not.toEqual(compare(p.b));
  close(directGain(50000, 1000), 1 / 51);
});
it("engineering units and log mapping", () => {
  close(toLog(fromLog(0.36, 1, 1e8), 1, 1e8), 0.36);
  expect(fmt(Infinity, "Ω")).toBe("∞ Ω");
  close(db(-10), 20);
});

it("all topology/load pairs with explicit opens, including source disconnection", () => {
  for (const id of ids)
    for (const load of models[id].loads) {
      const d = design(id);
      d.load = load;
      for (const k of models[id].patches) d.patches[k] = true;
      const values = d.values;
      for (const k of [
        "ro1",
        "ro2",
        "ro3",
        "ro4",
        "rs",
        "rd",
        "rl",
        "rsig",
      ] as const) {
        d.values = { ...values, [k]: Infinity };
        check(d);
      }
      d.values = {
        ...values,
        ro1: Infinity,
        ro2: Infinity,
        ro3: Infinity,
        ro4: Infinity,
        rl: Infinity,
        rd: Infinity,
      };
      check(d);
    }
});
it("a follower with an ideal bias source has no lower transistor headroom requirement", () => {
  const d = design("sf", true);
  close(swing(d, 1).minimum, 0);
  d.load = "nmos";
  close(swing(d, 1).minimum, d.values.vov2);
});
