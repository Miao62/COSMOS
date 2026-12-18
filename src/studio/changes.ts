import type { Metric } from "./types";
import { display } from "./state";

// An objective belongs to a named quantity, never to a physical unit. For
// example, a smaller setup margin is worse, a smaller delay is better, and
// a smaller clock skew has no unambiguous sign for setup AND hold.
const minimize = new Set([
  "小压差 Ron",
  "Cin",
  "Cdiff",
  "完整开关能量",
  "延时",
  "面积",
  "低电平 VOL",
  "输出低时功耗",
  "RC 半幅延时",
  "VOL",
  "静态功耗",
  "平均延时",
  "tPLH",
  "tPHL",
  "本级 tPLH",
  "本级 tPHL",
  "最坏路径",
  "前级延时",
  "本级输入",
  "总宽度",
  "供电能量",
  "总耗散",
  "平均功耗",
  "每操作能量",
  "同导能量",
  "漏电能量",
  "当前 t50",
  "远端 t50",
  "总延时",
  "单程延时",
  "通路 RC₅₀",
  "归一化 ΣW",
  "路径延迟",
  "过半延迟",
  "低态静流",
  "选择输入电容",
  "再生时间常数",
  "TG 半幅延时",
  "最小周期",
  "ICG 功率",
  "门控开销",
  "最大跌落",
  "漏掉的电荷",
  "VDD 补充能量",
  "动态门每拍",
  "动态门时延",
  "动态时钟能量",
  "所需电容",
  "再生用时",
  "再生 τ",
  "至 0.2 V",
  "低节点峰值",
  "达差分门限",
  "ΔV 建立",
  "字线 t50",
  "稳态争用电流",
  "地弹峰值",
  "当地总功率",
  "最慢 RC",
  "线容",
  "0.38 RC",
  "组合延迟",
  "每输入电容",
  "两节点能量",
  "当前 RC₅₀",
  "门面积",
  "每端寄生估值",
  "含基准功耗",
  "核心功耗",
  "总功耗",
  "额外功耗",
  "两支路功耗",
  "基准功耗",
  "输入积分噪声",
  "输入 RMS",
  "建立时间",
  "超调",
  "全温区峰峰",
  "ΔVₚ 峰峰",
  "撤载后恢复",
  "邻支峰值",
  "P 噪声 RMS",
  "旁支电流 RMS",
]);
const maximize = new Set([
  "低裕度 NML",
  "高裕度 NMH",
  "NML",
  "NMH",
  "VOH",
  "Setup",
  "Hold",
  "Setup 裕量",
  "Hold 裕量",
  "setup 裕量",
  "本段裕量",
  "直通余量",
  "初始裕量",
  "安全保持",
  "读取 SNM",
  "保持裕量",
  "低端余量",
  "高端余量",
  "最小余量",
  "余量下限",
  "每端可用摆幅",
  "单端 Vpp",
  "单端摆幅",
  "差分摆幅",
  "输入共模余量",
  "M2 余量",
  "M4 余量",
  "M5 余量",
  "M3 / M4 余量",
  "P 到地余量",
  "差模输入信噪比",
  "CMRR",
  "PSRR",
  "正弦频率上限",
]);
export type Delta = {
  label: string;
  before: string;
  after: string;
  difference: string;
  kind: "gain" | "cost" | "change";
  focus?: string;
};
export function changes(
  from: Metric[],
  to: Metric[],
  neutral = false,
): Delta[] {
  const list: Delta[] = [];
  for (const [label, current, unit, focus] of to) {
    const pair = from.find(
      (q) => q[0] === label && (q[2] ?? "") === (unit ?? ""),
    );
    if (!pair) continue;
    const old = pair[1],
      before = display(old, unit),
      after = display(current, unit);
    if (before === after) continue;
    const d =
      typeof current === "number" && typeof old === "number"
        ? current - old
        : NaN;
    const direction = neutral
      ? 0
      : maximize.has(label)
        ? 1
        : minimize.has(label)
          ? -1
          : 0;
    const directed = Number.isFinite(d) && direction !== 0;
    const kind = directed ? (direction * d > 0 ? "gain" : "cost") : "change";
    const difference = Number.isFinite(d)
      ? (d > 0 ? "+" : "") + display(d, unit, 4)
      : "";
    list.push({ label, before, after, kind, difference, focus });
  }
  const priority = [
    list.find((x) => x.kind === "gain"),
    list.find((x) => x.kind === "cost"),
  ];
  return Array.from(
    new Set([...priority.filter((x): x is Delta => !!x), ...list]),
  ).slice(0, 2);
}
