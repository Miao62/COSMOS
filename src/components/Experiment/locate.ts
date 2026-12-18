// Stage a jump after the relevant controls have been rendered. Never click a
// switch to make an inactive patch appear, since that would change the circuit.
export function locateControl(
  box: HTMLElement | null | undefined,
  prefer?: string,
) {
  if (!box) return false;
  for (let el = box.parentElement; el; el = el.parentElement)
    if (el instanceof HTMLDetailsElement) el.open = true;
  const node = box.matches("select:enabled,button:enabled,input:enabled")
    ? box
    : ((prefer ? box.querySelector<HTMLElement>(prefer) : null) ??
      box.querySelector<HTMLElement>(
        "input[type=range]:enabled,select:enabled,button[aria-pressed=true]:enabled,[role=switch]:enabled",
      ) ??
      box.querySelector<HTMLElement>("button:enabled,input:enabled"));
  if (!node || !node.getClientRects().length) return false;
  const panel = node.closest<HTMLElement>(".sp-scroll,.dx-scroll,.sp-nav");
  if (panel) {
    const visible = panel.getBoundingClientRect(),
      b = box.getBoundingClientRect();
    if (
      panel.scrollHeight > panel.clientHeight &&
      (b.top < visible.top + 6 || b.bottom > visible.bottom - 6)
    )
      panel.scrollTop += (b.top + b.bottom - visible.top - visible.bottom) / 2;
  }
  const rect = node.getBoundingClientRect();
  if (
    rect.top < 0 ||
    rect.bottom > innerHeight ||
    rect.left < 0 ||
    rect.right > innerWidth
  )
    node.scrollIntoView({ block: "center", inline: "nearest" });
  node.focus({ preventScroll: true });
  return node === document.activeElement;
}
