import { describe, it, expect } from "vitest";
import { channelProfile } from "../src/device/profile";
import {
  physics,
  device,
  range,
  readValue,
  setValue,
  constrained,
  toggleLock,
  demoFrame,
  changePolarity,
  type Device,
  type Polarity,
} from "../src/device/physics";
const near = (a: number, b: number) =>
  expect(Math.abs(a - b)).toBeLessThan(1e-12 + Math.abs(b) * 2e-6);
describe("Long-channel large and small signal", () => {
  for (const polarity of ["NMOS", "PMOS"] as Polarity[])
    for (const clm of [false, true])
      for (const bodyEffect of [false, true])
        for (const region of ["cutoff", "triode", "saturation"] as const) {
          it(
            [
              polarity,
              region,
              "λ" + Number(clm),
              "γ" + Number(bodyEffect),
            ].join(" "),
            () => {
              const p = {
                ...device(polarity),
                gate: region === "cutoff" ? 0.2 : 1.1,
                drain: region === "triode" ? 0.18 : 1.35,
                body: 0.31,
                temperature: 325,
                clm,
                bodyEffect,
              };
              const o = physics(p),
                h = 1e-5,
                sign = polarity === "NMOS" ? 1 : -1;
              expect(o.region).toBe(region);
              near(o.vg, sign * p.gate);
              near(o.vd, sign * p.drain);
              near(o.vb, -sign * p.body);
              const vth =
                  0.45 -
                  0.0015 * 25 +
                  (bodyEffect
                    ? 0.42 * (Math.sqrt(0.7 + 0.31) - Math.sqrt(0.7))
                    : 0),
                v = p.gate - vth,
                k =
                  (p.mobility * 1e-6 * (325 / 300) ** -1.5 * p.width) /
                  p.length;
              near(o.threshold, vth);
              const mag =
                region === "cutoff"
                  ? 0
                  : region === "triode"
                    ? k * (v * p.drain - 0.5 * p.drain ** 2)
                    : 0.5 * k * v * v * (1 + (clm ? p.lambda : 0) * p.drain);
              near(o.id, sign * mag);
              function diff(key: "gate" | "drain" | "body", direction: number) {
                return (
                  (physics({ ...p, [key]: p[key] + direction * h }).id -
                    physics({ ...p, [key]: p[key] - direction * h }).id) /
                  (2 * h)
                );
              }
              near(o.gm, diff("gate", sign));
              near(o.gds, diff("drain", sign));
              near(o.gmb, diff("body", -sign));
              if (o.gds === 0) expect(o.ro).toBe(Infinity);
              else near(o.ro, 1 / o.gds);
              if (o.gm === 0 && o.gds === 0) expect(o.gain).toBeNull();
              else expect(o.gain).toBe(o.gm * o.ro);
            },
          );
        }
  it("selects specified boundary branches and gives zero current at zero drain bias", () => {
    const p = device();
    expect(physics({ ...p, gate: p.vth0 }).region).toBe("cutoff");
    const ov = physics(p).overdrive;
    expect(physics({ ...p, drain: ov }).region).toBe("saturation");
    const flat = physics({ ...p, drain: 0 });
    expect(flat.id).toBe(0);
    near(flat.gds, flat.k * ov);
  });
  it("maps edited effective threshold through body and thermal offsets", () => {
    const p = { ...device(), temperature: 345, body: 0.5 };
    const q = setValue(p, "threshold", 0.68);
    near(physics(q).threshold, 0.68);
    expect(q.body).toBe(0.5);
    near(readValue(setValue(q, "overdrive", 0.28), "overdrive"), 0.28);
    expect(range(p, "threshold")[0]).toBeGreaterThan(0.18);
  });
});
describe("Locked current and scripted operating points", () => {
  it("keeps effective mobility editing consistent at a non-reference temperature", () => {
    const q = setValue({ ...device(), temperature: 350 }, "muEff", 180);
    near(physics(q).mobility, 180);
    near(readValue(q, "muEff"), 180);
    near(q.mobility, 180 * (350 / 300) ** 1.5);
  });
  it("starts an attainable efficiency comparison at the actual bias and current", () => {
    const p = {
      ...device(),
      body: 0.4,
      gate: 1.2,
      temperature: 320,
      drain: 1.4,
    };
    near(physics(demoFrame(p, "efficiency", 0)).current, physics(p).current);
    near(physics(demoFrame(p, "efficiency", 1)).current, physics(p).current);
  });
  it("produces a uniform zero-drain channel, then taper, pinch-off and CLM retreat", () => {
    const shape = (patch: Partial<Device>) => {
      const p = { ...device(), ...patch };
      return channelProfile(p, physics(p), 250);
    };
    const flat = shape({ drain: 0 }),
      sloped = shape({ drain: 0.2 }),
      pinch = shape({ drain: 0.8 }),
      more = shape({ drain: 1.4 });
    near(flat.sourceDepth, flat.drainDepth);
    expect(sloped.drainDepth).toBeLessThan(sloped.sourceDepth);
    expect(sloped.drainDepth).toBeGreaterThan(0);
    expect(pinch.drainDepth).toBe(0);
    expect(more.shortening).toBeGreaterThan(pinch.shortening);
    expect(shape({ drain: 1.4, clm: false }).shortening).toBe(0);
    expect(shape({ gate: 0.2 }).sourceDepth).toBe(0);
  });
  it.each(["NMOS", "PMOS"] as const)(
    "inverts width in triode and saturation for %s",
    (pol) => {
      const original = toggleLock(device(pol));
      const id = physics(original).id;
      let q = setValue(original, "overdrive", 0.25);
      for (const [key, value] of [
        ["drain", 0.13],
        ["length", 1.1],
        ["body", 0.35],
        ["temperature", 310],
        ["lambda", 0.14],
        ["threshold", 0.5],
      ] as const) {
        q = setValue(q, key, value);
        near(physics(q).id, id);
        expect(q.target).toBe(original.target);
      }
      expect(setValue(q, "width", 14)).toBe(q);
      expect(setValue(q, "drain", 0)).toBe(q);
      expect(toggleLock(q).target).toBeNull();
    },
  );
  it("rejects unachievable locks and preserves bounds", () => {
    const p = { ...device(), gate: 0 };
    expect(toggleLock(p)).toBe(p);
    const locked = toggleLock(device());
    expect(setValue(locked, "overdrive", 0.00005)).toBe(locked);
    expect(setValue(p, "length", -8).length).toBe(0.18);
    expect(setValue(p, "gate", NaN)).toBe(p);
    const swapped = changePolarity(locked, "PMOS");
    near(physics(locked).id, -physics(swapped).id);
    near(physics(constrained(locked, { clm: false })).current, locked.target!);
  });
  for (const pol of ["NMOS", "PMOS"] as const)
    it("four demonstration endpoints for " + pol, () => {
      const origin = device(pol);
      expect(physics(demoFrame(origin, "formation", 0)).region).toBe("cutoff");
      near(demoFrame(origin, "formation", 1).gate, 0.9);
      expect(physics(demoFrame(origin, "pinch", 0)).region).toBe("triode");
      expect(physics(demoFrame(origin, "pinch", 1)).region).toBe("saturation");
      near(demoFrame(origin, "pinch", 1).drain, 1.4);
      const a = physics(demoFrame(origin, "scaling", 0)),
        b = physics(demoFrame(origin, "scaling", 1));
      near(b.current, 2 * a.current);
      near(b.gm, 2 * a.gm);
      near(b.ro, a.ro / 2);
      near(b.gain!, a.gain!);
      const ref = demoFrame(origin, "efficiency", 0);
      for (let i = 0; i <= 32; i++) {
        const q = demoFrame(origin, "efficiency", i / 32);
        near(physics(q).id, physics(ref).id);
        expect(q.target).not.toBeNull();
      }
      const end = demoFrame(origin, "efficiency", 1);
      near(end.width, 4 * ref.width);
      near(physics(end).gm, 2 * physics(ref).gm);
    });
});
