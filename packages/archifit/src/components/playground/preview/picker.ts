// Selecting parts in a read-only diagram and copying them, to edit or as a PNG. The HTML file and the
// shared diagram page both use it, so it works on the DOM that React Flow leaves and not on React.

import { translator, type Locale, type Localized } from '@/i18n/localized';
import { inflate, rectsIntersect, type Rect } from '@/utils/playground/geometry';
import {
  copiedParts,
  partitionMarqueeSelection,
  pickedSnapshot,
  selectionBounds,
  type PickParts,
} from '@/utils/playground/selection';
import type { Diagram } from '@/utils/playground/shareLink';

import { copyOrSave, drawPng, viewOf } from './drawImage';
import { badgeSpot } from './view';

// A press that moves less than this is a click.
const DRAG_START = 4;
const NOTE_TIME = 2500;

const KEYS = () =>
  /Mac|iPhone|iPad/.test(navigator.platform)
    ? { copy: '⌘C', png: '⌘⇧C' }
    : { copy: 'Ctrl+C', png: 'Ctrl+Shift+C' };

const NOTE = {
  copiedParts: {
    en: 'Copied. Paste it on the ArchiFit canvas.',
    ko: '복사했습니다. ArchiFit 캔버스에 붙여넣을 수 있습니다.',
  },
  copying: { en: 'Copying…', ko: '복사하는 중…' },
  copied: { en: 'Copied as PNG', ko: 'PNG로 복사했습니다' },
  copiedAll: { en: 'Copied the whole diagram as PNG', ko: '그림 전체를 PNG로 복사했습니다' },
  saved: {
    en: 'This browser blocked the copy, so the PNG was saved as a file',
    ko: '브라우저가 복사를 막아 PNG 파일로 저장했습니다',
  },
  failed: { en: "Couldn't create the PNG", ko: 'PNG를 만들지 못했습니다' },
} satisfies Record<string, Localized>;

// The canvas used last. A page can have several, and one key press copies from one.
let active: HTMLElement | null = null;

export interface PickerOptions {
  // The element around React Flow. Must be positioned.
  canvas: HTMLElement;
  diagram: Diagram;
  parts: PickParts;
  locale: Locale;
  // The user is selecting parts here. A pinned highlight no longer applies, and while busy is true,
  // highlighting what the pointer is over would hide the selection.
  onPick: (busy: boolean) => void;
}

export interface Picker {
  // Follows a selection made outside, such as a click that opens the explanation card.
  select: (ids: string[]) => void;
  // Space is held, so dragging moves the view.
  readonly panning: boolean;
  detach: () => void;
}

