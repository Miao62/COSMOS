<h1 align="center">COSMOS</h1>

<p align="center">
  <strong>数字与模拟 CMOS 交互实验室</strong><br>
  <a href="#模拟-cmos">模拟 CMOS</a> · <a href="#数字-cmos">数字 CMOS</a> · <a href="FOUNDATIONS.md">操作手册</a> · <a href="#本地运行">本地运行</a>
</p>

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/opening.png">
  <img width="100%" src="docs/images/cosmos.webp" alt="COSMOS 开场动画与 XOR2 工作台。输入组合变化时，导通路径和输出逻辑电平同步更新。">
</picture>

COSMOS 提供 21 个工作台，分为数字 CMOS 与模拟 CMOS 两个板块。功能涵盖晶体管级逻辑综合、器件建模、电路分析与系统设计。原理图、工作点、特性曲线和公式随电路参数同步更新。

开场动画从 **FLOW** 中的字母 O 展开，过渡到当前工作台。图中的异或门（XOR2）采用自动反相器模式，共含 14 只晶体管。高亮线路表示理想开关模型下的导通路径。

## CMOS Synthesis · 逻辑综合

根据布尔表达式生成互补的 PMOS 上拉网络和 NMOS 下拉网络，支持提取公因式、自动生成反相器和直接编辑晶体管连接。开关级仿真根据两组网络的实际连接计算真值表，并标记输出悬空（Z）及上下拉网络同时导通（X）两种状态。

<a href="docs/images/synthesis-workbench.png">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/synthesis.png">
    <img width="100%" src="docs/images/synthesis.webp" alt="提取公因式前后的 CMOS 网络。输入从 1000 切换为 1010 时，两种实现的输出均由高电平变为低电平。">
  </picture>
</a>

图中 `~(DA+DB+CA+CB)` 与 `~((A+B)·(C+D))` 在全部 16 组输入下的逻辑输出完全一致。提取公因式后，晶体管数量由 **16 只降至 8 只**，上拉网络的最大串联管数由 4 只降至 2 只。

## Amp Lab · 单级放大器

支持共源级、源极跟随器、共栅级、共源共栅级和互补共源级。通过低频小信号节点分析计算电压增益、有效跨导和输入输出电阻，可分别计入源极退化、沟道长度调制、体效应和外部负载。

[![共源级的两种 PMOS 负载。左图为二极管连接，右图为栅极接固定偏置的电流源负载。](docs/images/amp-loads.png)](docs/images/amp-workbench.png)

图中输入管跨导为 2 mS，源极退化电阻为 250 Ω。PMOS 由二极管连接改为电流源负载后，负载的小信号电阻由 497 Ω 增至 80 kΩ，节点电压增益由 **−0.6592 V/V 变为 −69.49 V/V**。

## Device Lab · 器件与小信号模型

根据 NMOS 和 PMOS 的几何尺寸、工艺参数和端口电压判定工作区，计算漏极电流、跨导、输出电阻和本征增益。支持沟道长度调制、体效应、恒流约束和双器件对照。器件剖面定性表示沟道形成与夹断过程。

<a href="docs/images/device-workbench.png">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/device.png">
    <img width="100%" src="docs/images/device.webp" alt="NMOS 恒流实验。过驱动电压从 450 mV 降至 225 mV，沟道宽度从 4 µm 增至 16 µm，跨导从 423 µS 增至 846 µS。">
  </picture>
</a>

在长沟道饱和区模型下，g<sub>m</sub> = 2|I<sub>D</sub>| / V<sub>OV</sub>。图中漏极电流保持在 95.2 µA，过驱动电压由 450 mV 降至 225 mV，沟道宽度由 4 µm 增至 16 µm，跨导由 **423 µS 增至 846 µS**。

## 模拟 CMOS

<table>
<tr>
  <td width="50%" valign="top">
    <a href="COSMOS-04-08.md"><strong>04 · 差分放大器</strong></a><br>
    <a href="docs/images/pair.png"><img src="docs/images/differential-pair.png" width="100%" alt="差分对的两路支路电流和电流转向曲线"></a><br>
    计算支路电流、差模增益和共模抑制比，分析源极退化与器件失配的影响。
  </td>
  <td width="50%" valign="top">
    <a href="COSMOS-04-08.md"><strong>05 · 电流镜与偏置</strong></a><br>
    <a href="docs/images/mirror.png"><img src="docs/images/mirror.png" width="100%" alt="基本电流镜及两种共源共栅电流镜的电压余量"></a><br>
    比较基本电流镜与两种共源共栅电流镜的复制误差、输出电阻和最低输出电压。
  </td>
