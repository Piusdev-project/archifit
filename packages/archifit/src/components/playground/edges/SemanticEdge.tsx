'use client';

// One component renders all 15 EdgeKinds distinctly.
// stroke / dash / marker come straight from EDGE_META, and EdgeLabelRenderer shows the label
// as a card at the mid-point (PropertyPanel handles editing).
//
// So marker colors follow the CSS variables in globals.css (--xyflow-primary etc.) exactly, every
// marker is defined inline as <defs><marker/></defs> in the component (the React Flow built-in
// MarkerType does match ArrowClosed color to the stroke, but custom markers are used throughout
// to force the fill through CSS variables too).

import {
  BaseEdge,
  EdgeLabelRenderer,
  Position,
  useStore,
  type Edge,
  type EdgeProps,
  type ReactFlowState,
} from '@xyflow/react';
import type { CSSProperties } from 'react';

import { cn } from '@/lib/utils';
import {
  EDGE_META,
  edgeLabelText,
  navigabilityEnds,
  type EdgeMeta,
} from '@/utils/playground/edges';
import { edgePath, routePoints, SELF_LOOP, toBorder } from '@/utils/playground/edgePath';
import { EDGE_LABEL_Z, type Toned } from '@/utils/playground/flow';
import { toneStroke } from '@/utils/playground/frameTones';
import { ACTIVATION_WIDTH, LIFELINE_WIDTH, rowOffset } from '@/utils/playground/sequence';
import type {
  AssociationEnd,
  Cardinality,
  EdgeData,
  EdgeKind,
  Navigability,
} from '@/types/playground';

import { CardinalityGlyph } from './CardinalityGlyph';

// React Flow Edge type alias: a 'semantic' edge carries EdgeData as data.
type SemanticEdgeType = Edge<EdgeData & Toned, 'semantic'>;

// Default fallback, a safety net when data.kind is empty.
const DEFAULT_KIND: EdgeKind = 'lg-data';

const SELF_DROP = 16;

const positionOf = (s: ReactFlowState, id: string) =>
  s.nodeLookup.get(id)?.internals.userNode.position;

const HALO_STYLE: CSSProperties = {
  stroke: 'var(--ring)',
  strokeWidth: 7,
  strokeOpacity: 0.35,
  strokeLinecap: 'round',
  fill: 'none',
  pointerEvents: 'none',
};

const END_OUT = 20;
const END_SIDE = 4;

type Placement = { dx: number; dy: number; align: string };
const END_PLACEMENT: Record<Position, { multiplicity: Placement; role: Placement }> = {
  [Position.Right]: {
    multiplicity: { dx: END_OUT, dy: -END_SIDE, align: 'translate(0, -100%)' },
    role: { dx: END_OUT, dy: END_SIDE, align: 'translate(0, 0)' },
  },
  [Position.Left]: {
    multiplicity: { dx: -END_OUT, dy: -END_SIDE, align: 'translate(-100%, -100%)' },
    role: { dx: -END_OUT, dy: END_SIDE, align: 'translate(-100%, 0)' },
  },
  [Position.Bottom]: {
    multiplicity: { dx: END_SIDE + 2, dy: END_OUT, align: 'translate(0, -50%)' },
    role: { dx: -END_SIDE - 2, dy: END_OUT, align: 'translate(-100%, -50%)' },
  },
  [Position.Top]: {
    multiplicity: { dx: END_SIDE + 2, dy: -END_OUT, align: 'translate(0, -50%)' },
    role: { dx: -END_SIDE - 2, dy: -END_OUT, align: 'translate(-100%, -50%)' },
  },
};

function EndLabels({
  edgeId,
  end,
  x,
  y,
  side,
}: {
  edgeId: string;
  end: AssociationEnd | undefined;
  x: number;
  y: number;
  side: Position;
}) {
  if (!end) return null;
  const place = END_PLACEMENT[side];
  const label = (text: string, p: Placement, className: string) => (
    <div
      data-edge-id={edgeId}
      className={`absolute pointer-events-none whitespace-nowrap text-xs leading-none text-foreground ${className}`}
      style={{
        zIndex: EDGE_LABEL_Z,
        transform: `translate(${x + p.dx}px, ${y + p.dy}px) ${p.align}`,
      }}
    >
      {text}
    </div>
  );
  return (
    <>
      {end.multiplicity && label(end.multiplicity, place.multiplicity, 'font-mono font-semibold')}
      {end.role && label(end.role, place.role, '')}
    </>
  );
}

