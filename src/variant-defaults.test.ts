import { expect, it } from 'vitest';
import { generate } from './generator';
import { defaultLineLengths } from './generation-options';
import { lineSatisfied, type Variant } from './variants';

for (const variant of ['region-sum', 'renban', 'german-whispers'] as Variant[]) {
  it(`generates ${variant} with the default symmetric, empty-line, logical-only settings`, () => {
    let seed = 314159;
    const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    const lengths = defaultLineLengths(variant).split(',').map(Number);
    const result = generate({ variant, lengths, symmetricLines: true, symmetric: true, emptyLines: true, logicalOnly: true }, undefined, random, 25000);
    expect(result.analysis.guesses).toBe(0);
    for (const line of result.puzzle.lines) {
      expect(lineSatisfied(result.solution, line, variant)).toBe(true);
      expect(line.every(c => result.puzzle.givens[c] === 0)).toBe(true);
      expect(result.puzzle.lines).toContainEqual(line.map(c => 80 - c));
    }
  }, 30000);
}
