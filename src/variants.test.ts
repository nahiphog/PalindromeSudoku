import { describe, expect, it } from 'vitest';
import { blank, decodePuzzle, encodePuzzle, validatePuzzle } from './puzzle';
import { bit, digitsOf, gridFromValues } from './vendor/sudokui/board';
import { lineSatisfied, propagateVariant, regions, type Variant } from './variants';
import { solve } from './solver';
import { completedGrid, generate } from './generator';
import { findVariantLines } from './variant-generator';

const rng = (seed: number) => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
const mask = (...digits: number[]) => digits.reduce((m, d) => m | bit(d), 0);

it('groups both supplied region-sum examples by box, including box re-entry', () => {
  expect(regions([1, 2, 3, 4, 5, 6, 7])).toEqual([[1, 2], [3, 4, 5], [6, 7]]);
  expect(regions([23, 14, 15, 16, 25, 34, 33])).toEqual([[23, 14], [15, 16, 25], [34, 33]]);
  expect(regions([2, 3, 12, 11])).toEqual([[2, 11], [3, 12]]);
  const values = Array(81).fill(0);
  [4, 5, 1, 2, 6, 7, 2].forEach((d, i) => values[i + 1] = d);
  expect(lineSatisfied(values, [1, 2, 3, 4, 5, 6, 7], 'region-sum')).toBe(true);
  values[7] = 3;
  expect(lineSatisfied(values, [1, 2, 3, 4, 5, 6, 7], 'region-sum')).toBe(false);
});

it('propagates equal region sums in both directions', () => {
  const g = gridFromValues(Array(81).fill(0));
  g.cands[1] = mask(4); g.cands[2] = mask(5); g.cands[3] = mask(1); g.cands[4] = mask(2); g.cands[5] = mask(5, 6, 7);
  expect(propagateVariant(g, [[1, 2, 3, 4, 5]], 'region-sum')).toBe(true);
  expect(digitsOf(g.cands[5])).toEqual([6]);
});

it('enforces a non-repeating Renban set in any order, including matching restrictions', () => {
  const line = [7, 17, 26, 25], values = Array(81).fill(0);
  [5, 2, 4, 3].forEach((d, i) => values[line[i]] = d);
  expect(lineSatisfied(values, line, 'renban')).toBe(true);
  values[25] = 6; expect(lineSatisfied(values, line, 'renban')).toBe(false);
  values[25] = 2; expect(lineSatisfied(values, line, 'renban')).toBe(false);
  const g = gridFromValues(Array(81).fill(0));
  g.cands[7] = mask(2, 3); g.cands[17] = mask(2, 3); g.cands[26] = mask(2, 3, 4); g.cands[25] = mask(5);
  expect(propagateVariant(g, [line], 'renban')).toBe(true);
  expect(digitsOf(g.cands[26])).toEqual([4]);
});

it('checks the closing whisper edge as well as consecutive edges', () => {
  const line = [0, 1, 10, 9], values = Array(81).fill(0);
  [4, 9, 1, 6].forEach((d, i) => values[line[i]] = d);
  expect(lineSatisfied(values, line, 'german-whispers')).toBe(true);
  expect(lineSatisfied(values, line, 'german-whispers', true)).toBe(false);
  const g = gridFromValues(Array(81).fill(0));
  line.forEach(c => g.cands[c] = bit(values[c]));
  expect(propagateVariant(g, [line], 'german-whispers', [true])).toBe(false);
});

it('round-trips variants and loops, retaining legacy palindrome compatibility', () => {
  for (const variant of ['region-sum', 'renban', 'german-whispers'] as Variant[]) {
    const p = { ...blank(), variant, lines: [[2, 3, 12, 11]], loops: [variant !== 'renban'] };
    expect(decodePuzzle(encodePuzzle(p))).toEqual(p);
    expect(decodePuzzle(JSON.stringify(p))).toEqual(p);
  }
  expect(decodePuzzle(encodePuzzle(blank()))).toEqual(blank());
  expect(() => validatePuzzle({ ...blank(), variant: 'renban', lines: [[0, 1, 10, 9]], loops: [true] })).toThrow(/Loops/);
  expect(() => validatePuzzle({ ...blank(), variant: 'region-sum', lines: [[0, 1, 2, 3]], loops: [true] })).toThrow(/endpoints/);
  expect(() => validatePuzzle({ ...blank(), variant: 'region-sum', lines: [[0, 10, 9, 1]], loops: [true] })).toThrow(/cross/);
});

it('rejects a completed Sudoku that violates each new variant', () => {
  const values = completedGrid(rng(8));
  for (const variant of ['region-sum', 'renban', 'german-whispers'] as Variant[]) {
    let line: number[] = [];
    for (let c = 0; c < 8; c++) {
      const trial = variant === 'region-sum' ? [2, 3] : [c, c + 1];
      if (!lineSatisfied(values, trial, variant)) { line = trial; break; }
    }
    expect(line.length).toBeGreaterThan(0);
    expect(solve({ ...blank(), values, givens: values, variant, lines: [line] }).solutions).toHaveLength(0);
  }
});

describe('variant generation', () => {
  for (const variant of ['region-sum', 'renban', 'german-whispers'] as Variant[]) {
    it(`generates and independently verifies ${variant}`, () => {
      const result = generate({ variant, lengths: [4], symmetricLines: false, symmetric: false, emptyLines: false, logicalOnly: false }, undefined, rng(42), 15000);
      expect(lineSatisfied(result.solution, result.puzzle.lines[0], variant)).toBe(true);
      const verified = solve(result.puzzle, 5000, false);
      expect(verified.exhausted).toBe(true); expect(verified.solutions).toEqual([result.solution]);
      expect(result.analysis.frames.at(-1)!.values).toEqual(result.solution);
      expect(result.analysis.techniques['Palindrome matching']).toBeUndefined();
    }, 22000);
  }
  for (const variant of ['region-sum', 'german-whispers'] as Variant[]) for (const mode of ['none', 'some', 'all'] as const) {
    it(`constructs ${mode} loops for ${variant}`, () => {
      const random = rng(17); let layout = null; let solution: number[] = [];
      const deadline = performance.now() + 10000;
      while (!layout && performance.now() < deadline) {
        solution = completedGrid(random);
        layout = findVariantLines(solution, [4, 4], false, variant, mode, random, deadline);
      }
      expect(layout).not.toBeNull();
      expect(layout!.loops.filter(Boolean)).toHaveLength(mode === 'all' ? 2 : mode === 'some' ? 1 : 0);
      layout!.lines.forEach((line, i) => expect(lineSatisfied(solution, line, variant, layout!.loops[i])).toBe(true));
      expect(() => validatePuzzle({ ...blank(), variant, ...layout! })).not.toThrow();
    }, 12000);
  }
});