</tr>
<tr>
  <td width="50%" valign="top">
    <a href="COSMOS-06-08.md"><strong>06 · 频率响应</strong></a><br>
    <a href="docs/images/miller.png"><img src="docs/images/miller.png" width="100%" alt="共源级的栅漏电容与三种频率响应曲线"></a><br>
    计算零极点、幅相响应和带宽，比较共源级节点方程解、米勒近似与主极点近似。
  </td>
  <td width="50%" valign="top">
    <a href="COSMOS-06-08.md"><strong>07 · 噪声</strong></a><br>
    <a href="docs/images/noise.png"><img src="docs/images/noise.png" width="100%" alt="差分对中尾电流源的输出噪声谱"></a><br>
    计算热噪声和闪烁噪声的输出贡献、输入等效噪声谱及指定频带内的噪声有效值。
  </td>
</tr>
<tr>
  <td width="50%" valign="top">
    <a href="COSMOS-06-08.md"><strong>08 · 反馈</strong></a><br>
    <a href="docs/images/feedback.png"><img src="docs/images/feedback.png" width="100%" alt="负反馈系统的信号框图和开环、闭环幅相响应"></a><br>
    分析四种负反馈组态的输入和输出阻抗，比较开环与闭环增益、带宽及阶跃响应。
  </td>
  <td width="50%" valign="top">
    <a href="ANALOG-09.md"><strong>09 · 运算放大器</strong></a><br>
    <a href="docs/images/ota.png"><img src="docs/images/ota.png" width="100%" alt="五管 OTA 的支路电流与差分输入的关系"></a><br>
    比较不同运放拓扑的增益、输出摆幅、压摆率和噪声，支持共模反馈分析。
  </td>
</tr>
<tr>
  <td width="50%" valign="top">
    <a href="ANALOG-10.md"><strong>10 · 稳定性与补偿</strong></a><br>
    <a href="docs/images/stability.png"><img src="docs/images/stability.png" width="100%" alt="两级 OTA 的米勒补偿支路和环路增益曲线"></a><br>
    计算环路增益、相位裕度和闭环极点，分析补偿电容与调零电阻对阶跃响应的影响。
  </td>
  <td width="50%" valign="top">
    <a href="ANALOG-12.md"><strong>12 · 带隙基准</strong></a><br>
    <a href="docs/images/reference.png"><img src="docs/images/reference.png" width="100%" alt="带隙基准电路及其输出电压随温度变化的残差"></a><br>
    分析自偏置电路的启动条件，计算带隙基准的温度系数和全温区输出电压峰峰值。
  </td>
</tr>
</table>

第 09、10、12 章的「共用 OTA」实验共享器件参数、补偿网络、偏置条件和 A/B 设计快照。

## 数字 CMOS

<table>
<tr>
  <td width="50%" valign="top">
    <a href="DIGITAL-FRONT.md"><strong>01 · 器件与缩放</strong></a><br>
    <a href="docs/images/digital-device.png"><img src="docs/images/digital-device.png" width="100%" alt="NMOS 开关的工作区和漏极电流曲线"></a><br>
    计算 MOS 开关电流和导通电阻，比较恒电场缩放前后的器件面积、电容与开关能耗。
  </td>
  <td width="50%" valign="top">
    <a href="DIGITAL-FRONT.md"><strong>05 · 反相器静态特性</strong></a><br>
    <a href="docs/images/inverter-vtc.png"><img src="docs/images/inverter-vtc.png" width="100%" alt="四种上拉结构的电压传输曲线"></a><br>
    比较四种上拉结构的电压传输特性，计算翻转电压、噪声容限和静态功耗。
  </td>
</tr>
<tr>
  <td width="50%" valign="top">
    <a href="DIGITAL-FRONT.md"><strong>06 · 开关与互连</strong></a><br>
    <a href="docs/images/interconnect.png"><img src="docs/images/interconnect.png" width="100%" alt="分段 RC 互连模型与各节点的阶跃响应"></a><br>
    计算开关延时和充放电能量，分析分布式 RC 互连与缓冲级数对传播延时的影响。
  </td>
  <td width="50%" valign="top">
    <a href="DIGITAL-LOGIC.md"><strong>07 · 组合逻辑</strong></a><br>
    <a href="docs/images/transmission-gate.png"><img src="docs/images/transmission-gate.png" width="100%" alt="传输门二选一多路选择器及输出波形"></a><br>
    分析互补逻辑门的导通路径与内部节点电荷，比较传输管和传输门的输出电平。
  </td>