export function attachPicker({ canvas, diagram, parts, locale, onPick }: PickerOptions): Picker {
  const t = translator(locale);
  const listening = new AbortController();
  const { signal } = listening;
  const ids = [...parts.holders, ...parts.nodes].map((n) => n.id);

  let picked = new Set<string>();
  let pickedHere = false;
  // The last press on the page was on this canvas.
  let pressedHere = false;
  let space = false;
  let press: { x: number; y: number; at: { x: number; y: number }; keep: Set<string> } | null =
    null;
  let dragging = false;

  const outline = document.head.appendChild(document.createElement('style'));
  const box = document.createElement('div');
  box.style.cssText =
    'position:fixed;z-index:20;pointer-events:none;border:1px solid var(--ring);' +
    'background:color-mix(in srgb,var(--ring) 12%,transparent)';
  const note = document.createElement('div');
  note.setAttribute('role', 'status');
  note.style.cssText =
    'position:absolute;z-index:20;bottom:12px;left:50%;transform:translateX(-50%);max-width:90%;' +
    'pointer-events:none;padding:6px 12px;border:1px solid var(--border);border-radius:3px;' +
    'background:var(--card);color:var(--foreground);font-size:13px';
  note.hidden = true;
  canvas.append(note);

  // The box around the picked parts. Outside the viewport, so a copied image leaves it out and its
  // text keeps one size. The layer cuts it off at the edge of the canvas.
  const layer = document.createElement('div');
  layer.className = 'picked-box';
  layer.style.cssText = 'position:absolute;inset:0;z-index:1;overflow:hidden;pointer-events:none';
  const group = layer.appendChild(document.createElement('div'));
  group.style.cssText =
    'position:absolute;outline:1px solid var(--ring);outline-offset:var(--picked-box-offset)';
  const badge = layer.appendChild(document.createElement('div'));
  badge.setAttribute('role', 'status');
  badge.style.cssText =
    'position:absolute;padding:2px 6px;border-radius:3px;background:var(--ring);' +
    'color:var(--background);font-size:12px;white-space:nowrap';
  let bounds: ReturnType<typeof selectionBounds> = null;
  let spot: number | undefined;
  // What the badge should not cover: the parts, and the names above frames.
  const taken = [
    ...parts.nodes.map((n) => n.drawn ?? n.rect),
    ...parts.holders.flatMap(({ rect, drawn }) =>
      drawn && drawn.y < rect.y ? [{ ...rect, y: drawn.y, height: rect.y - drawn.y }] : []
    ),
  ];
  layer.hidden = true;
  canvas.append(layer);

  // Places the box, and sets the zoom that sizes the selected outline (theme.css).
  function followView() {
    if (!canvas.querySelector('.react-flow__viewport')) return;
    const view = viewOf(canvas);
    canvas.style.setProperty('--diagram-zoom', String(view.zoom));
    if (bounds) {
      const { left, top } = canvas.getBoundingClientRect();
      const toCanvas = ({ x, y, width, height }: Rect): Rect => ({
        x: view.x - left + x * view.zoom,
        y: view.y - top + y * view.zoom,
        width: width * view.zoom,
        height: height * view.zoom,
      });
      const box = toCanvas(bounds.outlined);
      const around = inflate(box, parseFloat(getComputedStyle(group).outlineOffset));
      const { clientWidth: width, clientHeight: height } = canvas;
      const away = !rectsIntersect(around, { x: 0, y: 0, width, height });
      if (badge.hidden !== away) {
        badge.hidden = away;
        hint();
      }
      if (!away) {
        const at = badgeSpot(
          { width: badge.offsetWidth, height: badge.offsetHeight },
          around,
          { width, height: note.hidden ? height : note.offsetTop },
          taken.map(toCanvas),
          spot
        );
        spot = at.spot;
        badge.style.transform = `translate(${at.x}px,${at.y}px)`;
      }
      Object.assign(group.style, {
        transform: `translate(${box.x}px,${box.y}px)`,
        width: `${box.width}px`,
        height: `${box.height}px`,
      });
    }
    // These writes would call it again.
    viewWatch.takeRecords();
  }
  const viewWatch = new MutationObserver(followView);
  viewWatch.observe(canvas, { subtree: true, childList: true, attributeFilter: ['style'] });
  // Calls it once at the start too.
  const sizeWatch = new ResizeObserver(followView);
  sizeWatch.observe(canvas);

  // Screen readers announce every write.
  function write(el: HTMLElement, text: Localized) {
    if (el.textContent !== t(text)) el.textContent = t(text);
  }

  let noteTimer = 0;
  function say(text: Localized, stay = false) {
    clearTimeout(noteTimer);
    write(note, text);
    note.hidden = false;
    if (!stay) noteTimer = window.setTimeout(hint, NOTE_TIME);
  }
  function hint() {
    clearTimeout(noteTimer);
    const count = picked.size;
    note.hidden = !pickedHere || count === 0;
    const { copy, png } = KEYS();
    const copyKeys = { en: `${copy} copy · ${png} PNG`, ko: `${copy} 복사 · ${png} PNG` };
    // The badge already shows the count.
    write(
      note,
      bounds && !badge.hidden
        ? copyKeys
        : { en: `${count} selected · ${copyKeys.en}`, ko: `${count}개 선택 · ${copyKeys.ko}` }
    );
  }

  function show(next: Iterable<string>, here: boolean) {
    const wanted = new Set(next);
    if (here === pickedHere && String([...wanted]) === String([...picked])) return;
    picked = wanted;
    if (picked.size > 0) active = canvas;
    spot = undefined;
    pickedHere = here;
    outline.textContent =
      picked.size > 0
        ? [...picked].map((id) => `.react-flow__node[data-id="${CSS.escape(id)}"]`).join(',') +
          '{outline:var(--selected-width) solid var(--ring);outline-offset:var(--selected-offset)}'
        : '';
    bounds = selectionBounds(picked, parts);
    layer.hidden = !bounds;
    if (bounds) {
      const { count, rect } = bounds;
      const size = `${Math.round(rect.width)} × ${Math.round(rect.height)}`;
      write(badge, { en: `${count} selected · ${size}`, ko: `${count}개 선택 · ${size}` });
    }
    hint();
    if (bounds) followView();
  }
  function pick(next: Iterable<string>) {
    show(next, true);
    onPick(dragging || picked.size > 0);
  }

  const toDiagram = (x: number, y: number) => {
    const view = viewOf(canvas);
    return { x: (x - view.x) / view.zoom, y: (y - view.y) / view.zoom };
  };

  canvas.addEventListener(
    'pointerdown',
    (e) => {
      dragging = false;
      press = null;
      // A finger moves the view.
      if (e.button || e.pointerType === 'touch' || space) return;
      if ((e.target as Element).closest('button,a')) return;
      const add = e.shiftKey || e.metaKey || e.ctrlKey;
      press = {
        x: e.clientX,
        y: e.clientY,
        at: toDiagram(e.clientX, e.clientY),
        keep: new Set(add ? picked : []),
      };
    },
    { capture: true, signal }
  );
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (!press) return;
      if (!dragging) {
        if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < DRAG_START) return;
        dragging = true;
        canvas.setPointerCapture(e.pointerId);
        canvas.append(box);
      }
      const to = toDiagram(e.clientX, e.clientY);
      const { nodeIds, frameIds } = partitionMarqueeSelection(
        {
          x: Math.min(press.at.x, to.x),
          y: Math.min(press.at.y, to.y),
          width: Math.abs(to.x - press.at.x),
          height: Math.abs(to.y - press.at.y),
        },
        press.at,
        parts.nodes,
        parts.holders,
        []
      );
      pick([...press.keep, ...frameIds, ...nodeIds]);
      Object.assign(box.style, {
        left: `${Math.min(press.x, e.clientX)}px`,
        top: `${Math.min(press.y, e.clientY)}px`,
        width: `${Math.abs(e.clientX - press.x)}px`,
        height: `${Math.abs(e.clientY - press.y)}px`,
      });
    },
    { signal }
  );
  const release = () => {
    press = null;
    box.remove();
    if (dragging) onPick(picked.size > 0);
  };
  canvas.addEventListener('pointerup', release, { signal });
  canvas.addEventListener('pointercancel', release, { signal });
  // The right button moves the view.
  canvas.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
  // Keeps a press from selecting text and from focusing a part, where Space would open its card. Text
  // selected before is let go, as on any other press, so that a copy takes the parts.
  canvas.addEventListener(
    'mousedown',
    (e) => {
      if ((e.target as Element).closest('button,a')) return;
      e.preventDefault();
      (document.activeElement as HTMLElement | null)?.blur();
      getSelection()?.removeAllRanges();
    },
    { signal }
  );

  // Runs before the click that opens the explanation card.
  canvas.addEventListener(
    'click',
    (e) => {
      const el = e.target as Element;
      if (dragging) {
        dragging = false;
        e.stopPropagation();
        return;
      }
      if (el.closest('button,a')) return;
      const id = el.closest('.react-flow__node')?.getAttribute('data-id');
      if (e.shiftKey || e.metaKey || e.ctrlKey) {
        e.stopPropagation();
        if (!id) return;
        const next = new Set(picked);
        if (!next.delete(id)) next.add(id);
        pick(next);
      } else if (id && el.closest('.react-flow__node-frame')) {
        e.stopPropagation();
        pick([id]);
      }
    },
    { capture: true, signal }
  );

  // Text the user selected or is typing is left to the browser.
  function takesCopy(): boolean {
    if (active !== canvas || String(getSelection())) return false;
    const focused = document.activeElement;
    if (focused?.closest('input,textarea,select,[contenteditable]')) return false;
    if (picked.size > 0) return true;
    // The whole diagram, only while the user is on it.
    return pressedHere && (canvas.contains(focused) || !focused?.closest('a,button'));
  }
  // The copy event needs no permission and also comes from the Edit menu.
  document.addEventListener(
    'copy',
    (e) => {
      if (!e.clipboardData || !takesCopy()) return;
      e.preventDefault();
      e.clipboardData.setData('text/plain', JSON.stringify(pickedSnapshot(picked, diagram, parts)));
      say(NOTE.copiedParts);
    },
    { signal }
  );
  // Browsers turn the menu command off when no text is selected, unless this is cancelled.
  document.addEventListener('beforecopy', (e) => takesCopy() && e.preventDefault(), { signal });

  async function copyPng() {
    const kept = picked.size > 0 ? copiedParts(picked, parts) : null;
    say(NOTE.copying, true);
    try {
      const done = await copyOrSave('image/png', drawPng(canvas, kept), `${document.title}.png`);
      say(done === 'saved' ? NOTE.saved : kept ? NOTE.copied : NOTE.copiedAll);
    } catch (err) {
      console.error(err);
      say(NOTE.failed);
    }
  }

  addEventListener(
    'pointerdown',
    (e) => {
      pressedHere = canvas.contains(e.target as Element);
      if (pressedHere) active = canvas;
    },
    { capture: true, signal }
  );
  addEventListener(
    'keydown',
    (e) => {
      const el = e.target as Element;
      if (el.closest?.('input,textarea,[contenteditable]')) return;
      // Space on a control presses it.
      if (e.code === 'Space') space = !el.matches?.('button,a,:focus-visible');
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.repeat) return;
      if (active && active !== canvas) return;
      // The physical key, since a Korean keyboard sends another letter.
      if (e.code === 'KeyC' && e.shiftKey) {
        e.preventDefault();
        void copyPng();
      } else if (e.code === 'KeyA' && !e.shiftKey) {
        e.preventDefault();
        getSelection()?.removeAllRanges();
        pick(ids);
      }
    },
    { signal }
  );
  addEventListener('keyup', (e) => e.code === 'Space' && (space = false), { signal });
  addEventListener('blur', () => (space = false), { signal });

  return {
    select: (next) => show(next, false),
    get panning() {
      return space;
    },
    detach() {
      listening.abort();
      if (active === canvas) active = null;
      viewWatch.disconnect();
      sizeWatch.disconnect();
      canvas.style.removeProperty('--diagram-zoom');
      clearTimeout(noteTimer);
      for (const el of [outline, box, layer, note]) el.remove();
    },
  };
}
