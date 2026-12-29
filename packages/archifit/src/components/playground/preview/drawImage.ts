// Draws the diagram, or some of its parts, as an image. Works on a copy of the page, so the view stays.

// Room around the drawing, in diagram units
const MARGIN = 24;
const PIXEL_RATIO = 2;
// Browsers refuse larger canvases.
const MAX_SIDE = 8192;

const NODE = '.react-flow__node';
const EDGE = '.react-flow__edge';

interface Kept {
  nodeIds: ReadonlySet<string>;
  edgeIds: ReadonlySet<string>;
}

// Leaves the pointer effects of the page out of the image.
const PLAIN =
  `[data-png] :is(${NODE},${EDGE},[data-edge-id])` +
  '{opacity:1!important;outline:none!important;transition:none!important}';

// html-to-image copies the computed style of HTML elements and of <svg>, not of what is inside it.
const SVG_LOOK = [
  'fill',
  'fill-opacity',
  'stroke',
  'stroke-width',
  'stroke-opacity',
  'stroke-dasharray',
  'stroke-linecap',
  'stroke-linejoin',
  'opacity',
  'display',
  'visibility',
  'font',
  'letter-spacing',
  'text-anchor',
  'dominant-baseline',
];

export const viewportOf = (canvas: Element) =>
  canvas.querySelector<HTMLElement>('.react-flow__viewport')!;

/** Position and zoom of the diagram on the screen */
export function viewOf(canvas: Element): { x: number; y: number; zoom: number } {
  const { a, e, f } = new DOMMatrixReadOnly(getComputedStyle(viewportOf(canvas)).transform);
  const flow = canvas.querySelector('.react-flow')!.getBoundingClientRect();
  return { x: flow.left + e, y: flow.top + f, zoom: a };
}

// The parts, lines, line labels, and holder backgrounds to draw, or to leave out.
function pieces(root: Element, wanted: boolean, kept: Kept | null): Element[] {
  const isKept = (el: Element) => {
    if (!kept) return true;
    const node =
      el.getAttribute('data-holder-id') ?? (el.matches(NODE) && el.getAttribute('data-id'));
    if (node) return kept.nodeIds.has(node);
    return kept.edgeIds.has((el.getAttribute('data-edge-id') ?? el.getAttribute('data-id'))!);
  };
  const all = root.querySelectorAll(`${NODE},${EDGE},[data-edge-id],[data-holder-id]`);
  return [...all].filter((el) => isKept(el) === wanted);
}

// Measured on the page, since reasons and labels reach past the size of their part.
function boundsOnScreen(canvas: Element, kept: Kept | null) {
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const piece of pieces(canvas, true, kept)) {
    const shown = piece.matches(EDGE)
      ? piece.querySelectorAll('.react-flow__edge-path')
      : [piece, ...piece.querySelectorAll('*')];
    for (const el of shown) {
      const box = el.getBoundingClientRect();
      if (!box.width && !box.height) continue;
      left = Math.min(left, box.left);
      top = Math.min(top, box.top);
      right = Math.max(right, box.right);
      bottom = Math.max(bottom, box.bottom);
    }
  }
  return { left, top, right, bottom };
}

type Size = { width: number; height: number };

async function draw<T>(
  canvas: HTMLElement,
  kept: Kept | null,
  render: (flow: HTMLElement, size: Size) => Promise<T>
): Promise<T> {
  const { x, y, zoom } = viewOf(canvas);
  const { left, top, right, bottom } = boundsOnScreen(canvas, kept);
  const width = Math.ceil((right - left) / zoom + MARGIN * 2);
  const height = Math.ceil((bottom - top) / zoom + MARGIN * 2);

  // The empty shell of React Flow keeps its theme class. The stand moves it off the screen.
  const flow = canvas.querySelector('.react-flow')!.cloneNode(false) as HTMLElement;
  const viewport = viewportOf(canvas).cloneNode(true) as HTMLElement;
  for (const el of pieces(viewport, false, kept)) el.remove();
  for (const el of viewport.querySelectorAll('.react-flow__handle,.react-flow__edge-interaction')) {
    el.remove();
  }
  // The highlight finds what to embolden by this id.
  for (const el of viewport.querySelectorAll('[data-id]')) el.removeAttribute('data-id');
  viewport.style.transform = `translate(${MARGIN - (left - x) / zoom}px,${MARGIN - (top - y) / zoom}px)`;
  Object.assign(flow.style, {
    width: `${width}px`,
    height: `${height}px`,
    background: 'var(--background)',
  });
  flow.append(viewport);

  const stand = document.createElement('div');
  stand.dataset.png = '';
  stand.inert = true;
  stand.style.cssText = 'position:fixed;top:0;left:-99999px';
  const plain = document.createElement('style');
  plain.textContent = PLAIN;
  stand.append(plain, flow);
  canvas.append(stand);
  for (const el of flow.querySelectorAll<SVGElement>('svg *')) {
    const look = getComputedStyle(el);
    for (const name of SVG_LOOK) el.style.setProperty(name, look.getPropertyValue(name));
  }
  try {
    return await render(flow, { width, height });
  } finally {
    stand.remove();
  }
}

/** Draws the kept parts, or everything when kept is null. `canvas` is the element around React Flow. */
export async function drawPng(canvas: HTMLElement, kept: Kept | null): Promise<Blob> {
  const { toBlob } = await import('html-to-image');
  const blob = await draw(canvas, kept, (flow, size) =>
    toBlob(flow, {
      ...size,
      pixelRatio: Math.min(PIXEL_RATIO, MAX_SIDE / Math.max(size.width, size.height)),
    })
  );
  if (!blob) throw new Error('The browser could not draw the image.');
  return blob;
}

/** Same as drawPng, as SVG markup */
export async function drawSvg(canvas: HTMLElement, kept: Kept | null): Promise<string> {
  const { toSvg } = await import('html-to-image');
  const url = await draw(canvas, kept, (flow, size) => toSvg(flow, size));
  return decodeURIComponent(url.slice(url.indexOf(',') + 1));
}

/** Copies the data, or saves it as a file where the browser blocks the copy. */
export async function copyOrSave(
  type: string,
  data: Promise<Blob>,
  filename: string
): Promise<'copied' | 'saved'> {
  try {
    // Safari allows the copy only if it starts before the image is ready.
    await navigator.clipboard.write([new ClipboardItem({ [type]: data })]);
    return 'copied';
  } catch {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(await data);
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    return 'saved';
  }
}
