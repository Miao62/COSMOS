<h1 align="center">COSMOS</h1>

<p align="center">
  <strong>数字与模拟 CMOS 交互实验室</strong><br>
  <a href="#本地运行">本地运行</a>　·　<a href="FOUNDATIONS.md">操作手册</a>　·　<a href="COSMOS-COURSES.md">更多实验</a>
</p>

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/opening.png">
  <img width="100%" src="docs/images/cosmos.webp" alt="COSMOS 展开为 Constellation Operating System of MOSFETs。FLOW 的 O 放大，露出 XOR2 的晶体管电路。切换真值表，导通路径随输入改变。">
</picture>

<p align="center"><strong>F</strong>ormulating <strong>L</strong>ogic, <strong>O</strong>rchestrating <strong>W</strong>orlds.</p>

**FLOW** 里的 **O** 逐渐放大，露出一个由 14 只晶体管组成的异或门。选中 **XOR2**，点真值表里的 `01`，沿着亮起的线路，看看输出端的 `1` 从哪儿来。

换成你自己设计的电路，再点左上角的 **COSMOS**。开场会重播，这回 **O** 里出现的就是你的作品。

## CMOS Synthesis · 16 管变 8 管

把 `~(DA+DB+CA+CB)` 粘到 **数字 CMOS → CMOS** 顶部的公式栏，按回车。等上拉和下拉网络画好，点左下角的 **Factored**，看看哪些支路合并了。

<a href="docs/images/synthesis-workbench.png">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/synthesis.png">
    <img width="100%" src="docs/images/synthesis.webp" alt="同一逻辑函数提取公因式前后的晶体管网络。输入从 1000 切到 1010，左右两图同时从上拉导通切换为下拉导通。点击查看完整工作台。">
  </picture>
</a>

新公式是 `~((A+B)·(C+D))`。提取公因式后，**晶体管少了一半，16 行真值表一行都没变。**

在真值表里从 `1000` 切到 `1010`，只有 C 变了。看右图，经过 C、D 的上拉路径断开，A、C 控制的两只 NMOS 把输出接到了地。

## Amp Lab · 一根线，增益差 105 倍

在 **模拟 CMOS → 03 放大** 选 **Common Source**。保留默认的小信号参数，把负载从 **Diode-Connected PMOS** 切到 **PMOS Current Source**。盯住上面那只管子的金色栅极连线。

[![共源级的两种 PMOS 负载。左图栅漏短接，节点增益为 −0.6592 V/V。右图栅极接固定偏置，节点增益为 −69.49 V/V。点击查看完整工作台。](docs/images/amp-loads.png)](docs/images/amp-workbench.png)

左图把栅极接回漏极。输出电压一升高，PMOS 供给的电流就减小，抑制输出继续上升。右图把栅极接到固定偏置，负载的小信号电阻从 **497 Ω** 升到 **80 kΩ**。同样输入 1 mV，输出幅值从 **659 µV** 变成 **69.5 mV**，相差约 **105 倍**。

把鼠标移到增益公式里的 **Z<sub>P</sub>** 或 **r<sub>o2</sub>** 上，电路中对应的部分会亮起来。这两次，输入管的跨导 **gₘ** 都是 **2 mS**。

## Device Lab · 电流不变，跨导翻倍

刚才的 gₘ 是直接给定的。如果不增加偏置电流，能把它做大吗？

到 **模拟 CMOS → 02 器件**，点 **恒流降 VOV**。两只 NMOS 从同一个工作点出发，左边保留原样，右边锁住漏极电流，逐渐降低栅压。

<a href="docs/images/device-workbench.png">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/device.png">
    <img width="100%" src="docs/images/device.webp" alt="右侧 NMOS 的剖面和读数。漏极电流保持 95.2 µA，过驱动电压从 450 mV 降到 225 mV，宽度从 4 µm 增到 16 µm，跨导从 423 µS 升到 846 µS。点击查看完整工作台。">
  </picture>
</a>

在这个长沟道饱和区模型里，**gₘ = 2I<sub>D</sub> / V<sub>OV</sub>**。电流保持 **95.2 µA**，过驱动电压减半，跨导就从 **423 µS** 翻到 **846 µS**。再看剖面右侧的 W。为维持同样的电流，沟道宽度要从 **4 µm** 增至 **16 µm**。

分别点两只管子的 **gₘ** 读数。给两边栅极同样的 **+10 mV** 扰动，哪一只的漏极电流变化更大？

## 本地运行

准备 Node.js 24 和 npm，在终端运行以下命令。

```sh
git clone https://github.com/Miao62/COSMOS.git
cd COSMOS
npm ci
npm run dev
```

打开 [COSMOS 工作台](http://127.0.0.1:1420/)。按 **Ctrl + K** 可直接搜索实验。想离线使用，运行 `npm run standalone` 后双击 `dist/COSMOS.html`。桌面版可用 `npm run desktop:run` 从源码启动。

<details>
<summary>更多实验与模型说明</summary>

- [逻辑综合、放大器与器件操作手册](FOUNDATIONS.md) · [两条三分钟实验路线](COSMOS-COURSES.md)
- 数字 CMOS　[器件与互连](DIGITAL-FRONT.md) · [组合逻辑](DIGITAL-LOGIC.md) · [时序与动态逻辑](DIGITAL-SEQ.md) · [存储与系统设计](DIGITAL-MEMORY.md)
- 模拟 CMOS　[差分与电流镜](COSMOS-04-08.md) · [频率、噪声与反馈](COSMOS-06-08.md) · [运放](ANALOG-09.md) · [稳定性](ANALOG-10.md) · [偏置与基准](ANALOG-12.md)

开场录自工作台。三张实验图用 COSMOS 生成的电路、剖面和读数重新排版，点击可看完整界面。FLOW 显示理想开关的导通路径，放大器演示采用低频小信号模型，器件剖面为定性示意。实际芯片设计仍需结合工艺模型和寄生参数验证。

</details>

<details>
<summary>源码与验证</summary>

界面使用 React、TypeScript 和 SVG。可以从[开场动画](src/components/Splash/)、[逻辑综合器](src/core/)、[放大器节点分析](src/amplifier/mna.ts)和[器件模型](src/device/physics.ts)读起。

```sh
npm run typecheck
npm test
npm run standalone
npm run test:course-ui -- browser amplifier-browser device-browser
```

最后一条命令验证上面的三个工作台。去掉 `--` 及其后的参数即可运行全部界面测试。浏览器测试使用 Playwright Core，可通过 `COSMOS_BROWSER` 指定 Chrome 或 Chromium 的可执行文件路径。

</details>
