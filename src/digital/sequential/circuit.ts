import type { Circuit, Fet } from "../mos";
/** Equivalent beta mode. Width ratios are referenced to a unit β of 200 µA/V².
 * Switch and event networks use connectivity only (unit widths are symbolic).
 */
export class Netlist {
  private ids = new Map<
    string,
    { id: string; name: string; initial: number; c: number }
  >();
  readonly circuit: Circuit = { nodes: [], sources: [], devices: [] };
  constructor(readonly vdd: number) {
    this.drive("VDD", vdd);
    this.drive("GND", 0);
  }
  node(id: string, c = 0, initial = 0) {
    const old = this.ids.get(id);
    if (old) {
      Object.assign(old, { c, initial });
      return this;
    }
    const n = { id, name: id, initial, c };
    this.ids.set(id, n);
    this.circuit.nodes.push(n);
    return this;
  }
  drive(node: string, value: number | ((t: number) => number)) {
    this.node(node, 0, typeof value === "number" ? value : value(0));
    this.circuit.sources.push({ node, value });
    return this;
  }
  fet(
    id: string,
    type: "n" | "p",
    g: string,
    d: string,
    s: string,
    wl = 1,
    model = "switch",
  ) {
    const item: Fet = {
      id,
      type,
      g,
      d,
      s,
      b: type === "n" ? "GND" : "VDD",
      wl,
      model,
    };
    for (const key of [item.g, item.d, item.s, item.b])
      if (!this.ids.has(key)) this.node(key);
    this.circuit.devices.push(item);
    return this;
  }
  inv(id: string, vin: string, vout: string, bn = 200e-6, bp = 200e-6) {
    return this.fet(id + ".P", "p", vin, vout, "VDD", bp / 200e-6, "p").fet(
      id + ".N",
      "n",
      vin,
      vout,
      "GND",
      bn / 200e-6,
      "n",
    );
  }
  tg(id: string, g: string, gb: string, a: string, b: string) {
    return this.fet(id + ".N", "n", g, b, a).fet(id + ".P", "p", gb, b, a);
  }
}
