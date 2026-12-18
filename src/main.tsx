import { CourseJump, type CourseRequest } from "./courseJump";
import { MirrorLab } from "./components/MirrorLab";
import type { DiffDesign } from "./differential/types";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { preset } from "./core/presets";
import { layout } from "./core/layout";
import { simulate } from "./core/simulator";
import { synthesize } from "./core/synthesizer";
import { dual, findParent } from "./core/spTree";
import type { Inputs, Project } from "./core/types";
import { useHistory } from "./store/history";
import {
  edit,
  nextGate,
  projectFromTopology,
  type Edit,
  type Target,
} from "./store/editor";
import { TopBar } from "./components/TopBar";
import { Splash, fastStart } from "./components/Splash";
import { Canvas } from "./components/Canvas";
import { Inspector } from "./components/Inspector";
import { LogicLab } from "./components/LogicLab";
import { Icon } from "./components/Icon";
import { Modal } from "./components/Modal";
import "./styles/workbench.css";
import { DeviceLab } from "./components/DeviceLab";
import { AmplifierLab, type AmpHandoff } from "./components/AmplifierLab";
import { DifferentialLab } from "./components/DifferentialLab";
import type { CrossLabTarget } from "./differential/types";
import type { Device } from "./device/physics";
import { workspaces, type WorkspaceId } from "./workspaces";

import "./styles/logic-lab.css";

import { Spectral } from "./components/Spectral";
import { Studio } from "./components/Studio";
import type { Transfer } from "./studio/types";
import { findWorkspace } from "./workspaces";
import { defaultDiffDesign } from "./differential/solver";
import { capture, loadProject } from "./digital/projects";
import "./styles/sections.css";
function route(): WorkspaceId {
  const id = location.hash.slice(1) || document.documentElement.dataset.entry;
  return workspaces.find((w) => w.id === id)?.id ?? "synthesizer";
}
const initial = { ...preset(), inputs: { B: 1 as const } };
const shortcuts = [
  ["Space", "Switch FLOW / Static"],
  ["S / P", "Grow series / parallel"],
  ["Tab", "Select the parent branch"],
  ["A–Z", "Rename gate (Shift+S/P for S or P)"],
  ["! / ~", "Invert gate polarity"],
  ["Delete", "Remove selected device or group"],
  ["Ctrl/⌘ Z", "Undo"],
  ["Ctrl/⌘ Shift Z", "Redo"],
  ["Wheel / Drag", "Zoom at pointer / pan"],
  ["0 / Ctrl+0", "Fit constellation to view"],
  ["Esc", "Clear selection or close dialog"],
];

