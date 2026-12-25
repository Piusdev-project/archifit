'use client';

import { X } from 'lucide-react';

import { useT } from '@/i18n/useT';
import type { GraphEdge, GraphNode } from '@/types/playground';
import { getCatalogItem } from '@/utils/playground/catalog';
import { EDGE_META, edgeLabelText } from '@/utils/playground/edges';
import type { HighlightTarget } from '@/utils/playground/highlight';

interface Props {
  target: HighlightTarget | null;
  nodes: ReadonlyArray<GraphNode>;
  edges: ReadonlyArray<GraphEdge>;
  onPickNode: (id: string) => void;
  onClose: () => void;
}

const HEADING = 'mt-4 text-[13px] font-semibold text-muted-foreground';

const describe = (edge: GraphEdge) => edgeLabelText(edge.data) || EDGE_META[edge.data.kind].label;

function NodeButton({
  node,
  note,
  onPick,
}: {
  node: GraphNode | undefined;
  note?: string;
  onPick: (id: string) => void;
}) {
  if (!node) return null;
  return (
    <button
      type="button"
      data-pick-node={node.id}
      onClick={() => onPick(node.id)}
      className="w-full rounded-sm px-1.5 py-1 text-left text-sm hover:bg-muted"
    >
      <span className="font-medium underline underline-offset-4">{node.data.label}</span>
      {note && <span className="ml-2 text-muted-foreground">{note}</span>}
    </button>
  );
}

/** Explanation of the pinned node or edge. Not shown when a legend item is pinned. */
export function ExplanationCard({ target, nodes, edges, onPickNode, onClose }: Props) {
  const t = useT();
  const nodeOf = (id: string) => nodes.find((n) => n.id === id);
  const node = target?.type === 'node' ? nodeOf(target.id) : undefined;
  const edge = target?.type === 'edge' ? edges.find((e) => e.id === target.id) : undefined;

  let title = '';
  let body = null;
  if (node) {
    const { label, description, reason, catalogId } = node.data;
    const part = getCatalogItem(catalogId);
    const [why, ...because] = reason?.split('\n') ?? [];
    const lists = [
      {
        title: t({ en: 'Incoming', ko: '들어오는 연결' }),
        links: edges.filter((e) => e.target === node.id).map((e) => ({ e, peer: e.source })),
      },
      {
        title: t({ en: 'Outgoing', ko: '나가는 연결' }),
        links: edges.filter((e) => e.source === node.id).map((e) => ({ e, peer: e.target })),
      },
    ].filter((l) => l.links.length > 0);
    title = label || part?.label || '';
    body = (
      <>
        {description && <p className="mt-1.5 text-sm leading-relaxed">{description}</p>}
        {why && (
          <>
            <h3 className={HEADING}>{t({ en: 'Why it is here', ko: '이 자리에 둔 이유' })}</h3>
            <p className="mt-1 text-sm leading-relaxed">
              <strong className="font-semibold">{why}</strong> {because.join(' ')}
            </p>
          </>
        )}
        {part && (
          <>
            <h3 className={HEADING}>{part.label}</h3>
            {part.description && (
              <p className="mt-1 text-sm leading-relaxed">{t(part.description)}</p>
            )}
          </>
        )}
        {lists.map((list) => (
          <div key={list.title}>
            <h3 className={HEADING}>{list.title}</h3>
            <ul className="-mx-1.5 mt-1">
              {list.links.map(({ e, peer }) => (
                <li key={e.id}>
                  <NodeButton node={nodeOf(peer)} note={describe(e)} onPick={onPickNode} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </>
    );
  } else if (edge) {
    title = describe(edge);
    body = (
      <>
        {title !== EDGE_META[edge.data.kind].label && (
          <p className="mt-1.5 text-sm">{EDGE_META[edge.data.kind].label}</p>
        )}
        <h3 className={HEADING}>{t({ en: 'From', ko: '출발' })}</h3>
        <div className="-mx-1.5 mt-1">
          <NodeButton node={nodeOf(edge.source)} onPick={onPickNode} />
        </div>
        <h3 className={HEADING}>{t({ en: 'To', ko: '도착' })}</h3>
        <div className="-mx-1.5 mt-1">
          <NodeButton node={nodeOf(edge.target)} onPick={onPickNode} />
        </div>
      </>
    );
  }

  return (
    <div
      aria-live="polite"
      className="pointer-events-none absolute inset-x-2 bottom-2 z-20 md:inset-x-auto md:top-4 md:right-4 md:bottom-auto md:w-80"
    >
      {body && (
        <section className="pointer-events-auto max-h-[45dvh] overflow-y-auto rounded-md border border-rule bg-card p-4 md:max-h-[70dvh]">
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-[17px] font-bold tracking-[-0.02em]">{title}</h2>
            <button
              type="button"
              data-close-card
              onClick={onClose}
              aria-label={t({ en: 'Close explanation', ko: '설명 닫기' })}
              className="-mt-1 -mr-1 inline-flex size-8 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:bg-muted"
            >
              <X size={16} />
            </button>
          </div>
          {body}
        </section>
      )}
    </div>
  );
}
