let timer = 0;

export function toast(msg: string, el = document.getElementById('toast')): void {
  if (!el) return;
  el.textContent = msg;
  el.dataset.on = '';
  clearTimeout(timer);
  timer = window.setTimeout(() => delete el.dataset.on, 1400);
}
