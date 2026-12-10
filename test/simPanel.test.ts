// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { DEFAULTS } from '../src/package';
import { createSimPanel } from '../src/ui/simPanel';

describe('createSimPanel', () => {
  it('mounts only the sim sections into the given element', () => {
    const el = document.createElement('div');
    document.body.appendChild(el);
    const P = structuredClone(DEFAULTS);
    const panel = createSimPanel(el, P, { rebuild: vi.fn(), drift: vi.fn() });
    const titles = [...el.querySelectorAll('.tp-fldv_t')].map((n) => n.textContent?.trim());
    for (const t of ['Presets', 'Actions', 'Impact', 'Growth', 'Branching', 'Line character', 'Shard drift']) expect(titles).toContain(t);
    for (const t of ['Canvas', 'Look', 'Playback', 'Stats', 'Record video', 'Porcelain & shards']) expect(titles).not.toContain(t);
    panel.dispose();
  });

  it('with full, adds the modes, the Look and Kintsugi folders and a host row on top', () => {
    const el = document.createElement('div');
    const P = structuredClone(DEFAULTS);
    const host = { mode: 'a' };
    const panel = createSimPanel(el, P, { rebuild: vi.fn(), drift: vi.fn() }, {
      full: { timing: { info: 'pieces 0:00–0:05' } },
      top: (pane) => { pane.addBinding(host, 'mode', { label: 'host mode' }); },
    });
    const titles = [...el.querySelectorAll('.tp-fldv_t')].map((n) => n.textContent?.trim());
    for (const t of ['Look', 'Kintsugi', 'Shard drift']) expect(titles).toContain(t);
    for (const t of ['Canvas', 'Playback', 'Record video']) expect(titles).not.toContain(t);
    const labels = [...el.querySelectorAll('.tp-lblv_l')].map((n) => n.textContent?.trim());
    expect(labels[0]).toBe('host mode');
    for (const l of ['design mode', 'kintsugi mode', 'line color', 'coats', 'gold', 'thickness']) expect(labels).toContain(l);
    panel.dispose();
  });

  it('reports look and mode changes through the optional view handler', () => {
    const el = document.createElement('div');
    const P = structuredClone(DEFAULTS);
    const rebuild = vi.fn(), drift = vi.fn(), view = vi.fn();
    const panel = createSimPanel(el, P, { rebuild, drift, view }, { full: { timing: { info: '' } } });
    rebuild.mockClear(); view.mockClear();
    panel.ui.set({ lacquerColor: '#ff0000' });
    panel.ui.set({ kintsugiMode: true });
    expect(view).toHaveBeenCalledTimes(2);
    expect(rebuild).not.toHaveBeenCalled();
    panel.dispose();
  });

  it('reports shape and drift changes through separate handlers', () => {
    const el = document.createElement('div');
    const P = structuredClone(DEFAULTS);
    const rebuild = vi.fn(), drift = vi.fn();
    const panel = createSimPanel(el, P, { rebuild, drift });
    rebuild.mockClear(); drift.mockClear();
    panel.ui.set({ cracks: 9 });
    expect(rebuild).toHaveBeenCalled();
    expect(drift).not.toHaveBeenCalled();
    rebuild.mockClear();
    panel.ui.set({ spin: 12 });
    expect(drift).toHaveBeenCalled();
    expect(rebuild).not.toHaveBeenCalled();
    expect(P.cracks).toBe(9);
    expect(P.spin).toBe(12);
    panel.dispose();
  });

  it('applies pasted params', () => {
    const el = document.createElement('div');
    const P = structuredClone(DEFAULTS);
    const panel = createSimPanel(el, P, { rebuild: vi.fn(), drift: vi.fn() });
    expect(panel.paste(JSON.stringify({ ...P, seed: 42 }))).toBe(true);
    expect(P.seed).toBe(42);
    expect(panel.paste('not json')).toBe(false);
    panel.dispose();
  });
});
