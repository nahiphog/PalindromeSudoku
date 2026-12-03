import { adjacent, linesOverlap } from './puzzle';
import { lineSatisfied, regions, type LoopMode, type Variant } from './variants';

const neighbors = Array.from({ length: 81 }, (_, c) => Array.from({ length: 81 }, (_, i) => i).filter(i => adjacent(c, i)));
export function findVariantLines(values: number[], lengths: number[], symmetric: boolean, variant: Variant, mode: LoopMode, random: () => number, deadline: number): { lines: number[][]; loops: boolean[] } | null {
  const shuffle = <T>(input: T[]) => {
    const a = [...input]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a;
  };
  const lines: number[][] = [], loops: boolean[] = [], remaining = [...lengths].sort((a, b) => b - a);
  const groups = lengths.length / (symmetric ? 2 : 1);
  if (mode === 'some' && groups < 2) return null;
  // Mixed mode guarantees at least one closed and one open line; symmetric partners match.
  const eligible = remaining.filter(n => n >= 3 && (variant !== 'german-whispers' || n % 2 === 0)).length / (symmetric ? 2 : 1);
  if (mode === 'some' && !eligible) return null;
  const closedGroups = mode === 'all' ? groups : mode === 'some' ? 1 + Math.floor(random() * Math.min(eligible, groups - 1)) : 0;
  let groupIndex = 0;
  while (remaining.length) {
    const closed = groupIndex++ < closedGroups;
    const selected = closed ? remaining.findIndex(n => n >= 3 && (variant !== 'german-whispers' || n % 2 === 0)) : 0;
    if (selected < 0) return null;
    const length = remaining.splice(selected, 1)[0];
    if (symmetric) remaining.splice(remaining.indexOf(length), 1);
    if (closed && (length < 3 || (variant === 'german-whispers' && length % 2))) return null;
    let nodes = 0;
    const extend = (path: number[]): number[] | null => {
      if (++nodes > 12000 || performance.now() >= deadline) return null;
      const ds = path.map(c => values[c]);
      if (variant === 'renban' && (new Set(ds).size !== ds.length || Math.max(...ds) - Math.min(...ds) >= length)) return null;
      if (variant === 'german-whispers' && ds.length > 1 && Math.abs(ds.at(-1)! - ds.at(-2)!) < 5) return null;
      const partner = path.map(c => 80 - c);
      if (symmetric) {
        const pd = partner.map(c => values[c]);
        if (variant === 'renban' && (new Set(pd).size !== pd.length || Math.max(...pd) - Math.min(...pd) >= length)) return null;
        if (variant === 'german-whispers' && pd.length > 1 && Math.abs(pd.at(-1)! - pd.at(-2)!) < 5) return null;
      }
      const complete = path.length === length;
      if (complete && closed && !adjacent(path[0], path.at(-1)!)) return null;
      const proposed = [...lines, path, ...(symmetric ? [partner] : [])];
      const flags = [...loops, complete && closed, ...(symmetric ? [complete && closed] : [])];
      if (linesOverlap(proposed, flags)) return null;
      if (complete) {
        if (variant === 'region-sum' && regions(path).length < 2) return null;
        if (!lineSatisfied(values, path, variant, closed) || (symmetric && !lineSatisfied(values, partner, variant, closed))) return null;
        return path;
      }
      for (const c of shuffle(neighbors[path.at(-1)!])) {
        if (path.includes(c)) continue;
        const found = extend([...path, c]); if (found) return found;
      }
      return null;
    };
    let found: number[] | null = null;
    for (const c of shuffle(Array.from({ length: 81 }, (_, i) => i))) {
      found = extend([c]); if (found || nodes > 12000 || performance.now() >= deadline) break;
    }
    if (!found) return null;
    lines.push(found); loops.push(closed);
    if (symmetric) { lines.push(found.map(c => 80 - c)); loops.push(closed); }
  }
  return { lines, loops };
}