</tr>
<tr>
  <td width="50%" valign="top">
    <a href="DIGITAL-SEQ.md"><strong>08 · 时序与锁存</strong></a><br>
    <a href="docs/images/flip-flop.png"><img src="docs/images/flip-flop.png" width="100%" alt="主从触发器内部节点与时钟波形"></a><br>
    显示锁存器再生与触发器采样过程，根据路径延时和时钟偏斜计算建立与保持裕量。
  </td>
  <td width="50%" valign="top">
    <a href="DIGITAL-SEQ.md"><strong>09 · 动态逻辑</strong></a><br>
    <a href="docs/images/domino.png"><img src="docs/images/domino.png" width="100%" alt="两级多米诺逻辑的预充电与求值波形"></a><br>
    分析预充电和求值阶段的电荷分享与保持器争用，显示多米诺逻辑的级联波形。
  </td>
</tr>
<tr>
  <td width="50%" valign="top">
    <a href="DIGITAL-MEMORY.md"><strong>10 · 存储器</strong></a><br>
    <a href="docs/images/sram.png"><img src="docs/images/sram.png" width="100%" alt="6T SRAM 单元和读静态噪声容限蝴蝶图"></a><br>
    模拟 DRAM 读写与恢复过程，计算 6T SRAM 在保持和读取状态下的静态噪声容限。
  </td>
  <td width="50%" valign="top">
    <a href="DIGITAL-MEMORY.md"><strong>13 · 时钟与 I/O</strong></a><br>
    <a href="docs/images/clock-tree.png"><img src="docs/images/clock-tree.png" width="100%" alt="时钟树的两条分支及其到达时间差"></a><br>
    估算时钟树分支延时与偏斜，分析电平匹配、三态总线争用和同步开关引起的地弹。
  </td>
</tr>
<tr>
  <td width="50%" valign="top">
    <a href="DIGITAL-LOGIC.md"><strong>16 · 设计方法</strong></a><br>
    <a href="docs/images/stick-diagram.png"><img src="docs/images/stick-diagram.png" width="100%" alt="AOI21 棒图中的扩散区、多晶硅和互连"></a><br>
    对照逻辑函数、棒图和器件连接，估算布线延时并验证查找表配置。
  </td>
  <td width="50%" valign="top">
    <a href="COSMOS-COURSES.md"><strong>综合 · 数字系统</strong></a><br>
    <a href="docs/images/path.png"><img src="docs/images/path.png" width="100%" alt="反相器与 NAND2 级联的负载及路径延时"></a><br>
    分析门尺寸与路径时序的关系，比较四种逻辑实现及多种单比特存储方式。
  </td>
</tr>
</table>

[跨章综合实验](COSMOS-COURSES.md)支持将路径延时与时钟约束传递到时序工作台，分别核算建立和保持裕量。

## 模型范围

各工作台采用开关级、长沟道、小信号或简化动态模型。计算结果适用于各实验列出的偏置条件和近似范围。当前版本不包含工艺角仿真、版图寄生提取或 DRC/LVS 签核。

## 本地运行

运行环境为 Node.js 24 和 npm。

```sh
git clone https://github.com/Miao62/COSMOS.git
cd COSMOS
npm ci
npm run dev
```

开发服务器地址为 [http://127.0.0.1:1420/](http://127.0.0.1:1420/)。`npm run standalone` 生成离线单文件 `dist/COSMOS.html`，`npm run desktop:run` 构建并启动 Electron 桌面版。

<details>
<summary>源码与测试</summary>

界面采用 React、TypeScript 和 SVG。主要模块包括[开场动画](src/components/Splash/)、[逻辑综合](src/core/)、[器件模型](src/device/physics.ts)、[小信号节点分析](src/amplifier/mna.ts)、[频域分析](src/spectral/)和[工作台接口](src/studio/API.md)。

```sh
npm run typecheck
npm test
npm run standalone
npm run test:course-ui
```

界面测试通过 Playwright Core 运行本地离线版。环境变量 `COSMOS_BROWSER` 用于指定 Chrome 或 Chromium 的可执行文件路径。

</details>
