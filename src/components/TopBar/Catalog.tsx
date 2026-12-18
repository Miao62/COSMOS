import { useEffect, useMemo, useRef, useState } from "react";
import { workspaces, type WorkspaceId } from "../../workspaces";
import { Modal } from "../Modal";
import { Icon } from "../Icon";
import { searchCourses } from "./find";
type Props = {
  current: WorkspaceId;
  close: () => void;
  go: (w: WorkspaceId, lesson?: string) => void;
};
export function Catalog({ current, close, go }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [query, set] = useState(""),
    [pos, pick] = useState(0);
  const matches = useMemo(() => searchCourses(query), [query]);
  const searching = !!query.trim();
  const choose = (w: WorkspaceId, id?: string) => {
    close();
    go(w, id);
  };
  useEffect(() => {
    const k = requestAnimationFrame(() =>
      input.current?.focus({ preventScroll: true }),
    );
    return () => cancelAnimationFrame(k);
  }, []);
  function next(dir: number) {
    if (!matches.length) return;
    const i = (matches.length + pos + dir) % matches.length;
    pick(i);
    document
      .getElementById("catalog-row-" + i)
      ?.scrollIntoView({ block: "nearest" });
  }
  return (
    <Modal title="课程目录" close={close}>
      <div className="course-catalog">
        <label className="catalog-find">
          <Icon name="scope" size={16} />
          <input
            ref={input}
            role="combobox"
            aria-label="搜索课程或实验"
            aria-expanded={searching}
            aria-controls={searching ? "course-options" : undefined}
            aria-activedescendant={
              searching && matches.length ? "catalog-row-" + pos : undefined
            }
            value={query}
            placeholder="搜索实验或现象，如「低压 Cascode」「Hold」「带隙」"
            autoComplete="off"
            onChange={(e) => {
              set(e.currentTarget.value);
              pick(0);
              document.querySelector(".catalog-hits")?.scrollTo(0, 0);
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || !searching) return;
              if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                e.preventDefault();
                next(e.key === "ArrowUp" ? -1 : 1);
              } else if (e.key === "Enter" && matches[pos]) {
                e.preventDefault();
                const r = matches[pos];
                choose(r.workspace, r.lesson);
              } else if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                set("");
                pick(0);
              }
            }}
          />
          <kbd>{searching ? matches.length + " 项" : "Ctrl K"}</kbd>
        </label>
        {searching ? (
          <section
            className="catalog-hits"
            role="listbox"
            aria-label="匹配实验"
            id="course-options"
          >
            {matches.map((r, i) => (
              <button
                key={r.workspace + "/" + r.lesson}
                data-result={r.lesson ?? r.workspace}
                id={"catalog-row-" + i}
                role="option"
                aria-selected={i === pos}
                onClick={() => choose(r.workspace, r.lesson)}
              >
                <small className={r.course.section}>{r.chapter}</small>
                <span>{r.title}</span>
                <em>
                  {r.course.short}　/　{r.desc}
                </em>
                <Icon name="right" size={13} />
              </button>
            ))}
            {!matches.length && (
              <p>没有找到匹配项。试试章号、器件名或英文缩写。</p>
            )}
          </section>
        ) : (
          (["digital", "analog"] as const).map((key) => (
            <div key={key}>
              <h3>{key === "digital" ? "数字 CMOS" : "模拟 CMOS"}</h3>
              {workspaces
                .filter((w) => w.section === key)
                .map((w) => (
                  <button
                    key={w.id}
                    title={w.label}
                    aria-current={current === w.id ? "page" : undefined}
                    onClick={() => choose(w.id)}
                  >
                    <small>{w.code || "—"}</small>
                    {w.title}
                    <Icon name="right" size={13} />
                  </button>
                ))}
            </div>
          ))
        )}
      </div>
    </Modal>
  );
}
