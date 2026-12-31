// A link that holds a diagram: `/open?src=<source>#v=1&d=<diagram>`. It is after #, so it never
// reaches the server.
// Shared links cannot be changed. Keep the code that reads v=1 even if the format changes.

import { Position } from '@xyflow/system';

import { localePath, type Locale, type Localized } from '@/i18n/localized';
import {
  SNAPSHOT_VERSION,
  type FrameNode,
  type GraphEdge,
  type GraphNode,
  type PlaygroundSnapshot,
} from '@/types/playground';

import { edgeLabelSize, edgePath, routePoints, type RoutedPoints } from './edgePath';
import { edgeLabelText } from './edges';
import { boundsOf, getFrameRect, getNodeRect, inflate, type Rect } from './geometry';
import { isSelfLoop, loopRect, reasonRect } from './layout';
import { parseSnapshot } from './persistence';

const VERSION = '1';

// Maximum characters of the d value in a link
export const MAX_DATA_LENGTH = 16_000;
// Maximum size after decompression. Stops a small link from inflating into huge data.
const MAX_JSON_BYTES = 1_000_000;
// Limit for coordinates, sizes, and counts
const MAX_COORDINATE = 1_000_000;
const MAX_COUNT = 1_000;

export type LinkProblem = 'missing' | 'version' | 'too-large' | 'broken';

// Name of the canvas button that opens a JSON file
export const IMPORT_JSON = { en: 'Import JSON', ko: 'JSON 불러오기' };

export const LINK_PROBLEM: Record<LinkProblem, { title: Localized; next: Localized }> = {
  missing: {
    title: { en: 'This link has no diagram in it', ko: '링크에 그림이 없습니다' },
    next: {
      en: 'The part after # may have been lost when the link was copied. Ask for the full link again.',
      ko: '복사하면서 # 뒷부분이 빠졌을 수 있습니다. 전체 링크를 다시 받아 주세요.',
    },
  },
  version: {
    title: { en: 'This link uses a format we can’t read', ko: '읽을 수 없는 형식의 링크입니다' },
    next: {
      en: 'Refresh the page to get the latest version, then open the link again.',
      ko: '페이지를 새로고침해 최신 버전으로 바꾼 뒤 링크를 다시 열어 주세요.',
    },
  },
  'too-large': {
    title: { en: 'This diagram is too large for a link', ko: '링크로 열기에는 그림이 너무 큽니다' },
    next: {
      en: `Ask for the diagram as a JSON file, then open it in the playground with ${IMPORT_JSON.en}.`,
      ko: `그림을 JSON 파일로 받아 캔버스의 ${IMPORT_JSON.ko}로 열어 주세요.`,
    },
  },
  broken: {
    title: { en: 'This link is damaged', ko: '링크가 손상되었습니다' },
    next: {
      en: 'Chat apps sometimes cut long links. Ask for the full link, or for the diagram as a JSON file.',
      ko: '메신저에서 긴 링크가 잘리기도 합니다. 전체 링크나 JSON 파일로 다시 받아 주세요.',
    },
  },
};

export class ShareLinkError extends Error {
  constructor(readonly problem: LinkProblem) {
    super(`share link: ${problem}`);
    this.name = 'ShareLinkError';
  }
}

export interface Diagram {
  nodes: GraphNode[];
  edges: GraphEdge[];
  frames: FrameNode[];
}

// Leaves out State Schema and the tool list, which are not shown, and names that refer to them.
function compact({ nodes, edges, frames }: Diagram): PlaygroundSnapshot {
  const ids = new Map(nodes.map((n, i) => [n.id, `n${i}`]));
  const snapshot = {
    version: SNAPSHOT_VERSION,
    nodes: nodes.map((n) => ({
      ...n,
      id: ids.get(n.id),
      selected: undefined,
      data: n.data.llm ? { ...n.data, llm: { ...n.data.llm, boundTools: undefined } } : n.data,
    })),
    edges: edges.map((e, i) => ({
      ...e,
      id: `e${i}`,
      source: ids.get(e.source),
      target: ids.get(e.target),
      selected: undefined,
      type: undefined,
    })),
    frames: frames.map((f, i) => ({ ...f, id: `f${i}` })),
  };
  return JSON.parse(
    JSON.stringify(snapshot, (_, v) => (typeof v === 'number' ? Math.round(v * 10) / 10 : v))
  ) as PlaygroundSnapshot;
}

async function pump(
  bytes: Uint8Array<ArrayBuffer>,
  stream: CompressionStream | DecompressionStream,
  limit: number
): Promise<Uint8Array<ArrayBuffer>> {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      throw new ShareLinkError('too-large');
    }
    chunks.push(value);
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
}