function App() {
  const [workspace, setWorkspace] = useState(route);
  const [request, jump] = useState<CourseRequest | null>(null);
  const [incoming, deliver] = useState<Transfer | null>(null);
  const [mirrorTransfer, giveMirror] = useState<Transfer | null>(null);
  function external(t: Transfer) {
    const w = findWorkspace(t.target);
    if (!w) return;
    if (w.id === "differential-lab") {
      const d = defaultDiffDesign();
      const {
        vdiff = 0,
        vcm = d.values.vcm,
        iss = d.values.iss,
        vdd = d.values.vdd,
      } = t.values;
      handDiff({ ...d, values: { ...d.values, vdiff, vcm, iss, vdd } });
    }
    if (w.id === "current-mirror-lab") giveMirror(t);
    if (w.id === "amplifier-lab") {
      const { gm, ro, rd, topo = 0, vdd, id, rs, gm2, ro2, gmb } = t.values;
      const topology = (["cs", "sf", "cg", "cascode"] as const)[topo] ?? "cs";
      setAmpHandoff({
        seq: Date.now(),
        name: t.name,
        topology,
        patch: {
          gm,
          ro1: ro,
          rd,
          rs,
          gm2,
          ro2,
          gmb,
          vdd,
          id,
          enableRo: ro > 0,
          enableBody: gmb > 0,
          enableRs: rs > 0,
          load: rd > 0 ? "resistor" : undefined,
        },
      });
    }
    if (
      w.id === "synthesizer" &&
      (t.project || t.values.project !== undefined)
    ) {
      const project = structuredClone(
        t.project ?? loadProject(t.values.project),
      );
      replace({ ...project, name: t.name?.trim() || project.name });
      setFitSignal((n) => n + 1);
    }
    navigate(w.id);
  }
  const [visited, setVisited] = useState(() => new Set([workspace]));
  const [devHandoff, setDevHandoff] = useState<{
    seq: number;
    patch: Partial<Device>;
  } | null>(null);
  const [diffHandoff, handDiff] = useState<DiffDesign | null>(null);
  const [ampHandoff, setAmpHandoff] = useState<AmpHandoff | null>(null);
  function activate(id: WorkspaceId) {
    setWorkspace(id);
    setVisited((old) => (old.has(id) ? old : new Set([...old, id])));
  }
  useEffect(() => {
    const sync = () => activate(route());
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  function navigate(id: WorkspaceId) {
    activate(id);
    location.hash = id;
  }
  function handleCrossLab(t: CrossLabTarget) {
    if (t.workspace === "device-lab" && t.devicePatch) {
      setDevHandoff({ seq: Date.now(), patch: t.devicePatch });
      navigate("device-lab");
    } else if (t.workspace === "amplifier-lab" && t.ampTopology) {
      setAmpHandoff({
        seq: Date.now(),
        topology: t.ampTopology,
        patch: t.ampPatch,
      });
      navigate("amplifier-lab");
    }
  }
  const synth = workspace === "synthesizer";
  const { history, commit, undo, redo } = useHistory(initial),
    p = history.present,
    [live, setLive] = useState(true),
    [inspector, setInspector] = useState(() => innerWidth > 760),
    [splash, setSplash] = useState(() => !fastStart()),
    [fitSignal, setFitSignal] = useState(0);
  const [modal, setModal] = useState<"keys" | null>(null),
    [sel, setSel] = useState<Target | null>(null),
    [hover, setHover] = useState<Target | null>(null),
    [highlight, setHighlight] = useState<string[]>([]),
    [notice, setNotice] = useState("");
  const net = useMemo(
      () => synthesize(p),
      [p.expression, p.mode, p.form, p.topology],
    ),
    drawing = useMemo(() => layout(net), [net]),
    sim = useMemo(() => simulate(net, p.inputs), [net, p.inputs]);
  useEffect(() => {
    const narrow = window.matchMedia("(max-width: 760px)");
    const update = () => setInspector(!narrow.matches);
    narrow.addEventListener("change", update);
    return () => narrow.removeEventListener("change", update);
  }, []);
  const hideSplash = useCallback(() => setSplash(false), []);

  function report(s: string) {
    setNotice(s);
  }
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 4200);
    return () => clearTimeout(t);
  }, [notice]);

  function replace(q: Project) {
    try {
      synthesize(q);
      commit(q);
      setSel(null);
      setHover(null);
      setHighlight([]);
    } catch (e) {
      report((e as Error).message);
    }
  }

  function bits(inputs: Inputs) {
    commit({ ...p, inputs });
  }
  function change(t: Target, a: Edit, token: string) {
    return edit(
      p,
      net.topology,
      t,
      a.type === "insert" ? { ...a, gate: nextGate(net.vars) } : a,
      token,
    );
  }
  function op(t: Target, a: Edit) {
    const q = change(t, a, crypto.randomUUID());
    if (q !== p) {
      replace(q);
      if (a.type !== "delete") setSel(t);
    }
  }
  function lock() {
    if (p.locked) commit({ ...p, locked: false, topology: net.topology });
    else
      replace(
        projectFromTopology(
          { ...p, locked: true },
          { ...net.topology, pun: dual(net.topology.pdn) },
        ),
      );
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        !synth ||
        !!document.querySelector(".backdrop") ||
        splash ||
        modal ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      )
        return;
      const k = e.key.toLowerCase(),
        cmd = e.metaKey || e.ctrlKey;
      if (cmd && k === "z") {
        e.preventDefault();
        setSel(null);
        e.shiftKey ? redo() : undo();
        return;
      }
      if ((cmd && k === "0") || (!cmd && !e.altKey && k === "0")) {
        e.preventDefault();
        setFitSignal((n) => n + 1);
        return;
      }
      if (cmd || e.altKey) return;
      if (e.code === "Space") {
        e.preventDefault();
        setLive((v) => !v);
        return;
      }
      if (k === "escape") {
        setSel(null);
        setHover(null);
        return;
      }
      if (k === "?") {
        setModal("keys");
        return;
      }
      const t = sel ?? hover;
      if (!t) return;
      if (k === "tab") {
        e.preventDefault();
        const parent = findParent(net.topology[t.side], t.uid);
        if (parent) setSel({ ...t, uid: parent.uid });
        return;
      }
      if (k === "delete" || k === "backspace") {
        e.preventDefault();
        op(t, { type: "delete" });
      } else if (k === "!" || k === "~") {
        e.preventDefault();
        op(t, { type: "flip" });
      } else if (!e.shiftKey && (k === "s" || k === "p")) {
        e.preventDefault();
        op(t, {
          type: "insert",
          axis: k === "s" ? "series" : "parallel",
          before: false,
        });
      } else if (/^[a-z]$/.test(k)) {
        e.preventDefault();
        op(t, { type: "rename", gate: k.toUpperCase() });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div
      className="app"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) e.preventDefault();
      }}
      onDrop={(e) => {
        if (e.dataTransfer.types.includes("Files")) e.preventDefault();
      }}
    >
      <CourseJump.Provider value={request}>
        <TopBar
          jump={(workspace, lesson) => {
            if (lesson) jump({ workspace, lesson });
            navigate(workspace);
          }}
          workspace={workspace}
          navigate={navigate}
          replay={() => setSplash(true)}
        />
        <Studio
          workspace={workspace}
          navigate={navigate}
          incoming={incoming}
          clear={() => deliver(null)}
          external={external}
        />
        {visited.has("synthesizer") && (
          <div className="synth-shell" hidden={!synth}>
            <div
              className={
                "workspace logic-lab" + (inspector ? "" : " no-inspector")
              }
            >
              <LogicLab
                sim={sim}
                choose={(index) => {
                  replace(preset(index));
                  setFitSignal((n) => n + 1);
                }}
                canvasFocus={hover ?? sel}
                p={p}
                net={net}
                replace={replace}
                undo={undo}
                redo={redo}
                canUndo={!!history.past.length}
                canRedo={!!history.future.length}
                toggleLock={lock}
                highlight={setHighlight}
              >
                <Canvas
                  project={p}
                  net={net}
                  drawing={drawing}
                  sim={sim}
                  live={live}
                  selection={sel}
                  select={setSel}
                  highlight={highlight}
                  onHover={setHover}
                  preview={change}
                  commit={replace}
                  onEdit={op}
                  fitSignal={fitSignal}
                  openKeys={() => setModal("keys")}
                  header={
                    <>
                      <div className="workspace-head">
                        <div className="view-label">
                          <Icon name="layers" size={15} /> Schematic
                        </div>
                        <div className="view-actions">
                          <button
                            type="button"
                            className="cm-physical"
                            title="复制当前器件及节点到第 7 章"
                            onClick={() =>
                              deliver({
                                target: "gate-net",
                                values: { project: capture(p), useProject: 1 },
                                name: p.name + " · 物理分析",
                                note:
                                  net.devices.length +
                                  " 只管 · " +
                                  net.vars.length +
                                  " 个输入。保留当前表达式、输入、拓扑与器件编号。",
                              })
                            }
                          >
                            <Icon name="pulse" size={14} />
                            物理分析
                          </button>
                          <div className="seg flow">
                            <button
                              aria-pressed={live}
                              className={live ? "active" : ""}
                              onClick={() => setLive(true)}
                            >
                              <Icon name="pulse" size={13} /> FLOW{" "}
                              <span>Live</span>
                            </button>
                            <button
                              aria-pressed={!live}
                              className={!live ? "active" : ""}
                              onClick={() => setLive(false)}
                            >
                              Static
                            </button>
                          </div>
                          {!inspector && (
                            <button
                              className="icon-btn"
                              onClick={() => setInspector(true)}
                              aria-label="Open inspector"
                            >
                              <Icon name="panel" />
                            </button>
                          )}
                        </div>
                      </div>
                    </>
                  }
                />
              </LogicLab>
              {inspector && (
                <Inspector
                  p={p}
                  net={net}
                  sim={sim}
                  change={bits}
                  collapse={() => setInspector(false)}
                  select={setSel}
                />
              )}
            </div>
          </div>
        )}
        {visited.has("device-lab") && (
          <div className="lab-shell" hidden={workspace !== "device-lab"}>
            <DeviceLab
              digital={() => navigate("digital-device")}
              visible={workspace === "device-lab"}
              handoff={devHandoff}
            />
          </div>
        )}
        {visited.has("amplifier-lab") && (
          <div className="lab-shell" hidden={workspace !== "amplifier-lab"}>
            <AmplifierLab
              visible={workspace === "amplifier-lab"}
              handoff={ampHandoff}
            />
          </div>
        )}
        {visited.has("differential-lab") && (
          <div className="lab-shell" hidden={workspace !== "differential-lab"}>
            <DifferentialLab
              handoff={diffHandoff}
              visible={workspace === "differential-lab"}
              onCrossLab={handleCrossLab}
            />
          </div>
        )}
        {visited.has("current-mirror-lab") && (
          <div
            className="lab-shell"
            hidden={workspace !== "current-mirror-lab"}
          >
            <MirrorLab
              transfer={mirrorTransfer}
              visible={workspace === "current-mirror-lab"}
              go={handleCrossLab}
              toDiff={(d) => {
                handDiff(d);
                navigate("differential-lab");
              }}
            />
          </div>
        )}
        {(["frequency", "noise", "feedback"] as const).map(
          (ch) =>
            visited.has(`${ch}-lab` as WorkspaceId) && (
              <div
                key={ch}
                className="lab-shell"
                hidden={workspace !== ch + "-lab"}
              >
                <Spectral ch={ch} visible={workspace === ch + "-lab"} />
              </div>
            ),
        )}
        {synth && modal && (
          <Modal title="Keyboard shortcuts" close={() => setModal(null)}>
            <div className="shortcuts">
              {shortcuts.map(([k, v]) => (
                <div key={k}>
                  <span>{v}</span>
                  <kbd>{k}</kbd>
                </div>
              ))}
            </div>
          </Modal>
        )}
        {notice && (
          <div className="toast" role="status">
            {notice}
          </div>
        )}
        {splash && <Splash done={hideSplash} />}
      </CourseJump.Provider>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
