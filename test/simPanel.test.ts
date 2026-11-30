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
