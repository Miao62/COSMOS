import { useContext } from "react";
import { Links, Node, branchKey, biasKey, ratioKey } from "./Links";
import {
  wire,
  flow,
  mos,
  ground,
  label,
  res,
  source,
  dot,
  acMos,
} from "../DifferentialLab/DiffSchematic";
import { fmt } from "../../amplifier/units";
import type { Design, Mirror } from "../../mirror/model";
import { otaLinear, type OtaPoint } from "../../mirror/ota";
const b = "#7bbcff",
  g = "#f3bd6d",
  u = "#59dbc3",
  muted = "#8a9eb6",
  white = "#e1eaf8",
  bad = "#ff927c";
const V = (n: number) => fmt(n, "V"),
  I = (n: number) => fmt(n, "A");
function pin(x: number, y: number, name: string, c = muted) {
  return (
    <>
      {dot(x, y, c)}
      {label(x, y - 10, name, c, 14)}
    </>
  );
}
function vector(x: number, y: number, up = false, c = b) {
  return (
    <g
      transform={
        "translate(" + x + " " + y + ") scale(1 " + (up ? -1 : 1) + ")"
      }
    >
      {wire("M0 -13v26m-5 -6 5 6 5 -6", c, 2)}
    </g>
  );
}
export function MirrorCircuit({
  d,
  m,
  ac,
  adaptive = false,
}: {
  d: Design;
  m: Mirror;
  ac: boolean;
  adaptive?: boolean;
}) {
  const { r, o, signed } = m,
    pm = d.pmos,
    c = pm ? g : b,
    cs = d.circuit !== "basic",
    wide = d.circuit === "wide",
    resist = wide && d.bias === "resistor",
    extra = wide && ["diode", "scale", "stack", "follower"].includes(d.bias);
  const x = extra ? 290 : 215,
    z = 543,
    Y = (v: number) => (pm ? 360 - v : v);
  const low = cs ? 271 : 231,
    top = 155,
    rail = cs ? 110 : 170;
  const gateY = wide ? rail : low - 45;
  const line = (
    a: number,
    y: number,
    s: number,
    v: number,
    col: string,
    width?: number,
  ) => wire("M" + a + " " + Y(y) + "H" + s + "V" + Y(v), col, width);
  const route = (a: number, y: number, v: number, col: string, p: number) =>
    flow(
      "M" + a + " " + (pm ? Y(v) : Y(y)) + "V" + (pm ? Y(y) : Y(v)),
      col,
      Math.min(1, p),
    );
  const norm = Math.max(1e-12, d.ref, o.i);
  const valid = !r.errors.some((s) => s.includes("无法"));
  const test = ac ? "vₜ" : V(d.out);
  const imp = (a: number, yy: number, up: boolean, ro: boolean, col: string) =>
    ac
      ? acMos(a, Y(yy), up ? 1 : -1, col, ro, d.body && yy === top)
      : mos(a, Y(yy), up ? 1 : -1, col, pm, !d.body || yy !== top);
  return (
    <>
      {pm
        ? ground(x, 336)
        : label(x + 34, Y(21), "VDD  " + V(d.vdd), white, 15)}
      {line(x - 66, 32, x + 82, 32, muted)}
      {line(x - 75, 326, z + 74, 326, muted)}
      {pm ? label(380, 22, "VDD  " + V(d.vdd), white, 15) : ground(380, 333)}
      {!pm && line(380, 326, 380, 333, muted)}
      {pm && wire("M" + x + " 328V336", muted)}
      {dot(x, Y(32))}
      {dot(x, Y(326))}
      {dot(z, Y(326))}
      {route(x, 32, 46, u, d.ref / norm)}
      {source(x, Y(62), u)}
      {label(x - 25, Y(62) + 4, ac ? "iᵣ" : I(d.ref), u, 17, "end")}
      {label(x + 23, Y(62) + 4, "IREF", u, 13, "start")}
      {resist ? (
        <>
          {line(x, 78, x, 81, u)}
          {res(x, pm ? Y(109) : 81, 28, u)}
          {label(x - 19, Y(98), "R", u)}
        </>
      ) : (
        route(x, 78, cs ? 127 : 203, u, r.bottom.current / norm)
      )}
      {resist && line(x, 109, x, 127, u)}
      {route(z, 62, cs ? 127 : 203, c, o.i / norm)}
      {dot(z, Y(62), c, 4)}
      {label(
        z + 16,
        Y(62) + 5,
        (ac ? "测试  " : "Vout  ") + test,
        c,
        16,
        "start",
      )}
      {vector(z + 26, Y(94), false, c)}
      {label(
        z + 41,
        Y(94) + 5,
        ac ? "iₜ" : valid ? I(o.i) : "—",
        c,
        17,
        "start",
      )}
      {cs && (
        <>
          {imp(x, top, false, Number.isFinite(r.m0?.ro), u)}
          {imp(z, top, true, Number.isFinite(o.m3?.ro), c)}
          {label(x - 22, Y(top) + 4, "M0", u, 15, "end")}
          {label(z + 22, Y(top) + 4, "M3", c, 15, "start")}
          {line(x + 41, top, z - 41, top, g, 2)}
          {!wide && d.bias !== "manual" && (
            <>
              {line(x, rail, x + 66, top, g)}
              {dot(x, Y(rail), u)}
              {dot(x + 66, Y(top), g)}
            </>
          )}
          {resist && (
            <>
              {line(x, 80, x + 64, top, g)}
              {dot(x, Y(80), g)}
              {dot(x + 64, Y(top), g)}
            </>
          )}
          {label(
            (x + z) / 2 + 16,
            Y(top) - 10,
            "VB  " + V(signed(r.bias)),
            g,
            15,
          )}
          {route(x, 183, 243, u, d.ref / norm)}
          {route(z, 183, 243, c, o.i / norm)}
          {dot(x, Y(212), u)}
          {dot(z, Y(212), c)}
          {label(x - 14, Y(212) + 4, "VX " + V(signed(r.x)), u, 14, "end")}
          {label(z + 14, Y(212) + 4, "VY " + V(signed(o.y)), c, 14, "start")}
        </>
      )}
      {route(x, low + 28, 326, u, d.ref / norm)}
      {route(z, low + 28, 326, c, o.i / norm)}
      {imp(x, low, false, Number.isFinite(r.bottom.ro), u)}
      {imp(z, low, true, Number.isFinite(o.m2.ro), c)}
      {label(x - 24, Y(low) + 4, "M1", u, 15, "end")}
      {label(z + 24, Y(low) + 4, "M2", c, 15, "start")}
      {line(x + 41, low, z - 41, low, u, 2.4)}
      {line(x, gateY, x + 83, low, u, 2)}
      {dot(x, Y(gateY), u)}
      {dot(x + 83, Y(low), u)}
      {label(
        (x + z) / 2 + 15,
        Y(low) - 10,
        ac ? "vₓ" : (pm ? "VSG  " : "VGS  ") + V(r.gate),
        u,
        15,
      )}
      {!cs && (
        <>
          {label(x - 19, Y(151) + 4, pm ? "VREF" : "VREF", muted, 13, "end")}
          {label(x - 19, Y(172) + 4, V(signed(r.gate)), u, 16, "end")}
          {label((x + z) / 2 + 20, Y(low) + 25, "共栅节点 · IG = 0", muted, 13)}
          {label(
            z + 28,
            Y(low + 43),
            o.m2.region === "saturation"
              ? "饱和区"
              : o.m2.region === "cutoff"
                ? "截止"
                : "线性区",
            o.valid ? u : bad,
            13,
            "start",
          )}
          {label(
            (x + z) / 2,
            Y(115),
            adaptive
              ? "定性建立过程"
              : ac
                ? "小信号 · 交流地参考"
                : "I → V → I",
            white,
            18,
          )}
          {!ac && (
            <g transform={"translate(" + (x + 108) + " " + (Y(low) + 1) + ")"}>
              {wire("M0 -5l8 5 -8 5", u)}
            </g>
          )}
        </>
      )}
      {extra && (
        <g>
          {line(95, 32, x, 32, muted)}
          {line(95, 326, x, 326, muted)}
          {line(95, 32, 95, 51, g)}
          {source(95, Y(67), g)}
          {line(
            95,
            83,
            95,
            d.bias === "stack" || d.bias === "follower" ? 126 : 243,
            g,
          )}
          {(d.bias === "stack" || d.bias === "follower") && (
            <>
              {mos(95, Y(154), -1, g, pm, true)}
              {line(95, 115, 136, 154, g)}
              {dot(95, Y(115), g)}
              {line(95, 182, 95, 243, g)}
            </>
          )}
          {mos(95, Y(271), -1, g, pm, true)}
          {line(95, 228, 136, 271, g)}
          {dot(95, Y(228), g)}
          {line(95, 299, 95, 326, g)}
          {label(72, Y(110), d.bias === "follower" ? "VN" : "VB", g, 14)}
          {label(
            77,
            Y(271),
            d.bias === "scale" ? "K × " + fmt(d.scale) : "M5",
            g,
            13,
            "end",
          )}
          {d.bias === "follower" && (
            <>
              {mos(198, Y(190), 1, g, pm, true)}
              {line(95, 103, 157, 190, g)}
              {line(198, 32, 198, 162, g)}
              {line(198, 218, 198, 248, g)}
              {source(198, Y(264), g)}
              {line(198, 280, 198, 326, g)}
              {label(220, Y(232), "VB", g, 14)}
            </>
          )}
        </g>
      )}
      <Node
        target="vdd"
        title="VDD · 调电源电压"
        x={pm ? 380 : x + 34}
        y={17}
        w={146}
        h={30}
      />
      <Node
        target="ref"
        title="IREF · 调参考电流"
        x={x - 19}
        y={Y(62)}
        w={186}
        h={40}
      />
      <Node
        target="out"
        title="Vout · 调输出电压"
        x={z + 61}
        y={Y(62)}
        w={150}
        h={30}
      />
      <Node
        target={ratioKey(d)}
        title="Iout · 调复制比例"
        x={z + 68}
        y={Y(94)}
        w={132}
        h={31}
      />
      <Node
        target={ac && d.small ? "gm" : "w"}
        title={ac && d.small ? "M1 · 调跨导" : "M1 · 调参考管宽度"}
        x={x}
        y={Y(low)}
        w={104}
        h={65}
      />
      <Node
        target={ac && d.small ? "ro" : d.array ? "copies" : "w2"}
        title={
          ac && d.small
            ? "M2 · 调输出电阻"
            : d.array
              ? "M2 · 调并联数"
              : "M2 · 调输出管宽度"
        }
        x={z}
        y={Y(low)}
        w={104}
        h={65}
      />
      <Node
        target="ref"
        title="共栅电压 · 调参考电流"
        x={(x + z) / 2 + 15}
        y={Y(low) - 13}
        w={130}
        h={32}
      />
      {cs ? (
        <>
          <Node
            target={biasKey(d)}
            title="VB · 调上管偏置"
            x={(x + z) / 2 + 16}
            y={Y(top) - 13}
            w={136}
            h={32}
          />
          <Node
            target={biasKey(d)}
            title="VX · 调上管偏置"
            x={x - 42}
            y={Y(212)}
            w={120}
            h={32}
          />
          <Node
            target="out"
            title="VY · 调输出电压"
            x={z + 48}
            y={Y(212)}
            w={129}
            h={32}
          />
          <Node
            target={ac && d.small ? "gmP" : "w"}
            title={ac && d.small ? "M0 · 调跨导" : "M0 · 调参考管宽度"}
            x={x}
            y={Y(top)}
            w={96}
            h={67}
          />
          <Node
            target={ac && d.small ? "roP" : ratioKey(d)}
            title={ac && d.small ? "M3 · 调上管电阻" : "M3 · 调输出器件比例"}
            x={z}
            y={Y(top)}
            w={96}
            h={67}
          />
          {extra && (
            <Node
              target={biasKey(d)}
              title="调偏置发生器"
              x={95}
              y={Y(271)}
              w={142}
              h={71}
            />
          )}
          {resist && (
            <Node
              target="res"
              title="R · 调串联电阻"
              x={x}
              y={Y(100)}
              w={70}
              h={35}
            />
          )}
        </>
      ) : (
        <Node
          target="ref"
          title="VREF · 调参考电流"
          x={x - 53}
          y={Y(162)}
          w={121}
          h={54}
        />
      )}
    </>
  );
}

