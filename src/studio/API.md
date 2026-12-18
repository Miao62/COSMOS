# 交互工作台接口

## 入口与求解

- 类型见 `src/studio/types.ts`。每个 `Chapter` 有顺序固定的 `Lesson` 列表，每个实验有全局唯一 id、初值及 `solve(p)`。求解结果是包含电路、读数、曲线和公式的 `Model`。在 `src/studio/registry.ts` 关联工作区，`src/workspaces.ts` 维护章节号，`src/components/TopBar/find.ts` 补充检索别名。
- 数值统一采用 SI。枚举从 0 开始，开关用 0 和 1。`adjust(p,change)` 处理有依赖的编辑。计算函数只读输入，返回新对象。同一份引用可以重用对照模型，避免拖动时重算对照曲线。
- `state.ts` 的 `editSession` 按一次手势合并修改。`readLesson/putLesson` 管理参数、撤销、重做、命名副本、A/B、视图和探针。普通实验互相独立，共用实验以 share 为键。详见[共用 OTA](../analog/API.md)。
- `Transfer` 的 target 为实验 id 或工作区 id。命名复制先显示预览，接受后保留原设计。`digital/projects.ts` 保存综合器网络和尺寸副本。不要把可修改的网表引用当历史快照。

## 图形和操作

- `controls` 由 slider、toggle 和 choice 组成。`advanced` 控制是否收进本页的「更多参数」。`focus` 关联原理图器件、公式项、曲线和读数。数值输入接受工程前缀，`sharedScale` 保持传入设计在可见范围内并在拖动期间固定量程。
- `metrics` 前四项常显。对比按名称和单位配对。在 `changes.ts` 中仅为方向明确的单项目标定义增减偏好。失效值和单位不一致的项目不判优。`steps`、`insight`、`details` 用于展开推导和适用条件。
- `Graph.x` 按物理量递增。曲线可提供独立 x 和等长 y，缺失值用 NaN 形成断点。`probeValue` 在线性或对数轴上匹配真实横坐标，不跨越缺失区间。`legend=false` 供非单值轨迹。`pick`、`key` 与 markers 处理点选、键盘和拖动。`play` 图以秒为横轴时共享物理时间，`events` 提供逐相位停靠点。
- `diagram(ctx)` 返回 SVG 子树，默认视口 720 × 300。`src/studio/svg.tsx` 含 MOS、R、C、受控源、导线、节点、文字与分组。MOS 上下端点在 y ± 32，栅端默认 x − 42，翻转后 x + 42。导线 flow 取有符号电流，电流为零不画流动。电平、沟道导通和实际支路电流分别表达。

### 自适应显示

- `ScopeSplit` 同时用于 Amp、差分、电流镜、频率、噪声、反馈和本工作台。尺寸预算在 `src/studio/split.ts`。容器与工具栏使用 ResizeObserver，手动比例由实验 id 索引，不写入电路参数、快照或撤销历史。
- `Graph.kind` 标记双层 Bode 图和特殊路径。为 `plane` 提供轴名与读数就能保持两轴等比例。时序图各条线具有不同的 `offset` 时按波道绘制。普通图可单独查看并重算纵轴范围。
- `src/studio/chart.ts` 提供曲线变换、反算、刻度与标记布局。`logY` 仅对全正的连续量生效。可变采样点的解析曲线可用 `curveKey` 标识形状，必须包括影响整条曲线的所有量。自动对照跳过相同曲线，手选快照仍可对比。
- `Control.percent` 只改变显示和输入，模型保存比值。`Model.lead` 把指定的常用控件移到附加操作之前。`Model.report` 在参数下方和右栏读数视图提供同一张明细表。`FirstMove` 通过真实控件的 key 和图表名称定位。`Model.prompt` 用来提示纠正当前拓扑，等待用户选择后才改变设计。

## 物理计算

`src/digital/mos.ts` 使用 `src/device/channel.ts` 的器件分区。正幅值 `mos` 返回电流、跨导、输出电导、有效阈值和分区。`pass` 选择物理源端，返回从 a 到 b 的有符号常规电流并检查体偏置。`dc` 对单调净注入求静态点或解区间，`bisect` 要求有效区间，`rk4` 由调用方按稳定性条件选择步长。完整晶体管网络用 `Circuit`、`Fet`、`Net`、`Drive` 表达。局部等效和事件模型按章节说明保留各自假设。

`tests/studio.test.ts` 与 `tests/analog-curriculum.test.ts` 检查实验注册、画图和跨章参数。生产单文件生成后使用 `npm run test:course-ui` 验证交互和实际 SVG 排版。
