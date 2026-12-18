import type { Lesson, Model } from "../../studio/types";
import { Icon } from "../Icon";

// Use the actual parameter key. Several controls can highlight the same
// transistor, so a node id alone would jump to the wrong slider.
export const starts: Record<
  string,
  [key: string, phrase: string, plot?: string]
> = {
  "switch-device": ["vds", "拖动[漏压]，看电流何时趋于平缓", "漏极电流"],
  "switch-pass": ["x", "提高[节点 X 的电压]，看电流何时归零", "传输电流"],
  "switch-scale": ["k", "增大[缩放因子 κ]，看开关能量怎样变", "开关能量"],
  inverter: ["vin", "调[输入电压]，看两股电流在哪里相等", "电流交点"],
  "dc-noise": ["noise", "增加[输入噪声]，看下一级能否恢复电平", "VTC"],
  switching: ["cl", "加大[负载电容]，看输出延迟多少", "响应"],
  "sw-size": ["ap", "只增加[上管宽度]，比较两级总延时", "两级路径"],
  "sw-power": ["freq", "提高[频率]，比较每次开关的能量", "能量"],
  "sw-wire": ["segments", "增加[分段数]，比较远端电压", "阶跃"],
  "sw-buffer": ["n", "改变[级数]，找总延时最低的位置", "级数搜索"],
  "sw-ring": ["n", "把[级数]改成偶数，看振荡能否维持", "传播事件"],
  "nand-stack": ["cx", "改变[内部电容]，再换最后翻转的输入", "节点电压"],
  effort: ["load", "增大[负载]，看延时和最优尺寸", "负载扫描"],
  pass: ["kind", "切换[传输管]，比较高低电平损失", "传输波形"],
  mux: ["shift", "错开[选通信号]，对照争用与高阻", "输出与控制"],
  "mux-styles": ["pull", "改变[上拉强度]，比较低电平和延时"],
  bistable: ["q0", "把[Q 初值]调到 QB 两侧，观察再生", "再生"],
  "seq-latch": ["t1", "拖动[D 边沿]，看锁存器何时关闭", "内部节点"],
  "seq-dff": ["t1", "移动[D 边沿]，比较锁存器和触发器", "锁存与触发"],
  "seq-schmitt": ["high", "改变[上阈值]，比较上扫和下扫", "迟滞回线"],
  timing: ["skew", "改变[时钟偏斜]，让两项裕量都非负", "路径两角"],
  "seq-window": ["data", "把[D 边沿]移到采样窗口两侧", "采样窗口"],
  "seq-borrow": ["arrival", "推迟[数据到达]，看下一级还剩多久", "两相窗口"],
  "seq-gating": ["en", "移动[使能边沿]，比较两路时钟", "门控脉冲"],
  "dynamic-pass": ["vt", "增大[阈值]，看 X 最后充到多高", "节点"],
  "dyn-hold": ["leak", "增大[漏电流]，还能保持多久？", "保持电压"],
  "dyn-bootstrap": ["cboot", "减小[自举电容]，还能传满摆幅吗？", "自举电压"],
  "dyn-register": ["delta", "改变[两相间隔]，找出数据抢跑的条件", "节点电压"],
  "dyn-cascade": ["tau1", "放慢[第一级]，看第二级会不会误放电", "节点电压"],
  "dyn-sharing": ["cu", "加大[内部电容]，看 X 会掉多少电压", "X 与 U"],
  "dyn-keeper": ["rk", "减小[保持器电阻]，X 还能拉低吗？", "争用"],
  "dyn-np": ["ta", "推迟[A 的边沿]，观察后级求值", "交替翻转"],
  "dyn-compare": ["mode", "切换[电路]，比较每拍耗能", "同极性输出"],
  dram: ["restore", "关闭[读后恢复]，再读一次比较信号", "二次读"],
  "mem-sense": ["vdiff", "调[输入差值]抵消失调，看判读时间", "再生与恢复"],
  sram: ["ax", "增强[访问管]，比较读 SNM 和写争用", "读 SNM"],
  "mem-array": ["row", "选择[行]，写一位后再激活整行"],
  "mem-rom": ["nand", "切换[阵列结构]，观察选中行的电平", "预充释放后"],
  "mem-flash": ["read", "改[读取电压]，看哪些位会误判", "阈值分布"],
  "io-pad": ["rp", "加大[串联电阻]，看门极能否充满", "输入电平"],
  "io-ttl": ["vm", "移动[翻转点]，同时满足两端的电平要求", "输入输出 VTC"],
  "io-bus": ["cl", "改变[总线电容]，再关掉两个驱动", "总线电压"],
  "io-bounce": ["spread", "让[输出错开] 50 ps，看地弹降低多少", "地弹"],
  "clock-tree": ["swap", "交换[发射和捕获端]，看偏斜怎样变化", "时钟到达"],
  "io-latchup": ["guard", "切换[保护环]，再注入一次过冲"],
  "method-map": ["domain", "切换[描述域]，核对同一组输入", "真值表"],
  stick: ["move", "移动[栅线]，再断开接触孔比较两类错误"],
  route: ["jog", "拖动[走线]，比较绕行前后的延迟", "绕线延迟"],
  flow: ["style", "切换[实现方式]，沿流程逐步核对"],
  path: ["k", "加宽[NAND2]，看两项时序裕量", "裕量"],
  "one-bit": ["hold", "写 1 后改变[等待时间]，再连续读两次"],
  "logic-tour": ["domino", "切换[输出极性]，逐行核对真值表", "逐行核对"],
  "op-spec": ["errDC", "收紧[静态误差]，看开环增益要多大", "增益预算"],
  "op-ota": ["vdiff", "拖动[差分输入]，看尾电流如何分配", "尾电流分配"],
  "op-telescope": ["outCm", "移动[输出共模]，让摆幅居中", "共模与摆幅"],
  "op-compare": [
    "opSecond",
    "切换[第二个结构]，比较相同功耗下的增益",
    "开环对比",
  ],
  "op-boost": ["opBoostN", "切换[下支增益增强]，看哪一支限制增益", "主级增益"],
  "op-cmfb": ["opCmI", "增加[共模电流偏差]，再接通反馈", "两端与平均"],
  "op-slew": ["stepV", "增大[输入阶跃]，看哪条支路先限流", "实际阶跃"],
  "op-error": ["commonDrive", "增加[共模扰动]，观察输出误差", "叠加输出"],
  "ota-chain": ["cl", "增大[负载电容]，再去第 10 章看稳定性", "阶跃"],
  "st-loop": ["beta", "改变[反馈系数]，看交越频率和相位裕度", "Bode"],
  "st-factors": ["stGain", "提高[开环增益]，看闭环根何时穿过虚轴", "根轨迹"],
  "st-single": ["cl", "增大[负载电容]，再与增大 Rₒ 比较", "Bode"],
  "st-miller": ["cc", "接入[补偿电容]，再调 Rz 移动零点", "Bode"],
  "st-buffer": ["stBuffer", "切换[隔离方式]，沿 Cc 追踪电流", "电流路径"],
  "st-load": ["cl", "拖动[负载电容]，比较两条 PM 曲线", "相位裕度"],
  "st-opt": ["targetPM", "设定[目标相位裕度]，寻找最快建立方案", "阶跃"],
  "ref-bias": ["bias", "切换[偏置方式]，看电流对供电有多敏感", "电流与供电"],
  "ref-self": ["refK", "改变[尺寸比 K]，数一数电流交点", "交点"],
  "ref-start": ["refStrength", "改变[启动强度]，看注入何时退出", "启动电流"],
  "ref-gm": ["mu", "把[迁移率]减半，比较电流与跨导", "跨导"],
  "ref-ptat": ["temp", "升高[温度]，看 R₁ 上的压降与电流", "PTAT 电流"],
  "ref-band": ["bgB", "给结压加[曲率]，再比较两种调节目标", "电压残差"],
  "ref-low": ["vdd", "降低[供电]，看哪条支路先失去余量", "供电下限"],
  "ref-error": ["bgVos", "注入[运放失调]，看输出偏向哪一边", "失调传递"],
  "ref-load": ["bgBypass", "接入[旁路电容]，比较纹波和恢复时间", "栅压扰动"],
  "ref-noise": ["noiseH", "提高[积分上限]，看哪个噪声源占主导", "源贡献"],
  "ref-precision": ["vdd", "降低[供电]，沿偏置路径检查启动条件", "局部电源"],
  "ref-link": ["cmScale", "改变[共模比例]，检查 OTA 的输入范围", "共模窗口"],
};