export function OtaCircuit({
  d,
  q,
  view,
  signal,
}: {
  d: Design;
  q: OtaPoint;
  view: string;
  signal: number;
}) {
  const ac = view === "小信号",
    sc = view === "短路跨导",
    test = view === "测 Rout",
    a = otaLinear(d, q);
  const probe = test ? a.test : sc ? a.sc : a.dm,
    delta = sc ? signal : test ? 0.001 : 0;
  const i1 = q.m1.current + (probe?.i1 ?? 0) * delta,
    i2 = q.m2.current + (probe?.i2 ?? 0) * delta,
    i4 = q.m4.current + (probe?.i4 ?? 0) * delta;
  const labelOut = sc
    ? "交流短路"
    : test
      ? "vₜ = 1 mV"
      : !q.unique
        ? "无唯一解"
        : V(q.vo);
  const path = (x: number, y: number, last: number, c: string, i: number) =>
    flow(
      "M" + x + " " + y + "V" + last,
      c,
      Math.max(0, Math.min(1, i / d.iss)),
    );
  return (
    <>
      {wire("M152 22H608M380 273V279M380 335V346", muted)}
      {label(380, 15, ac ? "交流地" : "VDD  " + V(d.vdd), white, 14)}
      {[0, 1].map((j) => {
        const x = j ? 535 : 225,
          s = j ? -1 : 1;
        return (
          <g key={j}>
            {dot(x, 22, g)}
            {path(x, 22, 47, g, j ? i4 : i1)}
            {path(x, 103, 142, g, j ? i4 : i1)}
            {path(x, 142, 175, b, j ? i2 : i1)}
            {ac
              ? acMos(x, 75, s * -1, g, true, false)
              : mos(x, 75, -s, g, true, true)}
            {ac
              ? acMos(x, 203, s, b, true, d.body)
              : mos(x, 203, s, b, false, false)}
            {label(
              x - s * (ac ? 94 : 28),
              70,
              ac ? "" : j ? "M4" : "M3",
              g,
              15,
              s === 1 ? "end" : "start",
            )}
            {label(
              x + s * (ac ? 88 : 35),
              194,
              ac ? "" : j ? "M2" : "M1",
              b,
              15,
              s === 1 ? "start" : "end",
            )}
            {path(x, 231, 255, b, j ? i2 : i1)}
            {flow("M" + x + " 255H380", b, Math.max(0, (j ? i2 : i1) / d.iss))}
            {wire("M" + (x - s * 41) + " 203H" + (x - s * 86), b)}
            {dot(x - s * 86, 203, b)}
            {label(
              x - s * 95,
              199,
              j ? "Vin₂" : "Vin₁",
              b,
              15,
              s === 1 ? "end" : "start",
            )}
            {label(
              x - s * 95,
              219,
              ac || test
                ? test
                  ? "0"
                  : j
                    ? "−vid/2"
                    : "+vid/2"
                : V(d.vcm + ((j ? -1 : 1) * (sc ? signal : d.vid)) / 2),
              white,
              15,
              s === 1 ? "end" : "start",
            )}
            {label(
              x - s * 75,
              45,
              ac ? (j ? "i₄" : "i₃") : I(j ? i4 : i1),
              g,
              16,
            )}
            {label(
              x - s * 76,
              257,
              ac ? (j ? "i₂" : "i₁") : I(j ? i2 : i1),
              b,
              16,
            )}
          </g>
        );
      })}
      {wire("M266 75H494M225 123H311V75", g, 2.3)}
      {dot(225, 123, g)}
      {dot(311, 75, g)}
      {label(380, 63, "PMOS · 1 ∶ 1", g, 14)}
      {label(380, 113, ac ? "vF" : "VF  " + V(q.f), g, 14)}
      {dot(535, 142, u, 4)}
      {wire("M535 142H639", u, 2.4)}
      {dot(639, 142, u)}
      {label(649, 138, "Vout", u, 15, "start")}
      {label(649, 158, ac ? "vo" : labelOut, white, 14, "start")}
      {dot(380, 255, u, 4)}
      {label(380, 244, ac ? "vₚ" : "VP  " + V(q.vp), u, 15)}
      {wire("M380 255V279", u, 2)}
      {ac ? (
        <>
          {res(380, 279, 56, u)}
          {label(413, 309, d.finite ? "RSS" : "∞", u)}
        </>
      ) : (
        <>
          {mos(380, 307, 1, u, false, true)}
          {label(408, 313, "M5", u, 15)}
          {label(322, 311, "VB₅", u, 14, "end")}
          {label(430, 312, I(q.m5.current), u, 16, "start")}
        </>
      )}
      {ground(380, 346)}
      {sc && (
        <>
          {wire("M590 142V166", u)}
          {ground(590, 166, u)}
          {label(380, 155, "Δi₄ − Δi₂", muted)}
          {label(380, 177, I((a.gm ?? 0) * delta), u, 17)}
        </>
      )}
      {test && (
        <>
          {source(603, 96, u)}
          {wire("M603 80V61M603 112V142", u)}
          {ground(603, 61)}
          {label(630, 103, "iₜ", u, 14)}
        </>
      )}
      <Node target="vdd" title="VDD · 调电源" x={380} y={15} w={135} h={28} />
      <Node
        target="vid"
        title="Vin₁ · 调差模输入"
        x={100}
        y={204}
        w={104}
        h={56}
      />
      <Node
        target="vid"
        title="Vin₂ · 调差模输入"
        x={660}
        y={204}
        w={104}
        h={56}
      />
      <Node
        target="vcm"
        title="VP · 调共模输入"
        x={380}
        y={243}
        w={150}
        h={35}
      />
      <Node
        target="wp"
        title="VF · 调镜像管宽度"
        x={380}
        y={110}
        w={130}
        h={35}
      />
      <Node
        target={d.clamped ? "out" : "clamped"}
        title="Vout · 调输出钳位"
        x={680}
        y={145}
        w={134}
        h={50}
      />
      <Node
        target={ac && d.finite ? "rss" : "iss"}
        title={ac && d.finite ? "RSS · 调尾阻" : "M5 · 调尾电流"}
        x={389}
        y={307}
        w={206}
        h={65}
      />
      {[225, 535].map((x, j) => (
        <g key={x}>
          <Node
            x={x}
            y={75}
            w={110}
            h={66}
            target={d.small ? "gmP" : "wp"}
            title={"M" + (j + 3) + (d.small ? " · 调跨导" : " · 调镜像管宽度")}
          />
          <Node
            x={x}
            y={203}
            w={108}
            h={66}
            target={d.small ? "gm" : "w"}
            title={"M" + (j + 1) + (d.small ? " · 调跨导" : " · 调输入管宽度")}
          />
        </g>
      ))}
    </>
  );
}