// Marker definitions: drawn inline per type so colors follow CSS variables.
function EdgeMarker({ id: markerId, meta }: { id: string; meta: EdgeMeta }) {
  const assembly = meta.marker === 'ball-socket';
  return (
    <defs>
      <marker
        id={markerId}
        viewBox="0 0 20 20"
        refX={assembly ? 20 : 18}
        refY="10"
        markerWidth={assembly ? 30 : 14}
        markerHeight={assembly ? 30 : 14}
        orient="auto-start-reverse"
        markerUnits="userSpaceOnUse"
      >
        {meta.marker === 'arrow' && (
          // Closed arrowhead: filled.
          <path d="M 0 0 L 20 10 L 0 20 z" style={{ fill: meta.stroke, stroke: meta.stroke }} />
        )}
        {meta.marker === 'triangle' && (
          // Hollow triangle: UML inheritance / Backend implements.
          <path
            d="M 0 0 L 20 10 L 0 20 z"
            style={{
              fill: 'var(--xyflow-bg)',
              stroke: meta.stroke,
              strokeWidth: 1.5,
            }}
          />
        )}
        {meta.marker === 'diamond' && (
          // Filled diamond: UML composition.
          <path
            d="M 0 10 L 10 0 L 20 10 L 10 20 z"
            style={{ fill: meta.stroke, stroke: meta.stroke }}
          />
        )}
        {meta.marker === 'diamond-open' && (
          // Hollow diamond: UML aggregation.
          <path
            d="M 0 10 L 10 0 L 20 10 L 10 20 z"
            style={{
              fill: 'var(--xyflow-bg)',
              stroke: meta.stroke,
              strokeWidth: 1.5,
            }}
          />
        )}
        {meta.marker === 'fork' && (
          <path
            d="M 0 3 L 9 10 L 0 17 z M 9 1 L 20 10 L 9 19 z"
            style={{ fill: meta.stroke, stroke: 'none' }}
          />
        )}
        {meta.marker === 'join' && (
          <path
            d="M 0 2 L 14 10 L 0 18 z M 15.5 0 H 19 V 20 H 15.5 z"
            style={{ fill: meta.stroke, stroke: 'none' }}
          />
        )}
        {assembly && (
          // The required socket wraps the provided ball. Background color hides the line between.
          <>
            <rect x={1.6} y={8.5} width={2.6} height={3} style={{ fill: 'var(--xyflow-bg)' }} />
            <path
              d="M 9 3 A 7 7 0 0 0 9 17"
              style={{ fill: 'none', stroke: meta.stroke, strokeWidth: 1.4 }}
            />
            <circle
              cx={9}
              cy={10}
              r={4}
              style={{ fill: 'var(--xyflow-bg)', stroke: meta.stroke, strokeWidth: 1.4 }}
            />
          </>
        )}
        {meta.marker === 'open' && (
          // Open arrowhead: two lines only.
          <path
            d="M 2 2 L 18 10 L 2 18"
            style={{
              fill: 'none',
              stroke: meta.stroke,
              strokeWidth: 1.5,
            }}
          />
        )}
      </marker>
    </defs>
  );
}

// One Crow's foot end. On markerStart, auto-start-reverse flips it.
function CardinalityMarker({
  id: markerId,
  cardinality,
  stroke,
}: {
  id: string;
  cardinality: Cardinality;
  stroke: string;
}) {
  return (
    <defs>
      <marker
        id={markerId}
        viewBox="0 0 26 20"
        refX={26}
        refY={10}
        markerWidth={26}
        markerHeight={20}
        orient="auto-start-reverse"
        markerUnits="userSpaceOnUse"
      >
        <CardinalityGlyph cardinality={cardinality} stroke={stroke} />
      </marker>
    </defs>
  );
}

