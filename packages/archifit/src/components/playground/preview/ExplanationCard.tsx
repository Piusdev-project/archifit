'use client';

import { X } from 'lucide-react';

import { nameIn } from '@/i18n/localized';
import { useLocale, useT } from '@/i18n/useT';
import { cn } from '@/lib/utils';
import type { FrameColor, GraphEdge, GraphNode } from '@/types/playground';
import { getCatalogItem } from '@/utils/playground/catalog';
import { EDGE_META, edgeLabelText } from '@/utils/playground/edges';
import type { FrameTones } from '@/utils/playground/frameTones';
import type { HighlightTarget } from '@/utils/playground/highlight';

import { partIcon, partStyle } from '../nodes/partLook';

interface Props {
  target: HighlightTarget | null;
  nodes: ReadonlyArray<GraphNode>;
  edges: ReadonlyArray<GraphEdge>;
  // The colors the drawing uses, so the card matches it
  tones?: FrameTones;
  onPickNode: (id: string) => void;
  onClose: () => void;
}

const HEADING = 'mt-4 text-[13px] font-semibold text-muted-foreground';

// Shapes other than cards have a color on the canvas only when frameTones gives them one.
const styleOf = (node: GraphNode, tone: FrameColor | undefined) =>
  tone || (node.type ?? 'domain') === 'domain' ? partStyle(node.data.domain, tone) : undefined;

function NodeButton({
  node,
  tone,
  note,
  onPick,
}: {
  node: GraphNode | undefined;
  tone?: FrameColor;
  note?: string;
  onPick: (id: string) => void;
}) {
  if (!node) return null;
  const Icon = partIcon(node.data);
  return (
    <button
      type="button"
      data-pick-node={node.id}
      onClick={() => onPick(node.id)}
      className="flex w-full items-start gap-2 rounded-sm px-1.5 py-1 text-left text-sm hover:bg-muted"
    >
      <Icon
        size={16}
        aria-hidden
        className={cn('mt-0.5 shrink-0', styleOf(node, tone)?.icon ?? 'text-muted-foreground')}
      />
      <span>
        <span className="font-medium underline underline-offset-4">{node.data.label}</span>
        {note && <span className="ml-2 text-muted-foreground">{note}</span>}
      </span>
    </button>
  );
}

/** Explanation of the pinned node or edge. Not shown when a legend item is pinned. */
export function ExplanationCard({ target, nodes, edges, tones, onPickNode, onClose }: Props) {
  const t = useT();
  const locale = useLocale();
  const kindOf = (edge: GraphEdge) => nameIn(EDGE_META[edge.data.kind], locale);
  const describe = (edge: GraphEdge) => edgeLabelText(edge.data) || kindOf(edge);
  const nodeOf = (id: string) => nodes.find((n) => n.id === id);
  const node = target?.type === 'node' ? nodeOf(target.id) : undefined;
  const edge = target?.type === 'edge' ? edges.find((e) => e.id === target.id) : undefined;

  const band = node && styleOf(node, tones?.nodes.get(node.id))?.band;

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
            <h3 className={HEADING}>{nameIn(part, locale)}</h3>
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
                  <NodeButton
                    node={nodeOf(peer)}
                    tone={tones?.nodes.get(peer)}
                    note={describe(e)}
                    onPick={onPickNode}
                  />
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
        {title !== kindOf(edge) && <p className="mt-1.5 text-sm">{kindOf(edge)}</p>}
        <h3 className={HEADING}>{t({ en: 'From', ko: '출발' })}</h3>
        <div className="-mx-1.5 mt-1">
          <NodeButton
            node={nodeOf(edge.source)}
            tone={tones?.nodes.get(edge.source)}
            onPick={onPickNode}
          />
        </div>
        <h3 className={HEADING}>{t({ en: 'To', ko: '도착' })}</h3>
        <div className="-mx-1.5 mt-1">
          <NodeButton
            node={nodeOf(edge.target)}
            tone={tones?.nodes.get(edge.target)}
            onPick={onPickNode}
          />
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
          {band && <div aria-hidden className={cn('-mx-4 -mt-4 mb-3 h-1', band)} />}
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