export function NetworkCircuit({
  d,
  m,
  view,
  ideal,
}: {
  d: Design;
  m: Mirror;
  view: string;
  ideal: boolean;
}) {
  const type = d.application,
    load = type === "load",
    gate = type === "cg",
    tail = type === "tail",
    cas = type === "cascode",
    sf = type === "sf";
  const dc = view === "直流",
    ac = view === "交流";
  return (
    <>
      {wire("M76 26H672M153 306H654", muted)}
      {label(380, 18, ac ? "交流地" : "VDD  " + V(d.vdd), white, 15)}
      {ground(380, 315)}
      {wire("M380 306V315", muted)}
      {load ? (
        <>
          {wire("M153 26V40M153 96V179", g)}
          {mos(153, 68, -1, g, true, true)}
          {wire("M153 120H215V68H472M215 68H194", g)}
          {dot(153, 120, g)}
          {dot(215, 68, g)}
          {source(153, 210, u)}
          {wire("M153 179V194M153 226V306", u)}
        </>
      ) : (
        <>
          {wire("M153 26V62M153 94V183M153 239V306", u)}
          {source(153, 78, u)}
          {mos(153, 211, -1, u, false, true)}
          {wire("M153 148H215V211H194", u, 2)}
          {dot(153, 148, u)}
          {dot(215, 211, u)}
        </>
      )}
      {label(112, load ? 211 : 82, I(d.ref), u, 14, "end")}
      {label(104, load ? 68 : 215, "Mᵣ", u)}
      {label(
        229,
        load ? 48 : 234,
        ac ? "交流地" : "VB  " + V(load ? d.vdd - m.r.gate : m.r.gate),
        u,
        14,
      )}
      {tail ? (
        <>
          {[410, 610].map((x) => (
            <g key={x}>
              {wire("M" + x + " 26v21m0 42v12m0 56v13H510", b)}
              {res(x, 47, 42, b)}
              {mos(x, 129, x === 410 ? 1 : -1, b)}
              {label(
                x + (x === 410 ? -65 : 65),
                133,
                x === 410 ? "Vin₁" : "Vin₂",
                b,
              )}
            </g>
          ))}
          {wire("M510 170V207M510 263V306", u)}
          {dot(510, 170, u)}
          {label(543, 190, "VP", u)}
          {ideal ? (
            <>
              {source(510, 235)}
              {wire("M510 207V219M510 251V263", u)}
            </>
          ) : (
            <>
              {mos(510, 235, 1, u, false, true)}
              {wire("M215 211H324V235H469", u, 2)}
            </>
          )}
          {label(540, 243, ideal ? "ISS" : I(m.o.i), u, 15, "start")}
        </>
      ) : (
        <>
          {load ? (
            <>
              {wire("M513 26V40M513 96V161", g)}
              {ideal ? (
                <>
                  {source(513, 68)}
                  {wire("M513 40V52M513 84V96", u)}
                </>
              ) : (
                mos(513, 68, 1, g, true, true)
              )}
            </>
          ) : sf ? (
            wire("M513 26V111", b)
          ) : (
            <>
              {wire("M513 26V43M513 85V111", b)}
              {res(513, 43, 42, b)}
              {label(541, 68, "RD", b)}
            </>
          )}
          {mos(513, load ? 189 : 139, 1, b)}
          {wire("M513 " + (sf ? 186 : 99) + "H632", b)}
          {dot(513, sf ? 186 : 99, b)}
          {label(645, sf ? 190 : 103, "Vout", b, 15, "start")}
          {load && wire("M513 96V161", g)}
          {sf || gate || cas ? (
            <>
              {wire("M513 167V205M513 261V306", u)}
              {ideal ? (
                <>
                  {source(513, 233)}
                  {wire("M513 205V217M513 249V261", u)}
                </>
              ) : (
                <>
                  {mos(513, 233, 1, u, false, true)}
                  {wire("M215 211H293V233H472", u, 2)}
                </>
              )}
              {gate ? (
                <>
                  {wire("M513 185H641", b)}
                  {label(665, 189, "Vin", b)}
                  {label(453, 142, "VB", b)}
                </>
              ) : (
                label(433, 142, cas ? "VB,cas" : "Vin", b)
              )}
              {label(545, 237, ideal ? "理想源" : I(m.o.i), u, 14, "start")}
            </>
          ) : (
            <>
              {wire("M513 " + (load ? 217 : 167) + "V306", b)}
              <g transform={"translate(0 " + (load ? 50 : 0) + ")"}>
                {wire(
                  "M278 139H339M351 139H472M339 125V153M351 125V153",
                  dc ? muted : b,
                )}
                {label(345, 115, dc ? "CB 开路" : "CB", b, 14)}
                {label(256, 143, "Vin", b, 14)}
                {wire("M400 139V160M400 202V211H" + (load ? 360 : 215), u)}
                {res(400, 160, 42, u)}
                {dot(400, 139, u)}
                {label(426, 184, "RB", u)}
                {load && label(335, 215, "VBₙ", u)}
              </g>
            </>
          )}
        </>
      )}
      {label(
        380,
        346,
        ac
          ? "交流等效 · 电源为交流地"
          : dc
            ? "直流偏置 · 耦合电容开路"
            : "参考电流  →  共栅电压  →  放大器偏置",
        muted,
        14,
      )}
      <Node target="vdd" title="VDD · 调电源" x={380} y={16} w={145} h={30} />
      <Node
        target="ref"
        title="IREF · 调参考电流"
        x={114}
        y={load ? 211 : 78}
        w={139}
        h={46}
      />
      <Node
        target="w"
        title="调参考管宽度"
        x={145}
        y={load ? 68 : 211}
        w={111}
        h={72}
      />
      <Node
        target="application"
        title="切换偏置对象"
        x={tail ? 510 : 513}
        y={tail ? 129 : load ? 189 : 139}
        w={tail ? 300 : 104}
        h={63}
      />
      <Node
        target="out"
        title="调镜像输出电位"
        x={tail ? 532 : 525}
        y={tail ? 191 : load ? 98 : sf ? 186 : 98}
        w={tail ? 102 : 145}
        h={30}
      />
      {(sf || gate || cas || tail) && (
        <Node
          target={ratioKey(d)}
          title="调输出偏流比例"
          x={529}
          y={234}
          w={148}
          h={59}
        />
      )}
      {!sf && !gate && !cas && !tail && (
        <>
          <Node
            target="rb"
            title="RB · 调偏置电阻"
            x={410}
            y={load ? 232 : 181}
            w={73}
            h={55}
          />
          <Node
            target="cb"
            title="CB · 调耦合电容"
            x={345}
            y={load ? 183 : 133}
            w={86}
            h={59}
          />
          <Node
            target="freq"
            title="Vin · 调信号频率"
            x={256}
            y={load ? 189 : 139}
            w={84}
            h={40}
          />
        </>
      )}
    </>
  );
}
export function Distribution({ d, m }: { d: Design; m: Mirror }) {
  const { branch } = useContext(Links);
  const xs = [1, ...d.branches],
    cols = xs.length;
  return (
    <>
      {wire("M38 32H722M38 312H722", muted)}
      {label(380, 22, "VDD  " + V(d.vdd), white, 15)}
      {wire("M380 312V326", muted)}
      {ground(380, 326)}
      {xs.map((k, i) => {
        const x = 66 + (i * 628) / (cols - 1),
          chosen = i === branch + 1,
          c = i ? (chosen ? g : b) : u;
        return (
          <g key={i}>
            {i === 0 ? (
              <>
                {source(x, 93, u)}
                {wire("M" + x + " 32V77M" + x + " 109V203", u)}
                {wire("M" + x + " 153h49v78h-8", u, 2)}
                {dot(x, 153, u)}
                {dot(x + 49, 191, u)}
                {wire("M115 191H653", u)}
              </>
            ) : (
              <>
                {wire("M" + (x - 41) + " 231V191", u)}
                {dot(x - 41, 191, u)}
                {dot(x, 108, c)}
                {flow("M" + x + " 108V203", c, Math.min(1, k / 4))}
                {label(x, 66, fmt(k) + " ×", chosen ? g : white, 15)}
                {label(x, 91, I((m.o.i * k) / m.r.n), c, 14)}
              </>
            )}
            {mos(x, 231, i ? 1 : -1, c, false, true)}
            {wire("M" + x + " 259V312", c)}
            {dot(x, 312, c)}
            {label(x, 285, i ? "M" + (i + 1) : "M1", c)}
            <Node
              target={i ? branchKey(i - 1) : "ref"}
              title={i ? "支路 " + i + " · 调复制倍数" : "IREF · 调参考电流"}
              x={x}
              y={174}
              w={94}
              h={258}
              selected={i ? chosen : undefined}
            />
          </g>
        );
      })}
      <Node target="vdd" title="VDD · 调电源" x={380} y={20} w={135} h={28} />
      {label(66, 66, "IREF", u, 14)}
      {label(146, 339, "VG  " + V(m.r.gate), u, 15)}
      {label(613, 339, "Vout  " + V(d.out), b, 15)}
      <Node
        target="ref"
        title="VG · 调参考电流"
        x={146}
        y={335}
        w={145}
        h={31}
      />
      <Node
        target="out"
        title="Vout · 调各路输出电位"
        x={613}
        y={335}
        w={145}
        h={31}
      />
    </>
  );
}
