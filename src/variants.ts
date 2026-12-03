import { bit, digitsOf, isBroken, type Grid } from './vendor/sudokui/board';
import type { Puzzle } from './puzzle';

export const VARIANTS = {
  palindrome: { name: 'Palindrome sudoku', color: '#c7c7cd', rule: 'Normal sudoku rules apply. The grey lines are palindromes, that is the digits placed on them must read the same in either direction.' },
  'region-sum': { name: 'Region sum lines', color: '#87ceeb', rule: 'Normal sudoku rules apply. Along each line, the numbers in every region it passes through have the same sum.' },
  renban: { name: 'Renban', color: '#ad70cf', rule: 'Normal sudoku rules apply. Digits along lines must form a non-repeating consecutive set, in any order.' },
  'german-whispers': { name: 'German whispers', color: '#63b879', rule: 'Normal sudoku rules apply. Digits in cells directly connected by a line must differ by at least 5.' },
} as const;
export type Variant = keyof typeof VARIANTS;
export type LoopMode = 'none' | 'some' | 'all';
export const variantOf = (p: Pick<Puzzle, 'variant'>): Variant => p.variant ?? 'palindrome';
export const canLoop = (variant: Variant) => variant === 'region-sum' || variant === 'german-whispers';
export const boxOf = (c: number) => Math.floor(c / 27) * 3 + Math.floor(c % 9 / 3);
/** All cells in the same box belong to one region, including re-entry. */
export function regions(line: number[]): number[][] {
  const groups = new Map<number, number[]>();
  for (const c of line) { const box = boxOf(c); if (!groups.has(box)) groups.set(box, []); groups.get(box)!.push(c); }
  return [...groups.values()];
}
export function drawnLine(p: Puzzle, index: number): number[] {
  const line = p.lines[index];
  return p.loops?.[index] ? [...line, line[0]] : line;
}
export function lineMarkup(p: Puzzle): string {
  return p.lines.map((_, i) => `<polyline style="stroke:${VARIANTS[variantOf(p)].color}" points="${drawnLine(p, i).map(c => `${c % 9 * 100 + 50},${Math.floor(c / 9) * 100 + 50}`).join(' ')}"/>`).join('');
}
export function lineSatisfied(values: number[], line: number[], variant: Variant, loop = false): boolean {
  const ds = line.map(c => values[c]);
  if (variant === 'palindrome') return ds.every((v, i) => v === ds[ds.length - 1 - i]);
  if (variant === 'renban') return new Set(ds).size === ds.length && Math.max(...ds) - Math.min(...ds) === ds.length - 1;
  if (variant === 'german-whispers') return ds.every((v, i) => i === 0 || Math.abs(v - ds[i - 1]) >= 5) && (!loop || Math.abs(ds[0] - ds.at(-1)!) >= 5);
  const sums = regions(line).map(group => group.reduce((sum, c) => sum + values[c], 0));
  return sums.every(sum => sum === sums[0]);
}

/** Exact all-different support within each possible consecutive interval. */
function renbanSupports(domains: number[]): number[] {
  const support = domains.map(() => 0), n = domains.length;
  for (let low = 1; low <= 10 - n; low++) {
    let interval = 0; for (let d = low; d < low + n; d++) interval |= bit(d);
    const allowed = domains.map(mask => mask & interval);
    const memo = new Map<number, boolean>();
    const possible = (i: number, used: number): boolean => {
      if (i === n) return true;
      const key = i * 1024 + used;
      if (memo.has(key)) return memo.get(key)!;
      const ok = digitsOf(allowed[i] & ~used).some(d => possible(i + 1, used | bit(d)));
      memo.set(key, ok); return ok;
    };
    if (!possible(0, 0)) continue;
    const seen = new Set<number>();
    const collect = (i: number, used: number) => {
      if (i === n || seen.has(i * 1024 + used)) return;
      seen.add(i * 1024 + used);
      for (const d of digitsOf(allowed[i] & ~used)) if (possible(i + 1, used | bit(d))) {
        support[i] |= bit(d); collect(i + 1, used | bit(d));
      }
    };
    collect(0, 0);
  }
  return support;
}
const digitSum = Array.from({ length: 512 }, (_, mask) => digitsOf(mask).reduce((sum, d) => sum + d, 0));
/** Box cells cannot repeat digits. Track used-digit sets rather than enumerating permutations. */
function regionAssignments(domains: number[]) {
  const stages: Set<number>[] = [new Set([0])];
  for (const domain of domains) {
    const next = new Set<number>();
    for (const used of stages.at(-1)!) for (const d of digitsOf(domain & ~used)) next.add(used | bit(d));
    stages.push(next);
  }
  const totals = new Set([...stages.at(-1)!].map(used => digitSum[used]));
  const supports = (common: Set<number>): number[] => {
    const support = domains.map(() => 0);
    let valid = new Set([...stages.at(-1)!].filter(used => common.has(digitSum[used])));
    for (let i = domains.length - 1; i >= 0; i--) {
      const previous = new Set<number>();
      for (const used of stages[i]) for (const d of digitsOf(domains[i] & ~used)) if (valid.has(used | bit(d))) {
        support[i] |= bit(d); previous.add(used);
      }
      valid = previous;
    }
    return support;
  };
  return { totals, supports };
}
const regionCache = new Map<string, number[][] | null>();
function regionSupports(domains: number[][]): number[][] | null {
  const key = domains.map(group => group.join(',')).join(';');
  if (regionCache.has(key)) return regionCache.get(key)!;
  const assignments = domains.map(regionAssignments);
  const common = new Set([...assignments[0].totals].filter(sum => assignments.every(a => a.totals.has(sum))));
  const support = common.size ? assignments.map(a => a.supports(common)) : null;
  if (regionCache.size >= 4096) regionCache.clear();
  regionCache.set(key, support);
  return support;
}
export function propagateVariant(g: Grid, lines: number[][], variant: Variant, loops: boolean[] = []): boolean {
  const domain = (c: number) => g.values[c] ? bit(g.values[c]) : g.cands[c];
  let changed = true;
  while (changed) {
    changed = false;
    const restrict = (c: number, mask: number): boolean => {
      const next = domain(c) & mask;
      if (!next) return false;
      if (!g.values[c] && next !== g.cands[c]) { g.cands[c] = next; changed = true; }
      return true;
    };
    for (const [index, line] of lines.entries()) {
      if (variant === 'renban') {
        const support = renbanSupports(line.map(domain));
        if (!line.every((c, i) => restrict(c, support[i]))) return false;
      } else if (variant === 'german-whispers') {
        const path = loops[index] ? [...line, line[0]] : line;
        for (let i = 1; i < path.length; i++) {
          const a = path[i - 1], b = path[i]; let sa = 0, sb = 0;
          for (const x of digitsOf(domain(a))) for (const y of digitsOf(domain(b))) if (Math.abs(x - y) >= 5) { sa |= bit(x); sb |= bit(y); }
          if (!restrict(a, sa) || !restrict(b, sb)) return false;
        }
      } else if (variant === 'region-sum') {
        const groups = regions(line), supports = regionSupports(groups.map(group => group.map(domain)));
        if (!supports) return false;
        for (const [i, group] of groups.entries()) {
          if (!group.every((c, j) => restrict(c, supports[i][j]))) return false;
        }
      }
    }
  }
  return !isBroken(g);
}
