# 模拟 09、10、12 共用工作点和环路接口

## 设计状态

`design.ts` 中的 `sharedLesson` 为实验合并 `otaDefaults` 并标记 `share="ota"`。首次打开的共享实验设定起始电路。随后只补齐缺失键，保留原来配置。器件、电源、几何、负载、反馈、基准、补偿、目标、A/B 及历史同步更新。每个实验保留自己的视图、选中项和各曲线探针。独立预设题用普通 `Lesson`，仅在接受传递时更改共用设计。

| 字段 | 定义 |
| --- | --- |
| `topo` | 0 五管、1 全差分、2 套筒、3 折叠、4 两级 |
| `mode` | 0 器件，1 独立等效。等效下的电流仍用来做限流、静态功耗和电压预算 |
| `bias` | 0 恒流、1 电阻、2 自偏置恒跨导、3 PTAT、4 基准经电压电流转换 |
| `mu`、`ambient` | 前者只乘输入与参考管的 B，后者另启用温度近似 |
| `iss`、`i2`、`mirror` | 独立尾电流、第二级标称电流、参考支路到尾源的电流倍率 |
| `cl`、`crossLoad`、`cc`、`rz` | 外部负载（跨接时每个差模半电路取两倍）、跨接标志、补偿电容、串联调零电阻。Cc 为零时整条补偿支路断开 |
| `linkR`、`linkSecond` | 由 λ 和电流计算电阻、使第二级偏置跟随尾流 |
| `mirrorPole`、`parasitics` | 镜像快慢路径合成、按尺寸估算附加寄生 |

电阻、电容、时间、电流、温度均采用 SI。小信号正向增益按直流正号定义，负反馈在求和点实现。

## 从工作点到时间响应

1. `reference/ports.ts` 的 `referencePorts(p)` 返回镜像前的电流、缓冲前电压、功耗、两个端口的有效性和原因。给 CMFB 的电压先缩放，给电流镜的电压先做 V/I。CMFB 和 V/I 共用基准时只计一次带隙。
2. `operating(p)` 按实际连接选择端口。先看 `valid` 与 `reason`。无效时估算仅供定位失效原因。返回 `itail, id, i2, ifold, gm1, gm2, r1, r2, a0, gbw, inputC, cout, power, corePower, icmrLo, icmrHi, swing, swingDiff, margin` 等。摆幅为峰峰值。单端与全差分分列。
3. `network.ts` 的 `forward(p,o)` 生成完整的教学传递函数。`twoStage(gm1,gm2,r1,r2,c1,cl,cc,rz)` 消去两节点方程中的补偿导纳。五管或两级可启用镜像快慢路径，套筒和折叠可见内部节点极点。复根的实、虚部用 rad/s。
4. `loop.ts` 的 `assessLoop(A,beta)` 解开环与闭环根及交越。环路幅值平方和负实轴条件分别化为实多项式，用导数区间隔离正根，包括切触点。稳定性由闭环特征根决定。`analyzeLoop(A,beta,{lo,hi,count})` 另生成 Hz、dB、度的曲线。区分交越频率 gx、开环单位增益频率 unity、闭环半功率带宽 bw 和单主极点近似 gbw。
5. `stepAnalysis(h,{span,count,amplitude,band})` 求线性阶跃。建立时间依误差带的最后越界判定。高 Q 时先界定残余包络再检查振荡，不用首个进入误差带的样本替代。大信号对照另用 `opamp/slew.ts` 的限流与电压边界模型。无有限交越或无法确定建立时，读数留空。
6. `chain.ts` 的 `dashboard(p)` 收集增益、误差、摆幅、速度、噪声和功耗。选中受控条件后按同一组独立测试目标对比，不给综合分数。`fixture(i)` 仅返回输入参数。预期数值在 `tests/analog-golden.ts`。

## 路由与发送

工作点用 `op-ota`，环路用 `st-loop`，参考电流用 `ref-gm`，跨章对照用 `ota-chain`。同一颗 OTA 的跳转传空 `values`，可附 `focus`。复制设计时传实际参数。其他入口包括 `current-mirror-lab` 的 ref、ratio、vdd，`differential-lab` 的 vdiff、vcm、iss、vdd 和 `amplifier-lab` 的 gm、ro、rd、topo 等。外部放大级 topo 取 0 共源、1 跟随、2 共栅、3 共源共栅，与运放结构编号分开。

电路与边界详见 [运放](../../ANALOG-09.md)、[稳定性](../../ANALOG-10.md) 和 [基准](../../ANALOG-12.md)。