/** Value to put after `#`. Throws too-large past the limit. */
export async function encodeDiagram(diagram: Diagram): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(compact(diagram)));
  if (json.length > MAX_JSON_BYTES) throw new ShareLinkError('too-large');
  const data = toBase64Url(await pump(json, new CompressionStream('deflate-raw'), MAX_JSON_BYTES));
  if (data.length > MAX_DATA_LENGTH) throw new ShareLinkError('too-large');
  return `v=${VERSION}&d=${data}`;
}

// Pages of archifit.io that saved files and links point to
export const OPEN_PATH = '/open';
export const CANVAS_PATH = '/playground';

// Where the link was clicked. canvas is a link copied from the canvas.
export type LinkSource = 'canvas' | 'html' | 'reply' | 'footer';

export async function shareUrl(
  diagram: Diagram,
  origin: string,
  locale: Locale,
  src: LinkSource = 'canvas'
): Promise<string> {
  return `${origin}${localePath(OPEN_PATH, locale)}?src=${src}#${await encodeDiagram(diagram)}`;
}

export function hasDiagram(hash: string): boolean {
  return new URLSearchParams(hash.replace(/^#/, '')).has('d');
}

// Filters values that could freeze the screen when drawn. Fields used as counts get lower limits.
function isDrawable(value: unknown, key = ''): boolean {
  if (typeof value === 'number') {
    const max = key === 'rows' || key === 'regions' || key === 'order' ? MAX_COUNT : MAX_COORDINATE;
    return Math.abs(value) <= max;
  }
  if (Array.isArray(value)) return value.every((v) => isDrawable(v));
  if (typeof value === 'object' && value !== null) {
    return Object.entries(value).every(([k, v]) => isDrawable(v, k));
  }
  return true;
}

export async function decodeDiagram(hash: string): Promise<Diagram> {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const data = params.get('d');
  if (!data) throw new ShareLinkError('missing');
  if (params.get('v') !== VERSION) throw new ShareLinkError('version');
  if (data.length > MAX_DATA_LENGTH) throw new ShareLinkError('too-large');
  try {
    const json = await pump(
      fromBase64Url(data),
      new DecompressionStream('deflate-raw'),
      MAX_JSON_BYTES
    );
    const { nodes, edges, frames = [] } = parseSnapshot(JSON.parse(new TextDecoder().decode(json)));
    if (nodes.length + frames.length === 0 || !isDrawable({ nodes, edges, frames })) {
      throw new ShareLinkError('broken');
    }
    // Already shared links may contain tool names.
    for (const n of nodes) delete n.data.llm?.boundTools;
    return { nodes, edges, frames };
  } catch (err) {
    throw err instanceof ShareLinkError ? err : new ShareLinkError('broken');
  }
}

// Room around an edge
const EDGE_ROOM = 16;

// Where SemanticEdge puts the label of a line with a route
function labelArea(route: RoutedPoints, text: string): Rect {
  const [first, last] = [route.points[0]!, route.points.at(-1)!];
  const { labelX, labelY, anchor } = edgePath({
    self: false,
    sourceX: first.x,
    sourceY: first.y,
    sourcePosition: Position.Right,
    targetX: last.x,
    targetY: last.y,
    targetPosition: Position.Left,
    route,
  });
  const { width, height } = edgeLabelSize(text);
  return { x: labelX - width * anchor.x, y: labelY - height * anchor.y, width, height };
}

// Bounds of the diagram, including reason text and, when given, edges that go around outside the
// nodes and their labels.
export function diagramBounds({
  nodes,
  frames,
  edges = [],
}: Pick<Diagram, 'nodes' | 'frames'> & Partial<Diagram>): Rect {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const drawn = edges.flatMap((edge): Rect[] => {
    const [source, target] = [byId.get(edge.source), byId.get(edge.target)];
    if (source && isSelfLoop(edge)) return [loopRect(edge, getNodeRect(source))];
    const route = routePoints(edge.data.route, source?.position, target?.position);
    if (!route) return [];
    const text = edgeLabelText(edge.data);
    return [
      ...route.points.map(({ x, y }) => inflate({ x, y, width: 0, height: 0 }, EDGE_ROOM)),
      ...(text ? [labelArea(route, text)] : []),
    ];
  });
  return boundsOf([
    ...nodes.flatMap((n) => [getNodeRect(n), reasonRect(n) ?? []].flat()),
    ...frames.map(getFrameRect),
    ...drawn,
  ]);
}
