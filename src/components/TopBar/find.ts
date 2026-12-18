import { workspaces, type WorkspaceId } from "../../workspaces";
import { lessons } from "../../studio/registry";
import { experiments as diff } from "../DifferentialLab/DiffSidebar";
import { models } from "../../amplifier/topologies";
import { experiments as mirrors } from "../../mirror/model";
import { labs, type Chapter } from "../../spectral/catalog";
type Item = {
  workspace: WorkspaceId;
  lesson?: string;
  title: string;
  desc: string;
  tags: string;
};
const tags: Record<string, string> = {
  synthesizer: "PUN PDN 逻辑 综合器 布尔 真值表 网表 NAND AOI21 CMOS",
  "device-lab":
    "MOSFET 跨导 输出电阻 小信号 gm ro gmb 体效应 阈值电压 饱和区 W/L",
  path: "NAND2 寄存器 延迟 逻辑努力 提速 修复 setup hold",
  "logic-tour": "AOI21 LUT 0x15 布尔函数 等价验证",
  "one-bit": "动态 DRAM SRAM 一位信息 写入 保持 读出 断电",
  "switch-scale": "等场强 摩尔定律 缩放",
  "gate-net": "CMOS PUN PDN NAND NOR AOI OAI MUX XNOR XOR 网表 组合门",
  "sw-buffer": "反相器 缓冲器 尺寸 扇出",
  "sw-wire": "Elmore RC 分布 互连 串扰",
  "dynamic-pass": "自举 传输管 阈值",
  "mem-sense": "SA sense amplifier 正反馈 再生 失调",
  timing: "setup hold 违例 建立时间 保持时间 偏斜",
  "clock-tree": "时钟树 偏斜 抖动 jitter skew",
  lut: "FPGA 真值表 查找表 0x15",
  basic: "电流转向 尾电流 Vdiff 差模半电路",
  vp: "虚交流地 公共源极 源极跟随器",
  mismatch: "失调 失配 共模抑制比 CM-DM",
  wide: "低压 cascode low voltage 省阈值 余量",
  topology: "CVF CCF VCF VVF 四种反馈 电压 电流",
  rc: "拐点 H(s) 时间常数",
  pz: "全通 零极点 极零点 RHP LHP 相消 H(s)",
  ktc: "kT/C ADC 采样电容",
  "ota-chain": "运放 联调 增益 迁移率 偏置 恒跨导 恒gm 三组对照 整机 指标 功耗",
  "op-ota": "OTA 折叠式 套筒式 两级 全差分 五管 运放",
  "op-slew": "SR slew rate 大信号 压摆",
  "st-loop": "PM GM GX 暂态 振铃 交越 相位裕度 幅度裕度",
  "st-miller": "米勒 补偿 Cc Rz 极点分裂 调零",
  "ref-band": "Bandgap VBG 带隙 温度系数 PTAT CTAT",
  "ref-gm": "恒gm 自偏置 跨导 电流",
  "ref-link": "CMFB V/I 基准电压 基准电流",
};
const items: Item[] = workspaces.map((w) => ({
  workspace: w.id,
  title: w.title,
  desc: w.label,
  tags: tags[w.id] ?? "",
}));
function add(
  workspace: WorkspaceId,
  lesson: string,
  title: string,
  desc: string,
  hint = "",
) {
  items.push({
    workspace,
    lesson,
    title,
    desc,
    tags: [lesson, tags[lesson], hint].join(" "),
  });
}
for (const [id, { cn, name, lab }] of Object.entries(models))
  add("amplifier-lab", id, cn, name, lab);
for (const [id, [name, en, , hint]] of Object.entries(diff))
  add("differential-lab", id, name, en, hint);
for (const [id, [name, en, topic]] of Object.entries(mirrors))
  add("current-mirror-lab", id, name, en, topic);
for (const key of Object.keys(labs) as Chapter[])
  for (const [id, en, title, , formula, insight] of labs[key])
    add(`${key}-lab`, id, title, en, formula + " " + insight);
for (const { workspace, lesson } of lessons)
  add(workspace, lesson.id, lesson.title, lesson.group, lesson.question);
const norm = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/μ/g, "u")
    .replace(/[\s·_\-ー与和]/g, "");
export const catalogue = items.map((item) => {
  const course = workspaces.find((w) => w.id === item.workspace)!;
  const chapter =
    (course.section === "analog" ? "模拟" : "数字") + " " + course.code;
  const title = norm(item.title),
    desc = norm(item.desc);
  return {
    ...item,
    course,
    chapter,
    cn: title,
    en: desc,
    dict: norm([item.tags, chapter, course.label, course.title].join(" ")),
  };
});
export function searchCourses(raw: string) {
  const priority: Record<string, string[]> = {
    ota: ["op-ota", "ota-chain", "ota", "ref-link"],
    low: ["wide", "ref-low"],
    cmfb: ["op-cmfb", "ref-link"],
    pm: ["st-loop", "st-miller", "st-opt"],
    低压: ["wide", "ref-low"],
    带隙: ["ref-band", "ref-low"],
    振铃: ["st-loop", "st-miller"],
    补偿: ["st-miller", "st-opt", "st-loop"],
    电流镜: ["current-mirror-lab:basic", "current-mirror-lab:scaling"],
    反馈: ["loop", "topology"],
    数字: ["synthesizer"],
    hold: ["timing"],
    setup: ["timing"],
  };
  const first = priority[norm(raw)] ?? [];
  const words = raw.trim().split(/\s+/).map(norm).filter(Boolean);
  return catalogue
    .map((r) => {
      let score = 0;
      for (const w of words) {
        const i = Math.max(
          first.indexOf(r.lesson ?? r.workspace),
          first.indexOf(r.workspace + ":" + r.lesson),
        );
        const n =
          i >= 0
            ? 130 - i
            : r.cn === w || r.en === w
              ? 100
              : r.cn.startsWith(w) || r.en.startsWith(w)
                ? 65
                : r.cn.includes(w) || r.en.includes(w)
                  ? 45
                  : r.dict.includes(w)
                    ? 20
                    : 0;
        if (!n) return { ...r, score: 0 };
        score += n;
      }
      return { ...r, score };
    })
    .filter((r) => r.score)
    .sort((a, b) => b.score - a.score);
}
