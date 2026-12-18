import { ScopeSplit } from "../ScopeSplit";
import { useCourseJump } from "../../courseJump";
import { publish } from "../../spectral/bridge";
import { useEffect, useMemo, useState } from "react";
import type { Design, TopologyId } from "../../amplifier/types";
import { analyze, models, effective, swing } from "../../amplifier/topologies";
import { formula } from "../../amplifier/formulas";
import { ModelSidebar } from "./ModelSidebar";
import { ParamInspector } from "./ParamInspector";
import { SchematicCanvas } from "./SchematicCanvas";
import { FormulaStage } from "./FormulaStage";
import { SignalStrip } from "./SignalStrip";
import { ContextLabModal } from "./ContextLabModal";
import { Icon } from "../Icon";
import "../../styles/amplifier-lab.css";
import {
  activeDesign,
  editDesign,
  chooseDesign,
  receiveDesign,
  type AmpBank,
  type AmpHandoff,
} from "../../amplifier/records";
export type { AmpHandoff } from "../../amplifier/records";
export function AmplifierLab({
  visible,
  handoff,
}: {
  visible: boolean;
  handoff?: AmpHandoff | null;
}) {
  const [id, select] = useState<TopologyId>("cs");
  const [bank, save] = useState<AmpBank>({});
  useEffect(() => {
    if (!handoff) return;
    save((old) => receiveDesign(old, handoff));
    select(handoff.topology);
    light("");
  }, [handoff]);
  const [a, capture] = useState<Design | null>(null);
  const [panel, show] = useState<"lab" | "compare" | null>(null);
  const [play, setPlay] = useState({
    speed: 1,
    amplitude: 0.001,
    playing: false,
  });
  const [focus, light] = useState("");
  useCourseJump("amplifier-lab", (k) => {
    if (Object.hasOwn(models, k)) {
      light("");
      select(k as TopologyId);
    }
  });
  const d = useMemo(() => activeDesign(bank, id), [id, bank]);
  const r = useMemo(() => analyze(d), [d]),
    f = useMemo(() => formula(d, r), [d, r]);
  useEffect(() => {
    const v = effective(d);
    publish("Amplifier", {
      gm: v.gm,
      gm2: v.gm2,
      gmb: v.gmb,
      ro: v.ro1,
      ro2: v.ro2,
      rd: v.rd,
      id: v.id,
      ov: v.vov,
      rs: v.rsig,
      degRs: v.rs,
    });
  }, [d]);
  function set(next: Design) {
    save((old) => editDesign(old, next));
    select(next.topology);
  }
  return (
    <main className="amplifier" aria-label="Amplifier Lab 放大器实验室">
      <ModelSidebar
        versions={bank[id]}
        chooseVersion={(i) => {
          save((old) => chooseDesign(old, id, i));
          light("");
        }}
        d={d}
        set={set}
        select={(k) => {
          select(k);
          light("");
        }}
        focus={light}
      />
      <div className="al-center">
        <FormulaStage d={d} f={f} r={r} focus={light} />
        <ScopeSplit scope={"amp/"+id} kind="strip">
          <SchematicCanvas
            d={d}
            r={r}
            focus={focus}
            {...play}
            playing={play.playing && visible && !panel}
          />
          <SignalStrip
            span={swing(d, 0).span}
            play={play}
            set={setPlay}
            v={effective(d)}
            r={r}
            visible={visible && !panel}
          />
        </ScopeSplit>
        <div className="al-actions">
          <button onClick={() => show("lab")} data-context={id}>
            <Icon name="scope" size={18} />
            {models[id].lab}
            <Icon name="right" size={13} />
          </button>
          <button onClick={() => capture(d)} title="保存当前配置为 Design A">
            <Icon name={a ? "check" : "save"} size={14} />
            {a ? "已存 A · " + models[a.topology].name : "保存为 A"}
          </button>
          <button onClick={() => show("compare")} data-compare>
            <Icon name="switch" size={15} /> A ↔ B 对比 <small>8 预设</small>
          </button>
        </div>
      </div>
      <ParamInspector d={d} set={set} f={f} r={r} focus={light} />
      {panel && (
        <ContextLabModal
          d={d}
          saved={a}
          capture={capture}
          set={set}
          compareMode={panel === "compare"}
          close={() => show(null)}
        />
      )}
    </main>
  );
}
