import { useCallback, useReducer } from "react";
import type { Project } from "../core/types";
export interface History {
  past: Project[];
  present: Project;
  future: Project[];
}
type Action = { type: "commit"; project: Project } | { type: "undo" | "redo" };
export function reduce(h: History, a: Action): History {
  if (a.type === "commit")
    return a.project === h.present
      ? h
      : { past: [...h.past, h.present], present: a.project, future: [] };
  if (a.type === "undo" && h.past.length)
    return {
      past: h.past.slice(0, -1),
      present: h.past.at(-1)!,
      future: [h.present, ...h.future],
    };
  if (a.type === "redo" && h.future.length)
    return {
      past: [...h.past, h.present],
      present: h.future[0],
      future: h.future.slice(1),
    };
  return h;
}
export function useHistory(p: Project) {
  const [history, dispatch] = useReducer(reduce, {
    present: p,
    past: [],
    future: [],
  });
  const commit = useCallback(
    (project: Project) => dispatch({ type: "commit", project }),
    [],
  );
  return {
    history,
    commit,
    undo: () => dispatch({ type: "undo" }),
    redo: () => dispatch({ type: "redo" }),
  };
}
