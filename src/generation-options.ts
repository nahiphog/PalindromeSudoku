import { VARIANTS, canLoop, type Variant, type LoopMode } from './variants';
import type { GenerationOptions } from './generator';

export const defaultLineLengths = (variant: Variant, fallback = '6,6,6,6') => variant === 'region-sum' ? '4,4' : fallback;

export function generationOptionsMarkup(prefix = '', defaultLengths = '6,6,6,6') {
  return `<div class="generation-options" data-default-lengths="${defaultLengths}">
    <label>Puzzle type <select id="${prefix}variant">${Object.entries(VARIANTS).map(([key, v]) => `<option value="${key}">${v.name}</option>`).join('')}</select></label>
    <p id="${prefix}variant-rule" class="variant-rule"></p>
    <label id="${prefix}loop-control" hidden>Closed loops <select id="${prefix}loop-mode"><option value="none">None</option><option value="some">Some</option><option value="all">All</option></select></label>
    <label>Line lengths (comma-separated) <input id="${prefix}line-lengths" type="text" value="${defaultLengths}" placeholder="Random when blank" aria-describedby="${prefix}line-lengths-hint"><span id="${prefix}line-lengths-hint" class="muted">Lengths 2–15 supported; for example, 6,6,6,6. Leave blank for random lengths, chosen anew for each simulation trial.</span></label>
    <label><input id="${prefix}symmetric-lines" type="checkbox" checked> Rotationally symmetric lines</label>
    <label><input id="${prefix}symmetric" type="checkbox" checked> Rotationally symmetric givens</label>
    <label><input id="${prefix}empty-lines" type="checkbox" checked> Leave line cells empty</label>
    <label><input id="${prefix}logical-only" type="checkbox" checked> Logical techniques only</label>
  </div>`;
}

export function readGenerationOptions(root: ParentNode, prefix = ''): GenerationOptions {
  const input = (name: string) => root.querySelector<HTMLInputElement>(`#${prefix}${name}`)!;
  const lengths = input('line-lengths').value.trim();
  return {
    variant: root.querySelector<HTMLSelectElement>(`#${prefix}variant`)!.value as Variant,
    loopMode: root.querySelector<HTMLSelectElement>(`#${prefix}loop-mode`)!.value as LoopMode,
    lengths: lengths ? lengths.split(',').map(value => Number(value.trim())) : [],
    symmetricLines: input('symmetric-lines').checked,
    symmetric: input('symmetric').checked,
    emptyLines: input('empty-lines').checked,
    logicalOnly: input('logical-only').checked,
  };
}

export function bindVariantOptions(root: HTMLElement, prefix = '') {
  const select = root.querySelector<HTMLSelectElement>('#' + prefix + 'variant')!;
  const lengths = root.querySelector<HTMLInputElement>('#' + prefix + 'line-lengths')!;
  const fallback = root.querySelector<HTMLElement>('.generation-options')!.dataset.defaultLengths!;
  let previous = select.value as Variant;
  const update = () => {
    const variant = select.value as Variant;
    root.querySelector<HTMLElement>('#' + prefix + 'variant-rule')!.textContent = VARIANTS[variant].rule;
    root.querySelector<HTMLElement>('#' + prefix + 'loop-control')!.hidden = !canLoop(variant);
    if (!canLoop(variant)) root.querySelector<HTMLSelectElement>('#' + prefix + 'loop-mode')!.value = 'none';
    const loopHint = variant === 'german-whispers' ? ' Closed loops require even lengths of at least 4.' : variant === 'region-sum' ? ' Closed loops need at least 3 cells.' : '';
    root.querySelector<HTMLElement>('#' + prefix + 'line-lengths-hint')!.textContent = `Lengths 2–${variant === 'renban' ? 9 : 15} supported. Leave blank for random lengths.${loopHint}`;
  };
  select.addEventListener('change', () => {
    if (lengths.value.replaceAll(' ', '') === defaultLineLengths(previous, fallback).replaceAll(' ', '')) lengths.value = defaultLineLengths(select.value as Variant, fallback);
    previous = select.value as Variant;
    update();
    // Save the updated preset and any reset loop option after the variant change.
    lengths.dispatchEvent(new Event('change', { bubbles: true }));
  });
  update();
}