export function FirstMove({
  lesson,
  model,
  pick,
  hover,
}: {
  lesson: Lesson;
  model: Model | null;
  pick: (key: string, plot?: string) => void;
  hover: (s: string) => void;
}) {
  const cue = starts[lesson.id];
  const c = cue && model?.controls.find((t) => t.key === cue[0] && !t.disabled);
  if (model?.prompt)
    return (
      <div className="st-next">
        <Icon name="arrow" size={15} />
        {model.prompt.text}
      </div>
    );
  if (!c || !cue)
    return (
      <div>
        <Icon name="pulse" size={15} />
        {lesson.question}
      </div>
    );
  const [prefix, term, suffix] = cue[1].split(/[\[\]]/);
  const next = model?.plots.some((t) => t.title === cue[2])
    ? cue[2]
    : undefined;
  return (
    <div className="st-first">
      <Icon name="pulse" size={15} />
      <span>
        {prefix}
        <button
          type="button"
          aria-label={"定位参数 " + c.label}
          data-start={c.key}
          title={"定位 " + c.label + (next ? " · 查看" + next : "")}
          onPointerEnter={() => hover(c.focus ?? c.key)}
          onPointerLeave={() => hover("")}
          onClick={() => pick(c.key, next)}
        >
          {term}
        </button>
        {suffix}
      </span>
    </div>
  );
}
