import type {
  Cell,
  Group,
  Joint,
  Layout,
  Netlist,
  Side,
  SP,
  StageFrame,
  Wire,
} from "./types";
import { eid, gateNet, mid } from "./synthesizer";
type Size = { w: number; h: number };
const gap = 18,
  margin = 16;
export function layout(net: Netlist): Layout {
  const sizes = new Map<SP, Size>();
  function measure(n: SP): Size {
    const hit = sizes.get(n);
    if (hit) return hit;
    let size: Size = {
      w: n.kind === "device" ? Math.max(94, 2 * (36 + n.gate.length * 8)) : 72,
      h: 66,
    };
    if ("children" in n) {
      const kids = n.children.map(measure),
        ws = kids.map((s) => s.w),
        hs = kids.map((s) => s.h);
      size =
        n.kind === "series"
          ? { w: Math.max(...ws), h: hs.reduce((a, b) => a + b) }
          : {
              w: ws.reduce((a, b) => a + b) + gap * (ws.length - 1),
              h: Math.max(...hs) + margin * 2,
            };
    }
    sizes.set(n, size);
    return size;
  }
  const cells: Cell[] = [],
    groups: Group[] = [],
    wires: Wire[] = [],
    frames: StageFrame[] = [],
    joints: Joint[] = [];
  let cursor = 0,
    deviceNumber = 0;
  for (const stage of net.stages) {
    const p = measure(stage.pun),
      n = measure(stage.pdn);
    const w = Math.max(p.w, n.w),
      x = cursor + w / 2 + 38,
      y = 0,
      half = Math.max(p.h, n.h) + 28,
      top = -half,
      bottom = half;
    const frame = {
      stage,
      x,
      y,
      top,
      bottom,
      left: x - w / 2 - 4,
      right: x + w / 2 + 4,
      pin: x + w / 2 + 48,
    };
    frames.push(frame);
    for (const side of ["pun", "pdn"] as const) {
      const subtree = stage[side],
        rail = side === "pun" ? "VDD" : "GND",
        out = stage.output;
      const leafIds = (t: SP): string[] =>
        "children" in t
          ? t.children.flatMap(leafIds)
          : [eid(stage.id, side, t)];
      function line(
        x1: number,
        y1: number,
        x2: number,
        y2: number,
        nm: string,
        owners: string[],
        key: string,
      ) {
        if (x1 === x2 && y1 === y2) return;
        wires.push({
          id: stage.id + "/" + side + "/" + key,
          x1,
          y1,
          x2,
          y2,
          net: nm,
          owners,
          stage: stage.id,
          side,
        });
      }
      function place(
        t: SP,
        cx: number,
        yt: number,
        yb: number,
        a: string,
        b: string,
      ) {
        const sz = measure(t),
          id = eid(stage.id, side, t),
          owners = leafIds(t);
        groups.push({
          uid: t.uid,
          side,
          stage: stage.id,
          x: cx - sz.w / 2,
          y: yt,
          w: sz.w,
          h: yb - yt,
        });
        if (t.kind === "device") {
          const cy = (yt + yb) / 2;
          cells.push({
            id,
            uid: t.uid,
            side,
            stage: stage.id,
            gate: gateNet(t),
            label: (side === "pun" ? "P" : "N") + ++deviceNumber,
            x: cx,
            y: cy,
            w: sz.w,
            h: 48,
          });
          line(cx, yt, cx, cy - 19, a, owners, id + "a");
          line(cx, cy + 19, cx, yb, b, owners, id + "b");
          return;
        }
        if (t.kind === "wire") {
          line(cx, yt, cx, yb, a, owners, id);
          return;
        }
        if (!("children" in t)) return;
        if (t.kind === "series") {
          let cy = yt;
          const total = sz.h;
          t.children.forEach((c, i) => {
            const end = cy + ((yb - yt) * measure(c).h) / total;
            place(
              c,
              cx,
              cy,
              end,
              i ? mid(stage.id, side, t, i) : a,
              i < t.children.length - 1 ? mid(stage.id, side, t, i + 1) : b,
            );
            cy = end;
          });
        } else {
          const upper = yt + margin,
            lower = yb - margin;
          line(cx, yt, cx, upper, a, owners, id + "t");
          line(cx, lower, cx, yb, b, owners, id + "b");
          let left = cx - sz.w / 2;
          const branches = t.children.map((c) => {
            const childX = left + measure(c).w / 2;
            left += measure(c).w + gap;
            return { c, childX, ids: leafIds(c) };
          });
          const xs = [...new Set([cx, ...branches.map((r) => r.childX)])].sort(
            (a, b) => a - b,
          );
          for (let i = 1; i < xs.length; i++) {
            const l = xs[i - 1],
              r = xs[i],
              used = branches
                .filter((z) => (r <= cx ? z.childX <= l : z.childX >= r))
                .flatMap((z) => z.ids);
            const near = r <= cx ? r : l,
              far = r <= cx ? l : r;
            line(near, upper, far, upper, a, used, id + "u" + i);
            line(far, lower, near, lower, b, used, id + "d" + i);
          }
          for (const xx of xs) {
            const middle = xx !== xs[0] && xx !== xs.at(-1);
            if (
              middle ||
              (xx === cx && branches.some((k) => k.childX === cx))
            ) {
              const used =
                xx === cx
                  ? owners
                  : branches
                      .filter((k) =>
                        xx < cx ? k.childX <= xx : k.childX >= xx,
                      )
                      .flatMap((k) => k.ids);
              for (const [yy, nm] of [
                [upper, a],
                [lower, b],
              ] as const)
                joints.push({
                  x: xx,
                  y: yy,
                  net: nm,
                  stage: stage.id,
                  side,
                  uid: t.uid,
                  owners: used,
                });
            }
          }
          for (const row of branches)
            place(row.c, row.childX, upper, lower, a, b);
        }
      }
      const height = measure(subtree).h,
        center = side === "pun" ? -half / 2 : half / 2,
        yt = center - height / 2,
        yb = center + height / 2;
      const a = side === "pun" ? rail : out,
        b = side === "pun" ? out : rail;
      line(x, side === "pun" ? top : 0, x, yt, a, leafIds(subtree), "start");
      place(subtree, x, yt, yb, a, b);
      line(x, yb, x, side === "pun" ? 0 : bottom, b, leafIds(subtree), "end");
    }
    const owners = net.devices
      .filter((d) => d.stage === stage.id)
      .map((d) => d.id);
    wires.push({
      id: stage.id + "/bus",
      stage: stage.id,
      x1: x,
      y1: 0,
      x2: frame.pin,
      y2: 0,
      net: stage.output,
      owners,
    });
    joints.push({ x, y: 0, net: stage.output, stage: stage.id, owners });
    cursor = frame.pin + 102;
  }
  const out = frames.find((f) => f.stage.role === "output"),
    core = frames.find((f) => f.stage.role === "core")!;
  if (out) {
    const gates = cells.filter((c) => c.stage === out.stage.id),
      trunk = out.x - 58;
    const owners = net.devices
      .filter((d) => d.stage === "core")
      .map((d) => d.id);
    function connect(
      id: string,
      x1: number,
      y1: number,
      x2: number,
      y2: number,
    ) {
      wires.push({
        id: "interstage/" + id,
        stage: core.stage.id,
        net: core.stage.output,
        owners,
        x1,
        y1,
        x2,
        y2,
      });
    }
    connect("feed", core.pin, 0, trunk, 0);
    for (const gate of gates) {
      connect(gate.side + "-trunk", trunk, 0, trunk, gate.y);
      connect(gate.side + "-gate", trunk, gate.y, gate.x - 29, gate.y);
    }
    joints.push({
      x: trunk,
      y: 0,
      net: core.stage.output,
      stage: core.stage.id,
      owners,
    });
  }
  const half = Math.max(...frames.map((f) => f.bottom));
  return {
    cells,
    wires,
    joints,
    frames,
    groups,
    bounds: { x: -30, y: -half - 45, w: cursor + 8, h: half * 2 + 91 },
  };
}
