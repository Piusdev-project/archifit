// 그림을 담은 링크. `/open?src=<유입>#v=1&d=<그림>` 이고, 그림은 # 뒤에 있어 서버로 가지 않는다.
// 이미 퍼진 링크는 고칠 수 없다. v=1 을 읽는 코드는 형식이 바뀌어도 남겨 둔다.

import { localePath, type Locale, type Localized } from '@/i18n/localized';
import type { FrameNode, GraphEdge, GraphNode, PlaygroundSnapshot } from '@/types/playground';

import { boundsOf, getFrameRect, getNodeRect, type Rect } from './geometry';
import { reasonRect } from './layout';
import { parseSnapshot } from './persistence';

const VERSION = '1';

// 링크에서 d 값의 최대 글자 수
export const MAX_DATA_LENGTH = 16_000;
// 압축을 풀었을 때의 최대 크기. 작은 링크가 큰 데이터로 부푸는 것을 막는다.
const MAX_JSON_BYTES = 1_000_000;
// 좌표와 크기, 개수가 넘을 수 없는 값
const MAX_COORDINATE = 1_000_000;
const MAX_COUNT = 1_000;

export type LinkProblem = 'missing' | 'version' | 'too-large' | 'broken';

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
      en: 'Ask for the diagram as a JSON file, then open it in the playground with Import JSON.',
      ko: '그림을 JSON 파일로 받아 캔버스의 JSON 불러오기로 열어 주세요.',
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

// 화면에 보이지 않는 State Schema 와 도구 목록은 담지 않고, 그 도구를 가리키는 이름도 뺀다.
function compact({ nodes, edges, frames }: Diagram): PlaygroundSnapshot {
  const ids = new Map(nodes.map((n, i) => [n.id, `n${i}`]));
  const snapshot = {
    version: 2,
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

/** `#` 뒤에 붙일 값. 한도를 넘으면 too-large 로 던진다. */
export async function encodeDiagram(diagram: Diagram): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(compact(diagram)));
  if (json.length > MAX_JSON_BYTES) throw new ShareLinkError('too-large');
  const data = toBase64Url(await pump(json, new CompressionStream('deflate-raw'), MAX_JSON_BYTES));
  if (data.length > MAX_DATA_LENGTH) throw new ShareLinkError('too-large');
  return `v=${VERSION}&d=${data}`;
}

// 링크를 누른 자리. canvas 는 캔버스에서 복사한 링크다.
export type LinkSource = 'canvas' | 'html' | 'reply' | 'footer';

export async function shareUrl(
  diagram: Diagram,
  origin: string,
  locale: Locale,
  src: LinkSource = 'canvas'
): Promise<string> {
  return `${origin}${localePath('/open', locale)}?src=${src}#${await encodeDiagram(diagram)}`;
}

export function hasDiagram(hash: string): boolean {
  return new URLSearchParams(hash.replace(/^#/, '')).has('d');
}

// 그리다가 화면을 멈출 만한 값을 거른다. 개수로 쓰이는 칸은 더 작게 잡는다.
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
    // 이미 퍼진 링크에는 도구 이름이 들어 있을 수 있다.
    for (const n of nodes) delete n.data.llm?.boundTools;
    return { nodes, edges, frames };
  } catch (err) {
    throw err instanceof ShareLinkError ? err : new ShareLinkError('broken');
  }
}

// 이유 글까지 포함한 그림의 범위
export function diagramBounds({ nodes, frames }: Pick<Diagram, 'nodes' | 'frames'>): Rect {
  return boundsOf([
    ...nodes.flatMap((n) => [getNodeRect(n), reasonRect(n) ?? []].flat()),
    ...frames.map(getFrameRect),
  ]);
}
