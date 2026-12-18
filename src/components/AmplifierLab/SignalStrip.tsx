import { useState, useEffect } from "react";
import type { SmallSignalResult, Values } from "../../amplifier/types";
import { fmt } from "../../amplifier/units";
export type Playback = { playing: boolean; speed: number; amplitude: number };
export function SignalStrip({
  v,
  r,
  play,
  set,
  visible,
  span,
}: {
  v: Values;
  r: SmallSignalResult;
  play: Playback;
  set: (p: Playback) => void;
  visible: boolean;
  span: number;
}) {
  const [phase, move] = useState(0.45);
  const { playing, speed, amplitude } = play;
  useEffect(() => {
    if (!playing || !visible) return;
    let id = 0,
      last = performance.now();
    function tick(now: number) {
      const dt = Math.min(now - last, 80);
      last = now;
      move((x) => (x + dt * speed * 0.0025) % (Math.PI * 2));
      id = requestAnimationFrame(tick);
    }
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing, speed, visible]);
  const vin = v.rsig === Infinity ? 0 : amplitude / (1 + v.rsig / r.rin);
  const limit = 0.1 * Math.max(0, v.vov);
  const vo = amplitude * (r.avTotal ?? 0);
  const wave = (out: boolean) =>
    Array.from({ length: 221 }, (_, i) => {
      const a = out ? Math.sign(vo) : Math.sign(vin);
      return (
        (i ? "L" : "M") +
        i * 2 +
        " " +
        (
          27 -
          Math.sin((i / 220) * 4 * Math.PI + phase) * a * (out ? 20 : 11)
        ).toFixed(2)
      );
    }).join("");
  return (
    <section className="al-signal">
      <div className="al-wave">
        <div>
          <span>vᵢₙ　{fmt(v.rsig === Infinity ? null : vin, "V")}</span>
          <span>vₒᵤₜ {fmt(r.avTotal === null ? null : Math.abs(vo), "V")}</span>
        </div>
        <svg
          data-phase={phase}
          viewBox="0 0 440 54"
          preserveAspectRatio="none"
          fill="none"
          strokeWidth={1.6}
        >
          <path d="M0 27H440" stroke="#334254" strokeDasharray="3 4" />
          {v.rsig !== Infinity && <path d={wave(false)} stroke="#7dbbff" />}
          {r.avTotal !== null && <path d={wave(true)} stroke="#5ec4d4" />}
        </svg>
        <button
          aria-label={playing ? "暂停" : "播放"}
          className="al-play"
          onClick={() => set({ ...play, playing: !playing })}
        >
          <svg width={16} height={16} viewBox="0 0 16 16" fill="currentColor">
            <path
              d={playing ? "M3 2h3v12H3zM10 2h3v12h-3z" : "M4 2l10 6-10 6z"}
            />
          </svg>
        </button>
        <button
          aria-label="单步"
          onClick={() => {
            set({ ...play, playing: false });
            move((x) => x + Math.PI / 12);
          }}
        >
          <svg width={16} height={16} viewBox="0 0 16 16" fill="currentColor">
            <path d="M2 3l8 5-8 5zM11 3h2v10h-2z" />
          </svg>
        </button>
        <select
          aria-label="速度"
          value={speed}
          onChange={(e) => set({ ...play, speed: +e.target.value })}
        >
          {[0.25, 0.5, 1, 2, 4].map((x) => (
            <option key={x} value={x}>
              {x}×
            </option>
          ))}
        </select>
        <select
          aria-label="信号源幅度"
          value={amplitude}
          onChange={(e) => set({ ...play, amplitude: +e.target.value })}
        >
          {[0.1, 0.5, 1, 2, 5, 10, 20, 50, 100, 200].map((x) => (
            <option key={x} value={x / 1000}>
              {x} mV
            </option>
          ))}
        </select>
      </div>
      <div className="al-caption">
        <span>低频准静态小信号演示，非瞬态 SPICE</span>
        {vin > limit ? (
          <b className="al-warn" role="alert">
            |vᵢₙ| 超过 0.1 VOV · 线性近似可能失效
          </b>
        ) : Math.abs(vo) * 2 > span ? (
          <b className="al-warn" role="alert">
            线性外推超过摆幅窗口
          </b>
        ) : (
          <span>
            独立纵轴 · 峰值　/　
            {r.avTotal === null
              ? "未驱动"
              : vo < 0
                ? "反相 180°"
                : vo > 0
                  ? "同相 0°"
                  : "零输出"}
          </span>
        )}
      </div>
    </section>
  );
}
