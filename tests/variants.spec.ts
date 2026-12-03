import { expect, test } from '@playwright/test';

test('renamed header, exact rules, conditional loop options, and saved selections', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('One line sudoku');
  await expect(page.locator('.brand')).toHaveText('One line sudoku');
  await expect(page.locator('#loop-control')).toBeHidden();
  await page.locator('#variant').selectOption('region-sum');
  await expect(page.locator('#line-lengths')).toHaveValue('4,4');
  await expect(page.locator('#variant-rule')).toHaveText('Normal sudoku rules apply. Along each line, the numbers in every region it passes through have the same sum.');
  await expect(page.locator('#loop-control')).toBeVisible();
  await page.locator('#loop-mode').selectOption('some');
  await page.reload();
  await expect(page.locator('#variant')).toHaveValue('region-sum');
  await expect(page.locator('#loop-mode')).toHaveValue('some');
  await page.locator('#variant').selectOption('renban');
  await expect(page.locator('#line-lengths')).toHaveValue('6,6,6,6');
  await expect(page.locator('#variant-rule')).toHaveText('Normal sudoku rules apply. Digits along lines must form a non-repeating consecutive set, in any order.');
  await expect(page.locator('#loop-control')).toBeHidden();
  await expect(page.locator('#loop-mode')).toHaveValue('none');
  await page.locator('#variant').selectOption('german-whispers');
  await expect(page.locator('#variant-rule')).toHaveText('Normal sudoku rules apply. Digits in cells directly connected by a line must differ by at least 5.');
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'test-results/one-line-mobile.png', fullPage: true });
  await page.goto('/?page=simulation');
  await page.locator('#sim-variant').selectOption('region-sum');
  await page.locator('#sim-loop-mode').selectOption('all');
  await page.reload();
  await expect(page.locator('#sim-variant')).toHaveValue('region-sum');
  await expect(page.locator('#sim-loop-mode')).toHaveValue('all');
});

for (const [variant, color] of [['region-sum', 'rgb(135, 206, 235)'], ['renban', 'rgb(173, 112, 207)'], ['german-whispers', 'rgb(99, 184, 121)']]) {
  test(`generates, displays and imports ${variant} with correct color`, async ({ page }) => {
    test.setTimeout(90000);
    await page.goto('/');
    await page.locator('#variant').selectOption(variant);
    await page.locator('#line-lengths').fill('4');
    await page.locator('#symmetric-lines').uncheck();
    await page.locator('#symmetric').uncheck();
    await page.locator('#empty-lines').uncheck();
    await page.locator('#logical-only').uncheck();
    if (variant !== 'renban') await page.locator('#loop-mode').selectOption('all');
    await page.locator('#generate').click();
    await expect(page.locator('#status-text')).toContainText('Unique puzzle generated', { timeout: 65000 });
    await expect(page.locator('#lines polyline')).toHaveCSS('stroke', color);
    const points = (await page.locator('#lines polyline').getAttribute('points'))!.split(' ');
    expect(points.length).toBe(variant === 'renban' ? 4 : 5);
    if (variant !== 'renban') expect(points[0]).toBe(points.at(-1));
    await page.screenshot({ path: `test-results/${variant}.png`, fullPage: true });
    const saved = await page.evaluate(() => localStorage.getItem('palindrome-studio-v1')!);
    const puzzle = JSON.parse(saved);
    expect(puzzle.variant).toBe(variant);
    const imageColor = await page.evaluate(async puzzle => {
      const { gridImageCanvas } = await import('/src/grid-image.ts');
      const canvas = gridImageCanvas(puzzle, Array(81).fill(0));
      const line = puzzle.lines[0], a = line.at(-1), b = puzzle.loops?.[0] ? line[0] : line.at(-2);
      const x = 52 + (a % 9 * .75 + b % 9 * .25) * 100;
      const y = 52 + (Math.floor(a / 9) * .75 + Math.floor(b / 9) * .25) * 100;
      return [...canvas.getContext('2d')!.getImageData(x, y, 1, 1).data].slice(0, 3);
    }, puzzle);
    expect(`rgb(${imageColor.join(', ')})`).toBe(color);
    await page.goto('/?page=import-grid');
    await page.locator('#import-text').fill(saved); await page.locator('#load').click();
    await expect(page.locator('#status-text')).toContainText('Exactly one solution', { timeout: 20000 });
    await expect(page.locator('#lines polyline')).toHaveCSS('stroke', color);
    await page.locator('#reveal').click();
    await expect(page.locator('#cells .digit')).toHaveCount(81);
  });
}
