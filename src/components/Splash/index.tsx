import { animatePortal } from "./aperture";
import { useLayoutEffect, useRef, useState } from "react";
import {
  SPLASH_TOTAL_MS,
  sampleCosmosSplash,
  type PortalOrigin,
} from "./motion";

const MOTTO_WORDS = [
  "Formulating",
  "Logic,",
  "Orchestrating",
  "Worlds.",
] as const;

function preference() {
  try {
    return localStorage.getItem("cosmos.fast") === "1";
  } catch {
    return false;
  }
}

export const fastStart = () =>
  preference() || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function lerpChannel(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * Math.max(0, Math.min(1, t)));
}

function measureCapitalO(
  oEl: HTMLElement | null,
  stageW: number,
  stageH: number,
): PortalOrigin {
  if (!oEl) {
    return {
      ox: stageW * 0.5,
      oy: stageH * 0.52,
      rx0: 6.5,
      ry0: 7.8,
      stroke0: 1.8,
    };
  }
  const rect = oEl.getBoundingClientRect();
  const cs = getComputedStyle(oEl);
  const fontSize = parseFloat(cs.fontSize) || 17;

  let inkAscent = fontSize * 0.72;
  let inkDescent = 0;
  let inkWidth = rect.width * 0.86;
  let fontAscent = fontSize * 0.88;
  let fontDescent = fontSize * 0.24;

  const measureCtx = document.createElement("canvas").getContext("2d");
  if (measureCtx) {
    measureCtx.font = `${cs.fontWeight || "500"} ${fontSize}px ${cs.fontFamily || "Inter, sans-serif"}`;
    const m = measureCtx.measureText("O");
    if (m.actualBoundingBoxAscent) inkAscent = m.actualBoundingBoxAscent;
    if (Number.isFinite(m.actualBoundingBoxDescent))
      inkDescent = m.actualBoundingBoxDescent;
    if (m.actualBoundingBoxLeft + m.actualBoundingBoxRight > 0) {
      inkWidth = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
    }
    if (m.fontBoundingBoxAscent) fontAscent = m.fontBoundingBoxAscent;
    if (m.fontBoundingBoxDescent) fontDescent = m.fontBoundingBoxDescent;
  }

  const inkHeight = inkAscent + inkDescent;
  const leadingTop = (rect.height - (fontAscent + fontDescent)) * 0.5;
  const baselineY = rect.top + leadingTop + fontAscent;
  const inkTop = baselineY - inkAscent;
  const inkBottom = baselineY + inkDescent;

  const ox = rect.left + rect.width * 0.5;
  const oy = Number.isFinite(inkTop + inkBottom)
    ? (inkTop + inkBottom) * 0.5
    : rect.top + rect.height * 0.5;

  const stroke0 = Math.max(1.35, fontSize * 0.115);
  const rx0 = Math.max(4, inkWidth * 0.5 - stroke0 * 0.45);
  const ry0 = Math.max(5, inkHeight * 0.5 - stroke0 * 0.45);

  return { ox, oy, rx0, ry0, stroke0 };
}

