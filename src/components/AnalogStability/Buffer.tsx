import { Cap, Dot, Gnd, Mos, Source, Supply, T, Wire } from "../../studio/svg";
import {
  action,
  blue,
  choice,
  dim,
  gold,
  mint,
  type Ctx,
  type Lesson,
} from "../../studio/types";
import { sharedLesson } from "../../analog/design";
import { Arrow } from "./Circuit";

const structures = ["直接跨接", "源跟随", "共栅", "套筒内节点"];
const nodes = ["输出 A", "跟随器源端 B", "共栅源端 X", "M4 源端 S"];
const affected = [
  "E 的扰动经 Cc 直接注入 A，与跨导输出相抵。",
  "把 A 接到 M2 的栅。Cc 的电流先到低阻源端 B，不能经绝缘栅直接送回 A。",
  "把 Cc 接到共栅管的源端 X，M2 把反馈电流送到 E。E 的电压不再直接驱动 Cc。",
  "Cc 牵动 M4 源端 S，经 M4 到高阻节点 X。输出级栅端 X 与 Cc 分离。",
];
function First({ x = 140, y = 200 }: { x?: number; y?: number }) {
  return (
    <>
      <Wire
        d={`M${x - 103} ${y - 16}h33M${x - 103} ${y + 16}h33`}
        color={blue}
      />
      <path
        d={`M${x - 70} ${y - 36}v72l70 -36Z`}
        stroke={blue}
        strokeWidth={1.8}
        fill="#0b1928"
      />
      <T x={x - 56} y={y - 14} color={blue}>
        +
      </T>
      <T x={x - 56} y={y + 14} color={blue}>
        −
      </T>
      <T x={x - 40} y={y + 50} color={blue} size={13}>
        第一级
      </T>
    </>
  );
}
function Direct({ follow = false }: { follow?: boolean }) {
  return (
    <>
      <First />
      <Wire d="M140 200H455M497 168V104" color={blue} />
      <Mos x={497} y={200} color={blue} name="M1" id="stBuffer" />
      <Gnd x={497} y={232} />
      <Supply x={497} y={40} />
      <Source x={497} y={72} label="I₁" />
      <Wire d="M497 140H626" color={mint} />
      <Arrow x={625} y={140} color={mint} />
      <T x={648} y={140} color={mint}>
        A
      </T>
      <Dot x={497} y={140} color={mint} />
      <Dot x={195} y={200} />
      <T x={195} y={222} color={blue}>
        E
      </T>
      <Wire d="M195 200V121H227" color={gold} />
      <Cap x={259} y={121} horizontal label="Cc" color={gold} id="stBuffer" />
      {follow ? (
        <>
          <Wire d="M291 121H330V118H357" color={gold} />
          <Mos x={357} y={81} flip name="M2" color={mint} id="stBuffer" />
          <Supply x={357} y={36} />
          <Wire d="M357 36V49" />
          <Wire d="M357 113V119" color={mint} />
          <Dot x={357} y={118} color={gold} />
          <Source x={357} y={151} label="I₂" />
          <Gnd x={357} y={183} />
          <Wire d="M399 81H432V115H497" color={mint} />
          <Dot x={497} y={115} color={mint} />
          <T x={337} y={104} color={mint}>
            B
          </T>
          <T x={415} y={52} color={dim} size={12}>
            栅感测 A
          </T>
        </>
      ) : (
        <>
          <Wire d="M291 121H497" color={gold} />
          <Dot x={497} y={121} color={gold} />
          <Arrow x={387} y={121} color={gold} />
          <T x={391} y={98} size={13} color={gold}>
            直接前馈
          </T>
        </>
      )}
    </>
  );
}
function CommonGate() {
  return (
    <>
      <First />
      <Wire d="M140 200H348M348 200H475" color={blue} />
      <Mos x={517} y={200} name="M1" id="stBuffer" color={blue} />
      <Gnd x={517} y={232} />
      <Supply x={517} y={34} />
      <Source x={517} y={66} label="I₁" />
      <Wire d="M517 98V168" />
      <Wire d="M517 110H633" color={mint} />
      <Dot x={517} y={110} color={mint} />
      <Arrow x={632} y={110} color={mint} />
      <T x={653} y={110} color={mint}>
        A
      </T>
      <Supply x={348} y={34} />
      <Source x={348} y={66} label="I₃" />
      <Mos x={348} y={149} name="M2" p gate="Vb" color={mint} id="stBuffer" />
      <Wire d="M348 98V117M348 181V201" />
      <Source x={348} y={233} label="I₂" />
      <Gnd x={348} y={265} />
      <Dot x={348} y={200} color={blue} />
      <T x={328} y={184} color={blue}>
        E
      </T>
      <Wire d="M348 110H404M468 110H517" color={gold} />
      <Cap x={436} y={110} horizontal label="Cc" id="stBuffer" color={gold} />
      <Dot x={348} y={110} color={gold} />
      <T x={324} y={104} color={gold}>
        X
      </T>
      <T x={146} y={67} size={14} color={dim}>
        M2 固定栅偏置
      </T>
      <T x={146} y={94} size={13} color={mint}>
        从 X 向 E 传递电流
      </T>
    </>
  );
}
function Cascode() {
  return (
    <>
      <T x={23} y={25} anchor="start" size={13} color={dim}>
        全差分右半边 · 另一支对称
      </T>
      <Supply x={284} y={28} />
      <Source x={284} y={60} label="级联有源负载" />
      <Wire d="M284 92V112M284 176V195" color={blue} />
      <Mos x={284} y={144} gate="Vb" name="M4" color={mint} id="stBuffer" />
      <Mos x={284} y={227} gate="Vin" name="M2" color={blue} id="stBuffer" />
      <Gnd x={284} y={259} />
      <Supply x={497} y={28} />
      <Mos x={497} y={103} p name="M9" color={blue} id="stBuffer" />
      <Wire d="M497 28V71M497 135V195" />
      <Source x={497} y={227} label="I₂" />
      <Gnd x={497} y={259} />
      <Wire d="M284 103H455" color={blue} />
      <Dot x={284} y={103} color={blue} />
      <T x={260} y={95} color={blue}>
        X
      </T>
      <Wire d="M284 185H358M422 185H497" color={gold} />
      <Dot x={284} y={185} color={gold} />
      <T x={261} y={180} color={gold}>
        S
      </T>
      <Cap x={390} y={185} horizontal label="Cc" id="stBuffer" color={gold} />
      <Wire d="M497 185H653" color={mint} />
      <Dot x={497} y={185} color={mint} />
      <Cap x={596} y={227} color={mint} label="CL" />
      <Wire d="M596 185V195" color={mint} />
      <Dot x={596} y={185} color={mint} />
      <Gnd x={596} y={259} />
      <Arrow x={651} y={185} color={mint} />
      <T x={651} y={164} color={mint}>
        A
      </T>
      <T x={108} y={130} color={dim} size={13}>
        M4 栅固定
      </T>
      <T x={108} y={156} color={mint} size={13}>
        S 是低阻源端
      </T>
      <T x={108} y={242} color={dim} size={12}>
        尾结点为交流地
      </T>
    </>
  );
}

