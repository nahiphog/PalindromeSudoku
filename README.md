# One line sudoku

A browser-based TypeScript/Vite generator, solver, and analysis studio for four Sudoku variants. Based on the visual design and shared solving foundation of [ThermoSudoku](https://github.com/nahiphog/ThermoSudoku). The original 12321 logo is retained.

## Variants

Normal Sudoku rules apply to every puzzle.

- **Palindrome sudoku (grey):** digits along each line read the same in both directions.
- **Region sum lines (light blue):** along each line, the numbers in every region it passes through have the same sum. A region is a 3×3 box; all cells of that line in a box contribute to that box's sum, including when the path re-enters it.
- **Renban (purple):** digits along each line form a non-repeating consecutive set, in any order.
- **German whispers (green):** digits in cells directly connected by a line differ by at least 5.

Region sum lines and German whispers offer **None / Some / All** closed loops. Some guarantees both open and closed lines. A closed loop connects the last cell to the first; German whispers enforces its difference rule on that edge too. With line symmetry, partners have the same loop status, so Some requires at least four lines (two without symmetry). German whispers loops need even lengths of at least four.

## Run locally

```sh
npm ci
npm run dev
```

```sh
npm test
npm run build
npm run test:e2e
```

Browser tests require Playwright Chromium (`npx playwright install chromium`). Production output is `dist/`. Relative assets support GitHub Pages repository subpaths. The included Pages workflow runs unit tests and builds before deploying; set the repository's Pages source to GitHub Actions.

## Features

- Generate unique puzzles with custom or random line lengths, optional rotational line/clue symmetry, empty line cells, and logical-only solving.
- Import puzzle JSON, compact puzzle strings, or 81 digits with 0 / . blanks. The displayed grid is read-only.
- Check for zero, one, or multiple solutions. Multiple solutions display two completions with differing cells highlighted; timeouts remain inconclusive.
- Reveal a verified solution without changing the original givens or exports.
- Follow a walkthrough with candidate eliminations, placements, successful guesses, technique tallies, and estimated difficulty.
- Display all candidates, Snyder notes, or no notes.
- Run batch simulations with difficulty distributions and filtered results; open each result's walkthrough.
- Copy puzzle strings, export JSON, and save PNG images with the variant's line color and loop closure.
- Save the current puzzle and independent Generate/Simulation settings in local storage.

## Solver and generation

The shared solver applies normal row, column and box constraints together with the selected variant's rule at every search node. Palindrome equality propagates mirrored domains; Renban uses exact all-different matching over consecutive intervals; whispers filters adjacent digit pairs; region sums intersect attainable box totals and remove unsupported candidates. Region sums use non-repeating assignments within each box; search and shared Sudoku deductions additionally enforce relationships between boxes.

The logical repertoire includes singles, locked candidates, naked/hidden subsets (2–4), basic fish (2–4), XY/XYZ/W wings, skyscrapers, two-string kites, empty rectangles, and Phistomefel Ring. Palindrome locked candidates runs only for palindrome puzzles. The imported sudokUI modules remain unchanged; see THIRD_PARTY_NOTICES.md.

Each productive line-reduction round adds 5 points. Palindrome locked candidates adds 50 and Phistomefel Ring adds 200 per productive step. Other logical techniques use sudokUI weights. Each retained Brute force guess adds 10,000. Walkthroughs and scores retain only the successful solution path; difficulty is an engine estimate, not a calibrated human rating.

Generation starts from shuffled standard-pattern Sudoku completions, constructs compatible lines, and tests shuffled clue removals (rotational pairs when enabled). Accepted removals preserve proven uniqueness. Logical-only mode additionally requires the shared logical runner to finish without guessing. The generator verifies uniqueness again and records a walkthrough before returning. Remaining clues or rotational clue groups are necessary for uniqueness under the selected line constraints; this does not imply a globally minimum clue count.

Generation supports at most 12 disjoint, non-crossing lines and 65 line cells. Lengths are 2–15, or 2–9 for Renban. Adjacent cells may be orthogonal or diagonal. Generated region sum lines cross at least two boxes. Some requested layouts may be infeasible; generation retries for up to 60 seconds and reports failure instead of accepting an unverified puzzle. Checks and walkthroughs have 15-second budgets. Workers can be cancelled without changing the current puzzle.

## Data formats and compatibility

JSON retains version 1:

```json
{ "version": 1, "variant": "region-sum", "values": [], "givens": [], "lines": [], "loops": [] }
```

The example shows field names; values and givens must each contain 81 digits (0–9). Lines contain distinct adjacent row-major cell indices (0–80). Optional loops contains one boolean per line; do not repeat the first cell in the stored path. A nonzero given must match its value. Variant IDs are palindrome, region-sum, renban, and german-whispers. Missing variant defaults to palindrome; missing loops means open lines, preserving older saved puzzles.

Legacy palindrome strings remain `PS1|<81 givens>|<paths>`. Other variants use `OLS1|<variant>|<81 givens>|<paths>`. Each path concatenates two-digit row/column coordinates; semicolons separate paths. Prefix a closed path with L. Strings and JSON preserve puzzle rules and geometry, not a revealed solution or walkthrough. Plain 81-digit grids default to classic Sudoku (palindrome type with no lines).

GPL-3.0-only. All puzzle processing stays in the browser. The inherited stylesheet loads Google Fonts with system fallbacks.
