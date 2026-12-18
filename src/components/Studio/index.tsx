import { useCourseJump } from "../../courseJump";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  useRef,
  type FormEvent,
} from "react";
import { biasNames, modeNames, topologyNames } from "../../analog/design";
import { type WorkspaceId, findWorkspace } from "../../workspaces";
import { chapters, byLesson } from "../../studio/registry";
import {
  adjust,
  readLesson,
  putLesson,
  sessionKey,
  type Bank,
  importSession,
  type Session,
  display,
  controlText,
} from "../../studio/state";
import type { Lesson, Transfer } from "../../studio/types";
import { Modal } from "../Modal";
import { Bench } from "./Bench";
import "../../styles/studio.css";

type Props = {
  workspace: WorkspaceId;
  navigate: (id: WorkspaceId) => void;
  external: (t: Transfer) => void;
  incoming: Transfer | null;
  clear: () => void;
};
export function Studio({
  workspace,
  navigate,
  external,
  incoming,
  clear,
}: Props) {
  const [bank, write] = useState<Bank>({});
  const [selection, pick] = useState<Partial<Record<WorkspaceId, string>>>({});
  const [outgoing, send] = useState<Transfer | null>(null);
  const active = chapters[workspace];
  const pending = useCourseJump(workspace, (k) => {
    if (active?.lessons.some((l) => l.id === k))
      pick((prev) => ({ ...prev, [workspace]: k }));
  });
  const current =
    active?.lessons.find((l) => l.id === (pending ?? selection[workspace])) ??
    active?.lessons[0];
  const transfer = incoming ?? outgoing;
  const target = transfer ? byLesson(transfer.target) : undefined;
  const dest =
    target?.lesson.title ?? findWorkspace(transfer?.target ?? "")?.title;
  const origin = current?.title ?? findWorkspace(workspace)!.title;
  function close() {
    clear();
    send(null);
  }
  const switchLab = (w: WorkspaceId, l: Lesson) => {
    pick((s) => ({ ...s, [w]: l.id }));
    if (w !== workspace) navigate(w);
  };
  function accept(name: string) {
    if (!transfer || !dest) return;
    if (target) {
      const { workspace: id, lesson: l } = target;
      write((old) => {
        const s = readLesson(old, l);
        const updated = adjust(l, s.p, transfer.values);
        return putLesson(old, l, importSession(s, updated, name, origin));
      });
      switchLab(id, l);
    } else external({ ...transfer, name });
    close();
  }
  const session = useMemo(
    () => current && readLesson(bank, current),
    [bank, current],
  );
  useLayoutEffect(() => {
    if (!current || !current.share || !session) return;
    write((old) =>
      old[sessionKey(current)]?.views?.[current.id]
        ? old
        : putLesson(old, current, readLesson(old, current)),
    );
  }, [current]);
  const update = (fn: (s: Session) => Session) => {
    if (!current) return;
    write((old) => putLesson(old, current, fn(readLesson(old, current))));
  };
  function deliver(t: Transfer) {
    const target = byLesson(t.target);
    if (target && Object.keys(t.values).length === 0 && !t.name && !t.note) {
      if (t.focus)
        write((old) =>
          putLesson(old, target.lesson, {
            ...readLesson(old, target.lesson),
            focus: t.focus,
          }),
        );
      switchLab(target.workspace, target.lesson);
      return;
    }
    send(t);
  }
  return (
    <>
      {active && current && session && (
        <Bench
          key={current.id}
          chapter={active}
          lesson={current}
          session={session}
          update={update}
          choose={(l) => switchLab(workspace, l)}
          send={deliver}
        />
      )}
      {transfer && (
        <TransferDialog
          key={transfer.target}
          transfer={transfer}
          origin={origin}
          dest={dest}
          accept={accept}
          close={close}
          lesson={target?.lesson}
          session={target && readLesson(bank, target.lesson)}
        />
      )}
    </>
  );
}

