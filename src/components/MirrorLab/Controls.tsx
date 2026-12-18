import { useContext } from "react";
import {
  Links,
  Reading,
  biasKey,
  ratioKey,
  branchKey,
  type Knob,
} from "./Links";
import type { Snapshot } from "./session";
import {
  experiments,
  ratio,
  setRatio,
  type Design,
  type Mirror,
} from "../../mirror/model";
import { Slider, Seg } from "../DifferentialLab/DiffInspector";
import { Icon } from "../Icon";
import { fmt, db } from "../../amplifier/units";
import type { otaLinear, OtaPoint } from "../../mirror/ota";
type Keys = {
  [K in keyof Design]: Design[K] extends number ? K : never;
}[keyof Design];
export const apps = {
  cs: "共源 · 交流耦合",
  load: "共源 · 有源负载",
  sf: "源极跟随器",
  cg: "共栅级",
  tail: "差分对尾源",
  cascode: "Cascode 栅压",
};
export const generators = {
  auto: "优化偏置",
  scale: "尺寸缩放",
  resistor: "电阻自偏",
  stack: "二极管堆叠",
  diode: "单管二极管",
  follower: "源极跟随平移",
  manual: "外加偏置",
};
export function Controls({
  d,
  m,
  q,
  a,
  set,
  reset,
  history,
  save,
  saved,
  toDevice,
  tab,
  ideal,
  toggle,
}: {
  d: Design;
  m: Mirror;
  q: OtaPoint | null;
  a: ReturnType<typeof otaLinear> | null;
  set: (v: Design, branch?: number) => void;
  history: {
    canUndo: boolean;
    canRedo: boolean;
    move: (redo?: boolean) => void;
  };
  reset: () => void;
  save: (n: number) => void;
  saved: (Snapshot | null)[];
  toDevice: () => void;
  tab: string;
  ideal: boolean;
  toggle: (v: boolean) => void;
}) {
  const { id, small } = d,
    net = id === "network",
    gen = id === "generator",
    dist = id === "distribution",
    cs = d.circuit !== "basic",
    ota = id === "ota";
  const { branch, active } = useContext(Links);
  const put = (p: Partial<Design>) => set({ ...d, ...p });
  const settings = (
    k: Keys,
    l: string,
    min: number,
    max: number,
    step: number,
    unit = "",
    scale = 1,
    log = false,
    value = d[k],
    onChange?: (n: number) => void,
    knob: Knob = k === "w2" && onChange ? "ratio" : k,
  ) => (
    <Slider
      key={k + l}
      id={"mirror-" + knob}
      label={l}
      min={min}
      max={max}
      step={step}
      unit={unit}
      value={value}
      log={log}
      scale={scale}
      onChange={onChange ?? ((v) => put({ [k]: v }))}
    />
  );
  const geom = (k: Keys, l: string) => settings(k, l, 0.18, 80, 0.02, "µm");
  const ohm = (k: Keys, l: string) =>
    settings(k, l, 1, 5000, 0.1, "kΩ", 0.001, true);
  const gm = (k: Keys, l: string) => settings(k, l, 0.01, 10, 0.01, "mS", 1e3);
  const out = settings("out", "输出 Vout", 0, d.vdd, 0.001, "V");
  const vdd = settings(
    "vdd",
    "电源 VDD",
    0.6,
    3.3,
    0.01,
    "V",
    1,
    false,
    d.vdd,
    (vdd) => put({ vdd, out: Math.min(vdd, d.out) }),
  );
  const selector = (
    <select
      aria-label="偏置方案"
      data-knob="mirror-bias"
      value={d.bias}
      onChange={(ev) => put({ bias: ev.target.value as Design["bias"] })}
    >
      {Object.entries(generators).map(([k, s]) => (
        <option key={k} value={k}>
          {s}
        </option>
      ))}
    </select>
  );
  const failed = m.r.errors.some((s) => s.includes("无法"));
  const printable = (value: number, unit: string) =>
    failed ? "—" : fmt(value, unit);
  const limit =
    m.r.errors.length || m.min > d.vdd ? "—" : fmt(m.signed(m.min), "V");
  const stats: [string, string, Knob, string][] =
    a && q
      ? [
          [
            "短路 Gₘ",
            fmt(a.gm, "S"),
            small ? "gm" : "iss",
            small ? "调输入管跨导" : "调尾电流",
          ],
          [
            "Rout",
            fmt(a.rout, "Ω"),
            small ? "ro" : d.clm ? "lambda" : "l",
            small ? "调输出电阻" : d.clm ? "调沟道长度调制" : "调沟道长度",
          ],
          [
            "电压增益",
            fmt(a.gain, "V/V"),
            small ? "gmP" : "wp",
            small ? "调镜像管跨导" : "调镜像管宽度",
          ],
          [
            "单端 CMRR",
            fmt(db(a.cmrr), "dB"),
            d.finite ? "rss" : "vcm",
            d.finite ? "调尾阻" : "调输入共模",
          ],
        ]
      : dist
        ? [
            ["分配总电流", printable(m.totalOutput, "A"), "ref", "调参考电流"],
            [
              "支路 " + (branch + 1),
              printable(m.o.i, "A"),
              branchKey(branch),
              "调选中支路倍数",
            ],
            ["供电功耗", printable(m.power, "W"), "vdd", "调电源电压"],
            [
              "复制误差",
              printable(m.o.eps * 100, "%"),
              "out",
              "调各路输出电位",
            ],
          ]
        : [
            [
              "镜像电流",
              printable(m.totalOutput, "A"),
              ratioKey(d),
              "调复制比例",
            ],
            [
              "复制误差",
              printable(m.o.eps * 100, "%"),
              d.mis ? "dv" : "out",
              d.mis ? "调阈值失配" : "调输出电压",
            ],
            [
              "Rout",
              printable(m.o.rout, "Ω"),
              small ? "ro" : d.clm ? "lambda" : "l",
              small ? "调输出电阻" : d.clm ? "调沟道长度调制" : "调沟道长度",
            ],
            [
              d.pmos ? "最高输出" : "最低输出",
              limit,
              cs ? biasKey(d) : "ref",
              cs ? "调上管偏置" : "调参考电流",
            ],
          ];
  const ref = settings(
    "ref",
    "参考 IREF",
    Math.min(5, d.ref * 1e6),
    Math.max(500, d.ref * 1e6),
    1,
    "µA",
    1e6,
  );
  const ratioSlider =
    !d.array &&
    settings(
      "w2",
      "缩放比例 n",
      Math.min(0.05, ratio(d)),
      Math.max(10, ratio(d)),
      0.05,
      "×",
      1,
      false,
      ratio(d),
      (n) => set(setRatio(d, n)),
    );
  const polarity = !ota && !net && !dist && !gen && (
    <Seg
      items={{ n: "NMOS 下拉", p: "PMOS 上拉" }}
      value={d.pmos ? "p" : "n"}
      set={(k) => {
        if ((k === "p") !== d.pmos)
          put({
            pmos: k === "p",
            out: d.vdd - d.out,
            mob: k === "p" ? 100 : 200,
          });
      }}
    />
  );
  const modes = (
    <>
      <Seg
        items={{ device: "器件模式", small: "小信号模式" }}
        value={small ? "small" : "device"}
        set={(k) => put({ small: k === "small" })}
      />
      {small && (
        <>
          <div className="dx-note">直流按器件求解，仅替换交流参数。</div>
          {gm("gm", ota ? "gₘN" : "参考 gₘ₁")}
          {ohm("ro", ota ? "rₒN" : "rₒ₂")}
          {(cs || ota) && (
            <>
              {gm("gmP", ota ? "gₘP" : "上管 gₘ₃")}
              {ohm("roP", ota ? "rₒP" : "上管 rₒ₃")}
            </>
          )}
          {d.body && gm("gmb", "gₘᵦ")}
        </>
      )}
    </>
  );
  const firstMode = ota || id === "active";
  const mismatch = !ota && d.mis && (
    <div className="mx-group">
      <h4>仅改变输出管</h4>
      {settings("dv", "ΔVTH", -120, 120, 0.5, "mV", 1e3)}
      {settings("dk", "Δμ / μ", -30, 30, 0.5, "%", 100)}
      {d.clm && settings("lambda2", "λ₂", 0, 0.3, 0.005, "V⁻¹")}
    </div>
  );
  const bias =
    d.circuit === "wide" ? (
      <div className="mx-group">
        <h4>
          上管偏置 <span>VB {failed ? "—" : fmt(m.signed(m.r.bias), "V")}</span>
        </h4>
        {selector}
        {d.bias === "scale" &&
          settings("scale", "发生管 K′ / K", 0.05, 2, 0.01)}
        {d.bias === "resistor" &&
          settings("res", "串联电阻 R", 0, 9000, 10, "Ω")}
        {d.bias === "auto" &&
          settings("extra", "设计裕量", 0, 200, 1, "mV", 1e3)}
        {d.bias === "manual" &&
          settings(
            "vb",
            d.pmos ? "VDD − VB" : "外加 VB",
            0.1,
            d.vdd,
            0.001,
            "V",
          )}
      </div>
    ) : d.circuit === "cascode" ? (
      <div className="mx-group">
        <h4>
          上管偏置 <span>VB {failed ? "—" : fmt(m.signed(m.r.bias), "V")}</span>
        </h4>
        <div data-knob="mirror-bias">
          <Seg
            items={{ auto: "传统自偏", manual: "只调输出侧" }}
            value={d.bias === "manual" ? "manual" : "auto"}
            set={(bias) => put({ bias })}
          />
        </div>
        {d.bias === "manual" &&
          settings(
            "vb",
            d.pmos ? "VDD − VB" : "输出上管偏置",
            0.15,
            2,
            0.005,
            "V",
          )}
      </div>
    ) : null;
  const distribution = dist && (
    <div className="mx-group">
      <h4>
        输出支路 · {d.branches.length} / 6
        <button
          disabled={d.branches.length >= 6}
          onClick={() => put({ branches: [...d.branches, 1] })}
        >
          ＋ 添加支路
        </button>
      </h4>
      {d.branches.map((n, i) => (
        <div className="mx-branch" data-selected={branch === i} key={i}>
          {settings(
            "copies",
            "支路 " + (i + 1),
            0.1,
            8,
            0.1,
            "×",
            1,
            false,
            n,
            (k) =>
              set(
                { ...d, branches: d.branches.map((v, j) => (i === j ? k : v)) },
                i,
              ),
            branchKey(i),
          )}
          <button
            title={"移除支路 " + (i + 1)}
            aria-label={"移除支路 " + (i + 1)}
            disabled={d.branches.length < 2}
            onClick={() =>
              set(
                { ...d, branches: d.branches.filter((_, j) => j !== i) },
                branch > i ? branch - 1 : branch,
              )
            }
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
  const sizing = !dist && !ota && (
    <div className="mx-group">
      <div data-knob="mirror-array">
        <Seg
          items={{ direct: "尺寸比例", array: "单位阵列" }}
          value={d.array ? "array" : "direct"}
          set={(k) => put({ array: k === "array" })}
        />
      </div>
      {d.array ? (
        <>
          {settings("units", "参考并联数", 1, 10, 1)}
          {settings("copies", "输出并联数", 1, 16, 1)}
          {settings("series", "每串单位数", 1, 4, 1)}
        </>
      ) : (
        <details>
          <summary>
            输出器件 <span>W₂/L₂　{fmt(d.w2 / d.l2)}</span>
          </summary>
          {geom("w2", "输出宽度 W₂")}
          {geom("l2", "输出长度 L₂")}
        </details>
      )}
    </div>
  );
  const network = net && (
    <>
      <h4>偏置对象</h4>
      <select
        aria-label="偏置对象"
        data-knob="mirror-application"
        value={d.application}
        onChange={(ev) =>
          put({ application: ev.target.value as Design["application"] })
        }
      >
        {Object.entries(apps).map(([k, s]) => (
          <option key={k} value={k}>
            {s}
          </option>
        ))}
      </select>
      {!["cs", "load"].includes(d.application) && (
        <Seg
          items={{ mirror: "实际电流镜", ideal: "理想电流源" }}
          value={ideal ? "ideal" : "mirror"}
          set={(k) => toggle(k === "ideal")}
        />
      )}
    </>
  );
  const test =
    tab === "测阻" &&
    !ota &&
    settings("test", "测试电压 ±", 0.1, 30, 0.1, "mV", 1e3);
  return (
    <aside className="dx-right" data-focus={active}>
      <div className="dx-metrics">
        <div className="dx-row">
          <b>{ota ? "OTA · 小信号" : dist ? "分配读数" : "工作点读数"}</b>
          <div className="mx-history">
            <button
              aria-label="撤销"
              title="撤销 · Ctrl / ⌘ Z"
              disabled={!history.canUndo}
              onClick={() => history.move()}
            >
              <Icon name="undo" size={15} />
            </button>
            <button
              aria-label="重做"
              title="重做 · Ctrl / ⌘ Shift Z"
              disabled={!history.canRedo}
              onClick={() => history.move(true)}
            >
              <Icon name="redo" size={15} />
            </button>
            <button
              className="dx-reset"
              title="重置本实验，可撤销"
              onClick={reset}
            >
              重置
            </button>
          </div>
        </div>
        <div>
          {stats.map(([key, x, target, title]) => (
            <div key={key}>
              <Reading target={target} title={title}>
                <small>{key}</small>
                <strong>{x}</strong>
              </Reading>
            </div>
          ))}
        </div>
      </div>
      <div className="dx-scroll" key={id}>
        {firstMode && modes}
        {ota ? (
          <>
            {settings("vid", "差模 Vid", -80, 80, 0.1, "mV", 1e3)}
            {settings("vcm", "共模 VCM", 0.1, 2.4, 0.005, "V")}
            {settings("iss", "尾电流 ISS", 10, 600, 1, "µA", 1e6)}
            {d.finite && ohm("rss", "尾阻 RSS")}
            <div data-knob="mirror-clamped">
              <Seg
                items={{ open: "空载稳态", force: "外部钳位 Vout" }}
                value={d.clamped ? "force" : "open"}
                set={(s) => put({ clamped: s === "force" })}
              />
            </div>
            {d.clamped && out}
            {vdd}
            {settings("tailOv", "尾管 VOV₅", 0.05, 0.5, 0.005, "V")}
            <details>
              <summary>
                PMOS 镜像管 <span>W/L　{fmt(d.wp / d.lp)}</span>
              </summary>
              {geom("wp", "宽度 WP")}
              {geom("lp", "长度 LP")}
              {settings("vtP", "|VTH,P|", 0.2, 0.9, 0.01, "V")}
              {settings("muP", "μₚCₒₓ", 20, 400, 1, "µA/V²")}
            </details>
          </>
        ) : (
          <>
            {network}
            {polarity}
            {gen && bias}
            {id === "pvt" && mismatch}
            {id === "active" &&
              settings("amplitude", "输入调制幅度", 1, 90, 1, "%", 100)}
            {id === "scaling" && sizing}
            {cs ? out : ref}
            {test}
            {cs && !gen && bias}
            {cs && ref}
            {!dist && ratioSlider}
            {!cs && out}
            {distribution}
            {net && (
              <div className="mx-group">
                <h4>共源输入 · 交流耦合</h4>
                {settings("rb", "偏置电阻 RB", 1, 10000, 1, "kΩ", 0.001, true)}
                {settings(
                  "cb",
                  "耦合电容 CB",
                  0.1,
                  1000,
                  0.1,
                  "pF",
                  1e12,
                  true,
                )}
                {settings("freq", "频率", 0.1, 10000, 0.1, "kHz", 0.001, true)}
              </div>
            )}
            {id === "pvt" && (
              <>
                <Seg
                  items={{ fixed: "固定栅压", divider: "电源分压" }}
                  value={d.divider ? "divider" : "fixed"}
                  set={(k) => put({ divider: k === "divider" })}
                />
                {d.divider
                  ? settings("div", "分压系数", 0.01, 0.99, 0.01)
                  : settings("fixed", "固定偏置 VB", 0.15, 1.6, 0.005, "V")}
                {settings("temp", "全局温度", 250, 400, 1, "K")}
              </>
            )}
            {vdd}
            {id !== "pvt" && mismatch}
            {id !== "scaling" && sizing}
          </>
        )}
        {!firstMode && modes}
        <details>
          <summary>
            {ota ? "NMOS 输入管" : "参考器件"}
            <span>W₁/L₁　{fmt(d.w / d.l)}</span>
          </summary>
          {geom("w", "宽度 W₁")}
          {geom("l", "长度 L₁")}
          {settings("vt", "|VTH₀|", 0.18, 0.95, 0.005, "V")}
          {settings("mob", "μ Cₒₓ", 15, 700, 1, "µA/V²")}
          {d.clm &&
            settings("lambda", d.mis ? "λ₁" : "λ", 0, 0.25, 0.005, "V⁻¹")}
          <button className="dx-link" onClick={toDevice}>
            Device Lab ↗
          </button>
        </details>
        <div className="dx-note">
          {ota
            ? "尾阻 RSS 只影响交流解。"
            : dist
              ? "各路共用输出电位，功耗含参考支路。"
              : "供电功耗 " + printable(m.power, "W") + "，含参考与偏置支路。"}
        </div>
      </div>
      <div className="dx-save">
        {[0, 1].map((i) => {
          const slot = saved[i],
            name = i ? "B" : "A";
          const desc = slot
            ? experiments[slot.d.id][0] +
              " · " +
              fmt(slot.d.id === "ota" ? slot.d.iss : slot.d.ref, "A")
            : "";
          return (
            <button
              key={i}
              onClick={() => save(i)}
              title={
                slot ? "已存 " + desc + "，点击覆盖 " + name : "保存到 " + name
              }
              data-filled={!!slot}
            >
              <Icon name={slot ? "check" : "save"} size={14} />
              {slot ? "已存" : "保存"} {name}
            </button>
          );
        })}
      </div>
    </aside>
  );
}