function Path({ kind, ctx }: { kind: number; ctx: Ctx }) {
  const captions = [
    [
      ["E", "A"],
      ["A", "E"],
    ],
    [
      ["E", "B"],
      ["A", "M2", "B", "E"],
    ],
    [
      ["E", "M2 漏"],
      ["A", "X", "M2", "E"],
    ],
    [
      ["X", "M9 栅"],
      ["A", "S", "M4", "X"],
    ],
  ][kind];
  return (
    <div className="stability-paths">
      {captions.map((cells, i) => (
        <div className="stability-flow" key={i}>
          <strong style={{ color: i ? mint : gold }}>
            {i ? "反馈" : "前馈"}
          </strong>
          {cells.map((label, k) => (
            <span key={k}>
              {k !== 0 && (
                <i>
                  {kind === 0 ||
                  (kind === 1 && !i) ||
                  (kind === 1 && i && k === 3) ||
                  (kind > 1 && i && k === 1)
                    ? "Cc →"
                    : "→"}
                </i>
              )}
              <button type="button" onClick={() => ctx.select("stBuffer")}>
                {label}
              </button>
            </span>
          ))}
          {!i && !!kind && <em>无直接 Cc 通路至 A</em>}
        </div>
      ))}
      <p className="stability-note">{affected[kind]}</p>
    </div>
  );
}

export const bufferLesson: Lesson = sharedLesson({
  id: "st-buffer",
  title: "隔断前馈",
  group: "补偿",
  question: "沿 Cc 走一遍，找出哪一个端点换了位置。",
  initial: { stBuffer: 1 },
  solve: (p) => {
    const kind = p.stBuffer ?? 1;
    return {
      model: "原理示意 · 未计算裕度",
      height: 290,
      controls: [
        choice("stBuffer", "补偿路径", structures, {
          defaultValue: 1,
          hint: "只切换示意图，不改动共享 OTA。",
        }),
      ],
      actions: structures.map((name, i) =>
        action(name, { stBuffer: i }, i === kind),
      ),
      metrics: [
        ["路径", structures[kind]],
        ["Cc 改接", nodes[kind]],
        [
          "直接前馈",
          kind ? "截断" : "存在",
          "",
          undefined,
          kind ? "ok" : "warn",
        ],
        ["数值解", "仅示意"],
      ],
      plots: [
        {
          title: "电流路径",
          x: [0],
          unit: "",
          lines: [],
          kind: "path",
          render: (ctx) => <Path ctx={ctx} kind={kind} />,
        },
      ],
      diagram: () =>
        kind <= 1 ? (
          <Direct follow={!!kind} />
        ) : kind === 2 ? (
          <CommonGate />
        ) : (
          <Cascode />
        ),
      formula:
        kind === 0
          ? "iC = s Cc (vE − vₒ)"
          : kind === 1
            ? "iC = s Cc (vE − vB)"
            : kind === 2
              ? "iC = s Cc (vₒ − vX)"
              : "iC = s Cc (vₒ − vS)",
      steps: [
        affected[kind],
        "Cc 两端电压的差决定补偿支路电流。对照原电路，辨认哪一端还能直接感受到 E 或 A。",
        kind
          ? "理想 MOS 栅不吸收低频导电电流。真实缓冲器仍有寄生电容、有限带宽和偏置电流。"
          : "直接跨接使 gm₂ 与 sCc 的输出电流方向相反，形成右半平面零点。",
        "本页只追踪连接，未对缓冲器建立完整节点方程。不能从示意图推断精确 PM、速度或所有零点。",
      ],
      terms: {
        Cc: "stBuffer",
        vE: "stBuffer",
        vB: "stBuffer",
        vX: "stBuffer",
        vS: "stBuffer",
      },
      insight:
        kind === 3
          ? "复用已有共栅管仍需核对内部摆幅和新极点。"
          : "减少直接前馈通常需要额外的器件、偏置或电压余量。",
      links: [
        { label: "回到两节点模型", send: { target: "st-miller", values: {} } },
      ],
    };
  },
});