// Pure multi-layer SVG horizontal self-glow bar (zero CSS/SVG blur filters -> locked 120fps)
function LuminousBar({ side }: { side: "left" | "right" }) {
  const coreId = `cosmos-bar-core-${side}`;
  const midId = `cosmos-bar-mid-${side}`;
  const outerId = `cosmos-bar-outer-${side}`;
  return (
    <svg
      className="flow-bar-svg"
      viewBox="0 0 38 14"
      width="38"
      height="14"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id={outerId}
          x1="1"
          y1="7"
          x2="37"
          y2="7"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#82bef8" stopOpacity="0" />
          <stop offset="28%" stopColor="#89c1f6" stopOpacity="0.16" />
          <stop offset="50%" stopColor="#94cbfa" stopOpacity="0.22" />
          <stop offset="72%" stopColor="#89c1f6" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#82bef8" stopOpacity="0" />
        </linearGradient>
        <linearGradient
          id={midId}
          x1="2"
          y1="7"
          x2="36"
          y2="7"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#89c1f6" stopOpacity="0" />
          <stop offset="22%" stopColor="#8ec4f7" stopOpacity="0.34" />
          <stop offset="50%" stopColor="#9fd1fc" stopOpacity="0.44" />
          <stop offset="78%" stopColor="#8ec4f7" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#89c1f6" stopOpacity="0" />
        </linearGradient>
        <linearGradient
          id={coreId}
          x1="2"
          y1="7"
          x2="36"
          y2="7"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#89c1f6" stopOpacity="0" />
          <stop offset="18%" stopColor="#8ec4f7" stopOpacity="0.88" />
          <stop offset="50%" stopColor="#9fd1fc" stopOpacity="1" />
          <stop offset="82%" stopColor="#8ec4f7" stopOpacity="0.88" />
          <stop offset="100%" stopColor="#89c1f6" stopOpacity="0" />
        </linearGradient>
      </defs>
      <line
        x1="1"
        y1="7"
        x2="37"
        y2="7"
        stroke={`url(#${outerId})`}
        strokeWidth="7.5"
        strokeLinecap="round"
      />
      <line
        x1="2"
        y1="7"
        x2="36"
        y2="7"
        stroke={`url(#${midId})`}
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <line
        x1="2"
        y1="7"
        x2="36"
        y2="7"
        stroke={`url(#${coreId})`}
        strokeWidth="1.35"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Splash({ done }: { done: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const portalRef = useRef<HTMLDivElement>(null);
  const headerWrapRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const lineWrapRef = useRef<HTMLDivElement>(null);
  const optionsRef = useRef<HTMLDivElement>(null);
  const mottoStageRef = useRef<HTMLDivElement>(null);
  const mottoRef = useRef<HTMLDivElement>(null);
  const leftBarRef = useRef<HTMLSpanElement>(null);
  const rightBarRef = useRef<HTMLSpanElement>(null);
  const initialRefs = useRef<(HTMLElement | null)[]>([null, null, null, null]);
  const restRefs = useRef<(HTMLSpanElement | null)[]>([null, null, null, null]);
  const doneRef = useRef(done);
  doneRef.current = done;
  const [fast, setFast] = useState(preference);

  useLayoutEffect(() => {
    const row = headerRef.current!;
    const anchors = [...row.querySelectorAll<HTMLElement>(".root-letter")];

    // Beat 1: Preserve original COSMOS -> Constellation Operating System of MOSFETs FLIP expansion
    const first = anchors.map((a) => a.getBoundingClientRect());
    row.classList.add("expanded");
    const last = anchors.map((a) => a.getBoundingClientRect());
    const anims = anchors.map((a, i) =>
      a.animate(
        [
          {
            letterSpacing: ".19em",
            transform: `translate(${first[i].left - last[i].left}px,${first[i].top - last[i].top}px)`,
          },
          { letterSpacing: "0em", transform: "translate(0,0)" },
        ],
        {
          duration: 900,
          delay: 600,
          easing: "cubic-bezier(.16,1,.3,1)",
          fill: "both",
        },
      ),
    );

    let stageW = Math.max(320, Math.round(window.innerWidth));
    let stageH = Math.max(240, Math.round(window.innerHeight));
    let origin: PortalOrigin = {
      ox: stageW * 0.5,
      oy: stageH * 0.52,
      rx0: 6.5,
      ry0: 7.8,
      stroke0: 1.8,
    };
    let cancelPortal: (() => void) | undefined;
    let startTs = 0;
    const syncPortalGeometry = () => {
      stageW = Math.max(320, Math.round(window.innerWidth));
      stageH = Math.max(240, Math.round(window.innerHeight));
      cancelPortal?.();
      const letter = initialRefs.current[2]!;
      const stage = mottoStageRef.current!;
      // Always measure the unscaled glyph, including on mid-animation resize.
      origin = measureCapitalO(letter, stageW, stageH);
      const sr = stage.getBoundingClientRect();
      stage.style.transformOrigin =
        origin.ox - sr.left + "px " + (origin.oy - sr.top) + "px";
      cancelPortal = animatePortal(
        portalRef.current!,
        stage,
        headerWrapRef.current!,
        optionsRef.current!,
        letter,
        origin,
        stageW,
        stageH,
        startTs,
      );
    };
    const onResize = () => {
      if (cancelPortal) syncPortalGeometry();
    };
    window.addEventListener("resize", onResize);
    // Track last applied values to avoid redundant DOM writes on idle phases
    let lastHeaderOp = -1;
    let lastLineOp = -1;
    let finishedIntro = false;
    let lastMottoOp = -1;
    let lastRestOp = -1;
    let lastBarReveal = -1;
    let lastBarOp = -1;
    const lastGlow = [-1, -1, -1, -1];

    let rafId = 0;

    const render = (ts: number) => {
      if (!startTs) startTs = ts;
      const elapsed = ts - startTs;
      if (!cancelPortal && elapsed >= 350) syncPortalGeometry();
      if (elapsed >= SPLASH_TOTAL_MS) {
        doneRef.current();
        return;
      }
      rafId = requestAnimationFrame(render);
      // All remaining motion is owned by the compositor.
      if (finishedIntro) return;
      finishedIntro = elapsed >= 2700;
      const f = sampleCosmosSplash(elapsed, stageW, stageH, origin);

      // Beat 1-3 chrome opacity (only write when changed)
      if (
        headerWrapRef.current &&
        Math.abs(f.headerOpacity - lastHeaderOp) > 0.002
      ) {
        lastHeaderOp = f.headerOpacity;
        headerWrapRef.current.style.opacity = f.headerOpacity.toFixed(3);
      }
      if (lineWrapRef.current && Math.abs(f.lineOpacity - lastLineOp) > 0.002) {
        lastLineOp = f.lineOpacity;
        lineWrapRef.current.style.opacity = f.lineOpacity.toFixed(3);
      }
      if (mottoRef.current && Math.abs(f.mottoOpacity - lastMottoOp) > 0.002) {
        lastMottoOp = f.mottoOpacity;
        mottoRef.current.style.opacity = f.mottoOpacity.toFixed(3);
      }

      // Shift the initials to ice blue in sequence.
      for (let i = 0; i < 4; i++) {
        const g = f.flowGlow[i];
        const initEl = initialRefs.current[i];
        if (initEl && Math.abs(g - lastGlow[i]) > 0.003) {
          lastGlow[i] = g;
          const r = lerpChannel(116, 150, g);
          const gr = lerpChannel(140, 205, g);
          const b = lerpChannel(166, 252, g);
          initEl.style.color = `rgb(${r},${gr},${b})`;
          initEl.style.textShadow =
            g > 0.02
              ? `0 0 ${(9 * g).toFixed(1)}px rgba(138,198,252,${(0.42 * g).toFixed(3)}), 0 0 ${(20 * g).toFixed(1)}px rgba(112,178,246,${(0.24 * g).toFixed(3)})`
              : "none";
        }
      }
      // Fade out all but the initials.
      if (Math.abs(f.restOpacity - lastRestOp) > 0.002) {
        lastRestOp = f.restOpacity;
        const opStr = f.restOpacity.toFixed(3);
        for (let i = 0; i < 4; i++) {
          const restEl = restRefs.current[i];
          if (restEl) restEl.style.opacity = opStr;
        }
      }

      // Symmetrical horizontal glowing bars drawn via pure GPU scaleX
      if (
        Math.abs(f.barReveal - lastBarReveal) > 0.002 ||
        Math.abs(f.barOpacity - lastBarOp) > 0.002
      ) {
        lastBarReveal = f.barReveal;
        lastBarOp = f.barOpacity;
        const barOp = f.barOpacity.toFixed(3);
        const barTf = `translateY(-50%) scaleX(${Math.max(0.001, f.barReveal).toFixed(4)})`;
        if (leftBarRef.current) {
          leftBarRef.current.style.opacity = barOp;
          leftBarRef.current.style.transform = barTf;
        }
        if (rightBarRef.current) {
          rightBarRef.current.style.opacity = barOp;
          rightBarRef.current.style.transform = barTf;
        }
      }
    };
    rafId = requestAnimationFrame(render);
    const skip = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.code === "Space") {
        e.preventDefault();
        e.stopImmediatePropagation();
        doneRef.current();
      }
    };
    window.addEventListener("keydown", skip, true);
    return () => {
      cancelAnimationFrame(rafId);
      cancelPortal?.();
      window.removeEventListener("resize", onResize);
      window.removeEventListener("keydown", skip, true);
      anims.forEach((a) => a.cancel());
    };
  }, []);

  return (
    <div className="splash" ref={root} onClick={done}>
      <div ref={portalRef} className="splash-portal" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
        <div className="portal-plate" />
        <div className="splash-curtain" />
        <div className="portal-halo" />
        <div className="portal-glyph" />
        <div className="portal-inner" />
        <div className="portal-outer" />
      </div>
      <div className="splash-stage">
        <div className="genesis-name-wrap" ref={headerWrapRef}>
          <div className="genesis-name" ref={headerRef}>
            {[
              ["C", "onstellation"],
              ["O", "perating"],
              ["S", "ystem"],
              ["MOS", "FETs"],
            ].map(([head, tail], i) => (
              <span className="word" key={head}>
                {i === 3 && <small>of </small>}
                <span
                  className="root-letter"
                  style={{ animationDelay: `${0.7 + i * 0.08}s` }}
                >
                  {head}
                </span>
                <span
                  className="tail"
                  style={{ animationDelay: `${0.68 + i * 0.06}s` }}
                >
                  {tail}
                </span>
              </span>
            ))}
          </div>
        </div>
        <div className="motto-stage" ref={mottoStageRef}>
          <span
            className="flow-bar is-left"
            ref={leftBarRef}
            aria-hidden="true"
          >
            <LuminousBar side="left" />
          </span>
          <div className="motto" ref={mottoRef}>
            {MOTTO_WORDS.map((s, i) => (
              <span className="motto-word" key={s}>
                <b
                  className={"flow-initial" + (i === 2 ? " is-portal-o" : "")}
                  ref={(node) => {
                    initialRefs.current[i] = node;
                  }}
                >
                  {s[0]}
                </b>
                <span
                  className="motto-rest"
                  ref={(node) => {
                    restRefs.current[i] = node;
                  }}
                >
                  {s.slice(1)}
                </span>
                {i < MOTTO_WORDS.length - 1 ? " " : ""}
              </span>
            ))}
          </div>
          <span
            className="flow-bar is-right"
            ref={rightBarRef}
            aria-hidden="true"
          >
            <LuminousBar side="right" />
          </span>
        </div>
        <div className="genesis-line-wrap" ref={lineWrapRef}>
          <div className="genesis-line">
            <span className="genesis-spark" />
          </div>
        </div>
      </div>
      <div className="splash-options" ref={optionsRef}>
        <label onClick={(e) => e.stopPropagation()}>
          <input
            type="checkbox"
            checked={fast}
            onChange={(e) => {
              setFast(e.target.checked);
              try {
                localStorage.setItem(
                  "cosmos.fast",
                  e.target.checked ? "1" : "0",
                );
              } catch {
                /* storage may be disabled */
              }
            }}
          />{" "}
          Fast startup next time
        </label>
        <button onClick={done}>
          Skip <kbd>Esc</kbd>
        </button>
      </div>
    </div>
  );
}
