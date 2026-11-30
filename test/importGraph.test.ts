// Type-only imports vanish at runtime, so the Node tests can't see them; a host
// app's tsc would. Walk the source import graph from each package entry instead.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '..');

function graph(entry: string): Map<string, string[]> {
  const seen = new Map<string, string[]>();
  const visit = (file: string) => {
    if (seen.has(file)) return;
    const src = readFileSync(file, 'utf8');
    const specs = [
      ...src.matchAll(/^\s*(?:import|export)\b[^'";]*?\bfrom\s+['"]([^'"]+)['"]/gm), // import/export … from
      ...src.matchAll(/^\s*import\s+['"]([^'"]+)['"]/gm), // side-effect import
      ...src.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g), // dynamic import
    ].map((m) => m[1]!);
    seen.set(file, specs);
    for (const s of specs) if (s.startsWith('.')) visit(resolve(dirname(file), s.endsWith('.ts') ? s : `${s}.ts`));
  };
  visit(resolve(root, entry));
  return seen;
}

const bare = (g: Map<string, string[]>) => [...g.values()].flat().filter((s) => !s.startsWith('.'));

describe('package import graph', () => {
  const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')) as { exports: Record<string, string> };

  it.each(Object.entries(pkg.exports))('%s uses no @/ alias', (_, entry) => {
    expect(bare(graph(entry)).filter((s) => s.startsWith('@/'))).toEqual([]);
  });

  it('the sim entry depends on nothing outside this repo (no three.js, no tweakpane)', () => {
    expect(bare(graph(pkg.exports['.']!))).toEqual([]);
  });
});