function TransferDialog({
  transfer: t,
  origin,
  dest,
  accept,
  close,
  lesson,
  session,
}: {
  transfer: Transfer;
  origin: string;
  dest?: string;
  accept: (s: string) => void;
  close: () => void;
  lesson?: Lesson;
  session?: Session;
}) {
  const [name, rename] = useState(t.name ?? origin + " → " + (dest ?? ""));
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.select();
  }, []);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim() && !error) accept(name.trim());
  };
  const entries = Object.entries(t.values);
  const shared = lesson?.share === "ota";
  const keys: Record<string, [string, string[]?]> = shared
    ? {
        mode: ["参数来源", modeNames],
        topo: ["电路结构", topologyNames],
        bias: ["尾流来源", biasNames],
        mirror: ["电流镜比例"],
        viR: ["转换电阻"],
        useCM: ["共模基准", ["独立输入", "带隙缓冲"]],
        cmScale: ["缓冲比例"],
        mu: ["迁移率缩放"],
        cc: ["补偿电容"],
        rz: ["调零电阻"],
      }
    : {};
  // Revalidate only when the source or circuit changes. Typing a snapshot
  // name must not run a full transient or noise integration on every key.
  const { controls, error } = useMemo(() => {
    const changes = lesson
      ? adjust(lesson, session?.p ?? lesson.initial, t.values)
      : t.values;
    let controls: ReturnType<Lesson["solve"]>["controls"] = [];
    let error = "";
    if (Object.values(t.values).some((value) => !Number.isFinite(value)))
      error = "存在无效参数。请先检查来源实验的工作点。";
    else if (lesson) {
      try {
        const next = lesson.solve(changes);
        controls = next.controls;
        for (const c of controls)
          if (Object.hasOwn(t.values, c.key)) {
            const v = changes[c.key];
            if (
              (c.min !== undefined && v < c.min - 1e-10 * Math.abs(c.min)) ||
              (c.max !== undefined && v > c.max + 1e-10 * Math.abs(c.max))
            )
              error = c.label + " 超出目标实验范围，请调整后再传递。";
          }
      } catch (e) {
        error = String(e);
      }
    }
    if (!dest) error = "找不到对应的实验，请检查传递目标。";
    return { controls, error };
  }, [lesson, session?.p, t.values, dest]);
  return (
    <Modal title={"复制到 " + (dest ?? "其他实验")} close={close}>
      <form className="st-transfer" onSubmit={submit}>
        <label>
          设计名称
          <input
            ref={input}
            maxLength={54}
            value={name}
            onChange={(e) => rename(e.target.value)}
            aria-label="设计名称"
          />
        </label>
        {t.note && <p>{t.note}</p>}
        <div className="st-transfer-grid">
          {entries.map(([key, v]) => {
            const c = controls.find((c) => c.key === key);
            const known: Record<string, string> = {
              vdiff: "V",
              vcm: "V",
              vdd: "V",
              cc: "F",
              rz: "Ω",
              viR: "Ω",
              gm: "S",
              gm2: "S",
              gmb: "S",
              ro: "Ω",
              ro2: "Ω",
              rs: "Ω",
              id: "A",
              vth: "V",
              ref: "A",
              iss: "A",
              tpd: "s",
              skew: "s",
              cp: "F",
              cl: "F",
              f: "Hz",
              rd: "Ω",
            };
            const label =
              c?.label ??
              keys[key]?.[0] ??
              (
                {
                  vdiff: "差模输入",
                  vcm: "共模输入",
                  iss: "尾电流",
                  ref: "参考电流",
                  ratio: "镜像比",
                  topo: "电路结构",
                  ro: "输出电阻",
                  rd: "负载电阻",
                  id: "支路电流",
                  tpd: "最大路径",
                  skew: "时钟偏斜",
                  locked: "锁定路径",
                  project: "网表编号",
                } as Record<string, string>
              )[key] ??
              key;
            return (
              <div key={key}>
                <span>{label}</span>
                <b>
                  {(key === "topo" && t.target === "amplifier-lab"
                    ? ["共源", "源极跟随", "共栅", "Cascode"][v]
                    : c?.choices?.[v]) ??
                    keys[key]?.[1]?.[v] ??
                    (c?.toggle
                      ? v
                        ? "开"
                        : "关"
                      : c?.percent
                        ? controlText(v, c, 6)
                        : display(v, c?.unit ?? known[key] ?? "", 6))}
                </b>
              </div>
            );
          })}
        </div>
        {error ? (
          <p className="st-warn" role="alert">
            {error}
          </p>
        ) : (
          <p>
            {shared
              ? "将把所列参数用于共用 OTA。修改前后均保留设计记录，09、10、12 章同步更新。"
              : lesson
                ? "目标实验保留原设计，可在左侧「设计记录」中切换。来源实验保持不变。"
                : "将把所列参数应用到目标工作台。来源实验保持不变。"}
          </p>
        )}
        <footer>
          <button type="button" onClick={close}>
            取消
          </button>
          <button type="submit" disabled={!name.trim() || !!error}>
            复制并查看
          </button>
        </footer>
      </form>
    </Modal>
  );
}
