import { lineMarkup, variantOf, VARIANTS } from './variants';
import type { Generated } from './generator';
import { bindVariantOptions, generationOptionsMarkup, readGenerationOptions } from './generation-options';
import { encodePuzzle } from './puzzle';
import { rememberOptions } from './saved-options';
import { gridImageBlob } from './grid-image';

const TRIAL_COUNTS = [1, 10, 100, 1000, 10000, 100000, 1000000];
const DEFAULT_TRIAL_COUNT = 1000000;

export function mountSimulation(root: HTMLElement, open: (result: Generated) => void) {
  root.innerHTML = `<section class="card"><h1>Simulation</h1>
  <p>Choose generation settings and rate multiple puzzles.</p>
  ${generationOptionsMarkup('sim-', '5, 5, 5, 5')}
  <div class="generation-options"><label>Total trials <select id="sim-trials">${TRIAL_COUNTS.map(count => `<option value="${count}"${count === DEFAULT_TRIAL_COUNT ? ' selected' : ''}>${count.toLocaleString()}</option>`).join('')}</select></label>
  <label>Minimum difficulty <select id="sim-min">${[0, 500, 1000, 2000, 10000, 10000000].map(value => `<option value="${value}"${value === 1000 ? ' selected' : ''}>${value.toLocaleString()}</option>`).join('')}</select></label>
  <label><input id="sim-logical" type="checkbox" checked> Display grids without brute force</label></div>
  <button id="sim-start" class="primary">Start simulation</button>
  <p id="sim-status" role="status">Ready.</p><progress id="sim-progress" value="0" max="${DEFAULT_TRIAL_COUNT}" aria-label="Completed trials"></progress>
  <p id="sim-counts"></p><h2>Difficulty distribution</h2><div id="sim-chart"></div>
  <h2>Matching grids</h2><p>Highest difficulty first.</p>
  <button id="sim-prev" class="outline">Previous page</button> <button id="sim-next" class="outline">Next page</button>
  <div id="sim-results"></div><textarea id="sim-copy" readonly hidden aria-label="Puzzle string"></textarea></section>`;
  const el = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector<T>('#sim-' + id)!;
  rememberOptions(root, 'simulation');
  bindVariantOptions(root, 'sim-');
  let worker: Worker | null = null, total = Number(el<HTMLSelectElement>('trials').value), completed = 0, failed = 0, page = 0;
  const scores = new Map<number, number>();
  const matches: { trial: number; result: Generated }[] = [];
  function render() {
    const progress = el<HTMLProgressElement>('progress');
    progress.max = total; progress.value = completed + failed;
    el('counts').textContent = `${completed} completed · ${matches.length} matching · ${failed} failed`;
    el('start').textContent = worker ? 'Stop simulation' : 'Start simulation';
    root.querySelectorAll<HTMLInputElement | HTMLSelectElement>('.generation-options input, .generation-options select').forEach(input => { input.disabled = !!worker; });
    el<HTMLButtonElement>('prev').disabled = page === 0;
    el<HTMLButtonElement>('next').disabled = (page + 1) * 12 >= matches.length;
    let maximum = 0;
    for (const score of scores.keys()) maximum = Math.max(maximum, score);
    const width = Math.max(250, Math.ceil((maximum + 1) / 5000) * 250);
    const bins = new Map<number, number>();
    for (const [score, count] of scores) {
      const low = Math.floor(score / width) * width;
      bins.set(low, (bins.get(low) ?? 0) + count);
    }
    el('chart').innerHTML = [...bins].sort(([a], [b]) => a - b).map(([low, count]) =>
      `<div><span>${low}–${low + width - 1}</span> <meter min="0" max="${completed}" value="${count}" aria-label="${low}–${low + width - 1}"></meter> ${count}</div>`).join('') || '<p>No completed trials yet.</p>';
    el('results').replaceChildren();
    for (const { trial, result } of matches.slice(page * 12, page * 12 + 12)) {
      const card = document.createElement('article');
      card.className = 'card';
      const { puzzle, analysis, elapsed } = result;
      const lines = lineMarkup(puzzle);
      card.innerHTML = `<h3>Trial ${trial}</h3><div class="board" style="max-width:260px"><svg class="line-overlay" viewBox="0 0 900 900" aria-hidden="true">${lines}</svg><div class="cells">${puzzle.givens.map((digit, cell) => `<div class="cell given ${[2, 5].includes(cell % 9) ? 'box-right' : ''} ${[2, 5].includes(Math.floor(cell / 9)) ? 'box-bottom' : ''}">${digit || ''}</div>`).join('')}</div></div>
      <p>${analysis.level} · ${analysis.score} points · ${puzzle.givens.filter(Boolean).length} givens · ${(elapsed / 1000).toFixed(2)} s</p>
      <p>${VARIANTS[variantOf(puzzle)].name} · Line lengths: ${puzzle.lines.map(line => line.length).join(', ')}</p>
      <p>Hardest technique: ${analysis.hardest}</p><div class="simulation-actions"><button class="primary">View walkthrough</button><button class="outline">Copy puzzle string</button><button class="outline">Copy grid image</button><button class="outline" hidden>Save grid image</button></div><p class="copy-status" role="status"></p>`;
      const [walk, copy, copyImage, saveImage] = card.querySelectorAll('button');
      const feedback = card.querySelector<HTMLElement>('.copy-status')!;
      walk.onclick = () => open(result);
      copy.onclick = async () => {
        const text = encodePuzzle(puzzle);
        try { await navigator.clipboard.writeText(text); feedback.textContent = 'Puzzle string copied.'; }
        catch { const field = el<HTMLTextAreaElement>('copy'); field.hidden = false; field.value = text; field.focus(); field.select(); feedback.textContent = 'Select and copy the puzzle string in the text box below.'; }
      };
      copyImage.onclick = async () => {
        copyImage.disabled = true;
        try {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': gridImageBlob(puzzle) })]);
          feedback.textContent = 'Grid image copied.';
        } catch {
          feedback.textContent = 'Image copying is unavailable. Use Save grid image instead.';
          saveImage.hidden = false;
        } finally { copyImage.disabled = false; }
      };
      saveImage.onclick = async () => {
        try {
          const url = URL.createObjectURL(await gridImageBlob(puzzle));
          const link = document.createElement('a');
          link.href = url; link.download = `one-line-sudoku-trial-${trial}.png`; link.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          feedback.textContent = 'Grid image saved.';
        } catch { feedback.textContent = 'Could not create the grid image. Please try again.'; }
      };
      el('results').append(card);
    }
  }
  function stop(message: string) {
    worker?.terminate(); worker = null; el('status').textContent = message; render();
  }
  el('start').onclick = () => {
    if (worker) { stop('Stopped. Completed results are retained.'); return; }
    total = Number(el<HTMLSelectElement>('trials').value);
    const minimum = Number(el<HTMLSelectElement>('min').value);
    const logical = el<HTMLInputElement>('logical').checked;
    const settings = readGenerationOptions(root, 'sim-');
    completed = failed = page = 0;
    scores.clear(); matches.length = 0;
    const active = new Worker(new URL('./solver.worker.ts', import.meta.url), { type: 'module' });
    worker = active;
    function next() {
      if (completed + failed === total) { stop('Simulation complete.'); return; }
      el('status').textContent = `Generating trial ${completed + failed + 1} of ${total}…`;
      active.postMessage({ action: 'generate', options: settings });
    }
    active.onmessage = ({ data }: MessageEvent<{ generated?: Generated; error?: string }>) => {
      if (worker !== active) return;
      if (data.error) { failed++; stop(data.error); return; }
      if (!data.generated) return;
      const result = data.generated;
      completed++;
      const { score, guesses } = result.analysis;
      scores.set(score, (scores.get(score) ?? 0) + 1);
      if (score >= minimum && (!logical || guesses === 0)) {
        matches.push({ trial: completed + failed, result });
        matches.sort((a, b) => b.result.analysis.score - a.result.analysis.score);
      }
      render(); next();
    };
    active.onerror = () => { failed++; stop('The simulation worker failed.'); };
    render(); next();
  };
  el('prev').onclick = () => { page--; render(); };
  el('next').onclick = () => { page++; render(); };
  render();
}