// One association end. UML 2.5 draws an open arrowhead on a navigable end, x on a non-navigable.
function NavigabilityMarker({
  id: markerId,
  navigability,
  stroke,
}: {
  id: string;
  navigability: Navigability;
  stroke: string;
}) {
  if (navigability === 'unspecified') return null;
  return (
    <defs>
      <marker
        id={markerId}
        viewBox="0 0 20 20"
        refX={18}
        refY={10}
        markerWidth={14}
        markerHeight={14}
        orient="auto-start-reverse"
        markerUnits="userSpaceOnUse"
      >
        <path
          d={navigability === 'navigable' ? 'M 2 2 L 18 10 L 2 18' : 'M 3 3 L 13 17 M 3 17 L 13 3'}
          style={{ fill: 'none', stroke, strokeWidth: 1.5 }}
        />
      </marker>
    </defs>
  );
}

// Sequence message. Ends sit on the Lifeline center lines, not handles; height is data.order's row.
function SequenceMessage({
  id,
  source,
  target,
  data,
  selected,
  meta,
}: {
  id: string;
  source: string;
  target: string;
  data: EdgeData;
  selected: boolean;
  meta: EdgeMeta;
}) {
  const from = useStore((s) => positionOf(s, source));
  const to = useStore((s) => positionOf(s, target));
  if (!from || !to) return null;

  const y = from.y + rowOffset(data.order ?? 0);
  const x1 = from.x + LIFELINE_WIDTH / 2;
  const x2 = to.x + LIFELINE_WIDTH / 2;
  const half = ACTIVATION_WIDTH / 2;
  const isSelf = source === target;
  const dir = x2 >= x1 ? 1 : -1;
  // A create message meets the side of the new Lifeline's head box, not its center line.
  const reach = meta.kind === 'seq-create' ? LIFELINE_WIDTH / 2 : half;
  const path = isSelf
    ? `M${x1 + half},${y} H${x1 + half + SELF_LOOP} V${y + SELF_DROP} H${x1 + half}`
    : `M${x1 + dir * half},${y} H${x2 - dir * reach}`;
  const labelX = isSelf ? x1 + half + SELF_LOOP + 6 : (x1 + x2) / 2;
  const markerId = `semantic-edge-${meta.kind}-${selected ? 'sel' : 'idle'}-${id}`;

  return (
    <>
      <EdgeMarker id={markerId} meta={meta} />
      {selected && <path d={path} style={HALO_STYLE} />}
      <BaseEdge
        path={path}
        style={{
          stroke: meta.stroke,
          strokeWidth: selected ? 3 : 2,
          ...(meta.dash ? { strokeDasharray: meta.dash } : {}),
          fill: 'none',
        }}
        markerEnd={`url(#${markerId})`}
        interactionWidth={24}
      />
      {data.label && (
        <EdgeLabelRenderer>
          <div
            data-edge-id={id}
            className="absolute pointer-events-auto whitespace-nowrap bg-card/90 px-1 text-xs font-semibold text-foreground"
            style={{
              zIndex: EDGE_LABEL_Z,
              transform: isSelf
                ? `translate(0, -50%) translate(${labelX}px, ${y + SELF_DROP / 2}px)`
                : `translate(-50%, -100%) translate(${labelX}px, ${y - 3}px)`,
            }}
          >
            {data.label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

export function SemanticEdge({
  id,
  source,
  target,
  sourceX: rawSourceX,
  sourceY: rawSourceY,
  targetX: rawTargetX,
  targetY: rawTargetY,
  sourcePosition,
  targetPosition,
  data,
  selected,
}: EdgeProps<SemanticEdgeType>) {
  // Fallback when kind is missing (runtime safety net).
  const kind: EdgeKind = data?.kind ?? DEFAULT_KIND;
  // The auto layout route is used only after checking both end nodes moved together since then.
  const route = data?.route;
  const sourceAt = useStore((s) => (route ? positionOf(s, source) : undefined));
  const targetAt = useStore((s) => (route ? positionOf(s, target) : undefined));
  const meta = data?.tone ? { ...EDGE_META[kind], stroke: toneStroke(data.tone) } : EDGE_META[kind];
  if (meta.sequence && data) {
    return (
      <SequenceMessage
        id={id}
        source={source}
        target={target}
        data={data}
        selected={selected ?? false}
        meta={meta}
      />
    );
  }

  const [sourceX, sourceY] = toBorder(rawSourceX, rawSourceY, sourcePosition);
  const [targetX, targetY] = toBorder(rawTargetX, rawTargetY, targetPosition);

  // Drawn with right angles. Only a cycle/back-edge sharing the same side goes around outside.
  const isSelf = source === target;
  const shape = edgePath({
    self: isSelf,
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    route: routePoints(route, sourceAt, targetAt),
  });

  const labelText = data ? edgeLabelText(data) : undefined;

  // lg-stream is a secondary flow (tokens/events), so the line itself is drawn faint.
  const isStream = kind === 'lg-stream';

  // strokeWidth +1 when selected.
  const baseStrokeWidth = selected ? 3 : 2;

  // Unique marker ids keep colors separate per (kind, selected).
  const markerId = `semantic-edge-${kind}-${selected ? 'sel' : 'idle'}-${id}`;

  const edgeStyle: CSSProperties = {
    stroke: meta.stroke,
    strokeWidth: baseStrokeWidth,
    ...(meta.dash ? { strokeDasharray: meta.dash } : {}),
    ...(isStream ? { opacity: 0.6 } : {}),
    fill: 'none',
  };

  // Selection marquee: a thick ring-colored path under the main path looks like a halo.
  // pointer-events is none, so the main path and the interaction path receive clicks.
  // lg-stream is a secondary flow, so its halo is slightly smaller to avoid visual noise.
  const haloStyle: CSSProperties = {
    stroke: 'var(--ring)',
    strokeWidth: isStream ? 5 : 7,
    strokeOpacity: isStream ? 0.15 : 0.35,
    strokeLinecap: 'round',
    fill: 'none',
    pointerEvents: 'none',
  };

  const sourceCardinality = meta.cardinalityEnds ? data?.sourceCardinality : undefined;
  const targetCardinality = meta.cardinalityEnds ? data?.targetCardinality : undefined;
  const [sourceNavigability, targetNavigability]: [Navigability, Navigability] =
    meta.navigabilityEnds ? navigabilityEnds(data) : ['unspecified', 'unspecified'];
  const markerStart =
    sourceCardinality || sourceNavigability !== 'unspecified'
      ? `url(#${markerId}-source)`
      : undefined;
  const markerEnd =
    targetCardinality || targetNavigability !== 'unspecified'
      ? `url(#${markerId}-target)`
      : meta.marker === 'none' || meta.navigabilityEnds
        ? undefined
        : `url(#${markerId})`;

  return (
    <>
      <EdgeMarker id={markerId} meta={meta} />
      {sourceCardinality && (
        <CardinalityMarker
          id={`${markerId}-source`}
          cardinality={sourceCardinality}
          stroke={meta.stroke}
        />
      )}
      {targetCardinality && (
        <CardinalityMarker
          id={`${markerId}-target`}
          cardinality={targetCardinality}
          stroke={meta.stroke}
        />
      )}
      <NavigabilityMarker
        id={`${markerId}-source`}
        navigability={sourceNavigability}
        stroke={meta.stroke}
      />
      <NavigabilityMarker
        id={`${markerId}-target`}
        navigability={targetNavigability}
        stroke={meta.stroke}
      />

      {/* Halo when selected: drawn before the main path so it sits behind (SVG paint order). */}
      {selected && <path d={shape.path} style={haloStyle} />}

      <BaseEdge
        path={shape.path}
        style={edgeStyle}
        markerStart={markerStart}
        markerEnd={markerEnd}
        interactionWidth={24}
      />

      {meta.associationEnds && (data?.sourceEnd || data?.targetEnd) && (
        <EdgeLabelRenderer>
          <EndLabels edgeId={id} end={data.sourceEnd} {...shape.source} side={sourcePosition} />
          <EndLabels edgeId={id} end={data.targetEnd} {...shape.target} side={targetPosition} />
        </EdgeLabelRenderer>
      )}

      {/* Inline label: display only. PropertyPanel handles editing. */}
      {labelText && (
        <EdgeLabelRenderer>
          <div
            data-edge-id={id}
            className={cn(
              'absolute pointer-events-auto bg-card text-foreground text-xs font-semibold border border-border rounded-sm px-1.5 py-0.5',
              meta.labelFields && 'whitespace-nowrap'
            )}
            style={{
              zIndex: EDGE_LABEL_Z,
              transform: `translate(${-shape.anchor.x * 100}%, ${-shape.anchor.y * 100}%) translate(${shape.labelX}px, ${shape.labelY}px)`,
            }}
          >
            {labelText}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}
