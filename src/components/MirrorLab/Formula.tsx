import { Seg } from "../DifferentialLab/DiffInspector";
import { fmt } from "../../amplifier/units";
import type { Design, Mirror } from "../../mirror/model";
import type { otaLinear } from "../../mirror/ota";
export function Formula({
  d,
  m,
  a,
  toDevice,
  toAmp,
  toDiff,
  level,
  show,
}: {
  level: string;
  show: (level: string) => void;
  d: Design;
  m: Mirror;
  a: ReturnType<typeof otaLinear> | null;
  toDevice: () => void;
  toAmp: () => void;
  toDiff: () => void;
}) {
  const { r, o } = m;
  const lam = d.clm,
    cas = d.circuit !== "basic",
    wide = d.circuit === "wide";
  let lhs = "Iout = n IREF",
    rhs = lam ? " × (1 + λ₂VDS₂) / (1 + λ₁VDS₁)" : "",
    value = fmt(o.i, "A");
  let steps = [
    "在饱和区，K = μCox W/L，ID = ½ K VOV²。二极管连接让 VDS = VGS。给定 IREF 后，对参考管的电流函数求逆即可得到 VGS。",
    "输出管用同一个 VGS 计算电流。忽略 λ 且阈值匹配时，Iout / IREF = K₂ / K₁ = n。",
    "启用 λ 后重新求解栅压。匹配时 ε = λ(VDS₂ − VDS₁)/(1 + λVDS₁)，两漏端电压相同可抵消这项误差。",
    "输出测试让参考支路保持不变，测量局部 ΔV / ΔI。复制准确只约束一个工作点，输出阻抗反映附近曲线的斜率。",
  ];
  let text =
    "参考电流增大时，参考节点充电，VGS 增大，M1 吸收更多电流，直到重新平衡。输出支路从自己的供电路径取电，栅线传递电压，直流栅电流为零。建立动画使用定性时间轴。";
  if (d.mis || !o.valid) {
    lhs = "Iout";
    rhs = " = f₂(VGS, VDS₂)";
    if (!o.valid)
      text += " 饱和公式在截止或线性区失效，图中用分段电流方程计算。";
  }
  if (d.id === "scaling" || d.id === "distribution") {
    steps.push(
      "参考并联 U 个单位，输出 P 个并联支路、每串 S 个单位时，等效比例近似 P/(U·S)。两参考单位配五输出单位得到 2.5 倍。",
    );
    text =
      "相同单位器件有利于抵消系统性工艺偏差。等长、多指和对称布局可以改善几何匹配，局部随机失配仍然存在。";
  }
  if (d.id === "distribution") {
    lhs = "Σ Iout";
    rhs = lam || d.mis || !o.valid ? " = Σ Iᵢ" : " = IREF × Σ nᵢ";
    value = fmt(m.totalOutput, "A");
    steps.push(
      "各路电流从各自的供电支路取得。相同输出电压下，每一路按自己的尺寸比复制电流，最后将各路相加。",
    );
  }
  if (d.id === "pvt") {
    text =
      "固定偏置下 VOV 从 200 mV 增至 250 mV，平方律电流变为 1.5625 倍。全局漂移可以被共同的栅压调整部分抵消，输出管的局部偏差和 IREF 本身的漂移仍会传到输出。";
    steps.push(
      "固定栅压电流 " +
        fmt(m.fixed.current, "A") +
        "，镜像电流 " +
        fmt(o.i, "A") +
        "。本实验给定 IREF，绝对参考源需要独立设计。",
    );
  }
  if (cas) {
    lhs = "Rout = rₒ₂ + rₒ₃";
    rhs = " + (gₘ₃ + gₘᵦ₃) rₒ₂ rₒ₃";
    value = fmt(o.rout, "Ω");
    steps = [
      "M2 的 rₒ₂ 作为上管 M3 的源极退化电阻，复用 D = 1 + (gₘ₃ + gₘᵦ₃ + 1/rₒ₃)rₒ₂，因而 Rout = rₒ₃D。",
      "在参考交流固定且衬底接地时，ΔVY/ΔVo = 1 / [1 + (gₘ₃ + gₘᵦ₃)rₒ₃ + rₒ₃/rₒ₂]。高本征增益时上管抑制核心器件的 VDS 变化。",
      "相同过驱动下，普通镜需 VOV。传统堆叠的 VX ≈ VTH + VOV，故最低输出为 VTH + 2VOV。低压镜把两支路内部节点一起降至约 VOV，最低输出降至 2VOV。",
    ];
    text =
      "输出电压扰动主要落在共栅管上，核心管仍有沟道长度调制。单独降低输出侧偏置会错开 VX 与 VY。低压镜改接 M1 栅极至参考栈顶，使两支路同时受 VB 控制。实际设计应在饱和边界之上留出裕量。";
    if (wide) {
      lhs = "VB";
      rhs = (
        {
          auto: " ≈ VGS₀ + VOV₁ + 裕量",
          scale: " = VTH + √(2IREF / K′)  (λ=0)",
          resistor: " = VG + IREF R",
          diode: " = VGS",
          stack: " = VGS₁ + VGS₀",
          follower: " ≈ VN − VGS,SF",
          manual: " · 外加偏置",
        } as const
      )[d.bias];
      value = fmt(r.bias, "V");
      steps.push(
        "固定电流，把发生管尺寸缩至 1/4，过驱动增至两倍。电阻自偏时在参考栈顶串入 R，令 IREF R ≈ VOV。跟随器用小电流近似平移一个阈值。",
      );
      text +=
        " 尺寸法消耗额外偏流，电阻法依赖阻值与 PVT。跟随平移只作忽略跟随管体效应的近似，堆叠偏压还需检查供电。";
    }
  }
  if (d.id === "active") {
    lhs = "iout";
    rhs = " = gₘ₂ iᵢₙ / (gₘ₁ + gds₁)";
    value = "Ai = " + fmt(m.ai);
    steps.push(
      "在直流平衡点附近，参考输入小信号电流先通过 1/(gₘ₁ + gds₁) 生成栅压，再由 gₘ₂ 转为输出电流。测试固定输出电压。",
    );
    text =
      "匹配且本征增益高时，可复制低频电流信号。此处忽略栅节点寄生电容，模型没有预测高频带宽。";
  }
  if (d.id === "network") {
    lhs = "vg / vin";
    rhs = " = s RB CB / (1 + s RB CB)";
    value = "";
    steps = [
      "先由已知 IREF 和复制比例设定偏置。差分对用镜像输出作尾源，源极跟随器与共栅级也可以用它建立静态电流。",
      "共源交流耦合时，直流由 RB 提供栅偏置，CB 隔断上游直流。理想偏置电压源直接接栅极会钳住交流变化。",
      "忽略信号源阻抗和栅寄生电容，交流下 RB 和 CB 形成高通，截止频率为 1/(2πRBCB)。",
    ];
    text =
      "偏置支路应该建立合适的静态电位，并且避免加载信号。此处按指定镜像输出电压计算可供偏流，整级增益交给对应实验室。";
  }
  if (a) {
    lhs = "Av = +Gₘ Rout";
    rhs = " ≈ +gₘ₁ (rₒ₂ ∥ rₒ₄)";
    value = "节点解 " + fmt(a.gain);
    steps = [
      "左输入减右输入为 vid。短路输出时，理想增量 Δi₁ = +gₘvid/2，Δi₂ = −gₘvid/2。左侧 M3 转成栅压后由 M4 复制，因此净上拉 Δi₄ − Δi₂ ≈ gₘvid。",
      "两输入交流置零，给输出施加 vₜ。求 VP 和 F 的联动，再取 Rout = vₜ/(δi₂ − δi₄)。左端二极管、右端高阻，不能直接套用对称半电路。",
      "无外部直流负载、匹配且有输出电导时，静态 Vo,Q = VF = VDD − |VSG₃|。若输出电导全为零，饱和方程不能唯一确定输出电压。",
      "共模增益近似 −(gₘN/gₘP)/(1 + 2gₘN RSS)。单端 CMRR = |ADM / ACM|。ICMR₀ 近似从 VGS₁ + VOV₅ 至 min(VDD, VF + VTH,N)。",
    ];
    text =
      "正差模使上拉增强、下拉减弱，右侧输出升高。短路测试的净电流由外部吸收。空载稳态会调整 Vout 满足 KCL。有限尾阻造成的共模响应能直接出现在单端输出。";
  }
  return (
    <section className={"dx-formula " + (level === "精简" ? "" : "expanded")}>
      <div className="dx-row">
        <div className="dx-equation">
          {lhs}
          <span className="change">{rhs}</span>
          {value &&
            "　" +
              (!a && r.errors.some((s) => s.includes("无法")) ? "—" : value)}
        </div>
        <Seg
          items={{ 精简: "精简", 推导: "推导", 物理: "物理解释" }}
          value={level}
          set={show}
        />
      </div>
      {level !== "精简" && (
        <div className="dx-explain">
          {level === "推导" ? (
            <ol>
              {steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          ) : (
            <p>{text}</p>
          )}
          <div className="dx-note">
            长沟道平方律教学模型 · PMOS
            使用正幅值，实际节点按地电位标注。交流参数与器件直流解分开。
            {a
              ? "增益近似适用于匹配、高本征增益的饱和区。"
              : m.errors.join(" · ")}
          </div>
          <div className="dx-links">
            <button onClick={toDevice}>Device Lab ↗</button>
            <button onClick={toAmp}>Amplifier Lab ↗</button>
            <button onClick={toDiff}>Differential Lab ↗</button>
          </div>
        </div>
      )}
    </section>
  );
}
