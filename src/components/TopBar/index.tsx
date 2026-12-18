import { useActiveTrack } from "../useActiveTrack";
import { useEffect, useState, useRef, useLayoutEffect } from "react";
import { Icon, Mark } from "../Icon";
import {
  closeWindow,
  getMaximizedState,
  isDesktopApp,
  minimizeWindow,
  subscribeMaximize,
  toggleMaximizeWindow,
} from "../../desktop";
import { Catalog } from "./Catalog";
import { workspaces, findWorkspace, type WorkspaceId } from "../../workspaces";
interface Props {
  workspace: WorkspaceId;
  navigate: (id: WorkspaceId) => void;

  jump: (id: WorkspaceId, lesson?: string) => void;
  replay: () => void;
}
export function TopBar(q: Props) {
  const [maximized, setMaximized] = useState(false);
  const desktop = isDesktopApp();
  const [catalog, setCatalog] = useState(false);
  const section = findWorkspace(q.workspace)!.section;
  const last = useRef<Record<string, WorkspaceId>>({
    digital: "synthesizer",
    analog: "device-lab",
  });
  const tabs = useRef<HTMLElement>(null);
  useActiveTrack(tabs, "", q.workspace);
  useLayoutEffect(() => {
    last.current[section] = q.workspace;
  }, [section, q.workspace]);
  const domains = ["digital", "analog"] as const;
  useEffect(() => {
    const show = (e: KeyboardEvent) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        !document.querySelector(".splash,.backdrop:not(:has(.course-catalog))")
      ) {
        e.preventDefault();
        e.stopPropagation();
        setCatalog((v) => !v);
      }
    };
    window.addEventListener("keydown", show, true);
    return () => window.removeEventListener("keydown", show, true);
  }, []);
  useEffect(() => {
    if (!desktop) return;
    void getMaximizedState()
      .then(setMaximized)
      .catch(() => {});
    return subscribeMaximize(setMaximized);
  }, [desktop]);
  return (
    <>
      <header
        className={
          "titlebar coursebar " + section + (desktop ? " desktop-titlebar" : "")
        }
        data-tauri-drag-region
        onDoubleClick={(e) => {
          if (!desktop) return;
          if ((e.target as Element).closest("button, input, a")) return;
          void toggleMaximizeWindow().then(setMaximized);
        }}
      >
        <button
          className="brand"
          onClick={q.replay}
          title="Replay Constellation Genesis"
        >
          <Mark />
          <b>COSMOS</b>
        </button>
        <div className="section-select" aria-label="课程板块">
          {domains.map((key) => (
            <button
              key={key}
              aria-pressed={key === section}
              aria-label={key === "digital" ? "数字 CMOS" : "模拟 CMOS"}
              onClick={() => q.navigate(last.current[key])}
            >
              {key === "digital" ? "数字" : "模拟"}
              <span>CMOS</span>
            </button>
          ))}
        </div>
        <nav className="workspace-tabs" aria-label="工作台" ref={tabs}>
          {workspaces
            .filter((w) => w.section === section)
            .map(({ id, label, short, title, code }) => (
              <button
                key={id}
                data-workspace={id}
                aria-label={label}
                title={[code, title, "·", label].filter(Boolean).join(" ")}
                aria-current={q.workspace === id ? "page" : undefined}
                onClick={() => q.navigate(id)}
              >
                {code && <small>{code}</small>}
                {short}
              </button>
            ))}
        </nav>
        <div className="actions">
          <button
            className="icon-btn all-labs"
            title="课程目录 · Ctrl K"
            aria-label="课程目录"
            onClick={() => setCatalog(true)}
          >
            <Icon name="grid" size={16} />
            <span>目录</span>
            <kbd>Ctrl K</kbd>
          </button>
          {desktop && (
            <div className="window-controls">
              <button
                title="Minimize"
                aria-label="Minimize"
                onClick={() => void minimizeWindow()}
              >
                <Icon name="minus" size={13} />
              </button>
              <button
                title={maximized ? "Restore" : "Maximize"}
                aria-label={maximized ? "Restore" : "Maximize"}
                onClick={() => void toggleMaximizeWindow().then(setMaximized)}
              >
                <Icon name={maximized ? "restore" : "max"} size={12} />
              </button>
              <button
                className="win-close"
                title="Close"
                aria-label="Close"
                onClick={() => void closeWindow()}
              >
                <Icon name="close" size={13} />
              </button>
            </div>
          )}
        </div>
      </header>
      {catalog && (
        <Catalog
          current={q.workspace}
          go={q.jump}
          close={() => setCatalog(false)}
        />
      )}
    </>
  );
}
