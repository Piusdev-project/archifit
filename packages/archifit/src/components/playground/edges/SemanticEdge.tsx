'use client';

// 단일 컴포넌트가 15 종 EdgeKind 를 모두 시각 분기.
// stroke / dash / marker 는 EDGE_META 에서 직접 가져오고, 라벨은 EdgeLabelRenderer 로
// mid-point 에 카드 형태로 표시(편집은 PropertyPanel 담당).
//
// 마커 색이 globals.css 의 CSS 변수(--xyflow-primary 등)를 정확히 따라가도록 모든 마커는
// 컴포넌트 내부에 <defs><marker/></defs> 로 inline 정의한다 (React Flow 빌트인 MarkerType
// 도 ArrowClosed 인 경우에는 stroke 와 색이 자동으로 맞춰지긴 하지만, fill 까지 CSS 변수로
// 강제하기 위해 자체 마커로 통일).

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
import { ACTIVATION_WIDTH, LIFELINE_WIDTH, rowOffset } from '@/utils/playground/sequence';
import type {
  AssociationEnd,
  Cardinality,
  EdgeData,
  EdgeKind,
  Navigability,
} from '@/types/playground';

import { CardinalityGlyph } from './CardinalityGlyph';

// React Flow Edge 타입 별칭 — 'semantic' 타입의 엣지는 EdgeData 를 data 로 가진다.
type SemanticEdgeType = Edge<EdgeData, 'semantic'>;

// 기본 fallback — data.kind 가 비어 있을 때 안전망.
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
      style={{ transform: `translate(${x + p.dx}px, ${y + p.dy}px) ${p.align}` }}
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

// 마커 정의: 종류마다 inline 으로 그려 색을 CSS 변수에 맞춤.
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
          // 닫힌 화살촉: 채움.
          <path d="M 0 0 L 20 10 L 0 20 z" style={{ fill: meta.stroke, stroke: meta.stroke }} />
        )}
        {meta.marker === 'triangle' && (
          // 속이 빈 삼각형: UML inheritance / Backend implements.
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
          // 채운 다이아몬드: UML composition.
          <path
            d="M 0 10 L 10 0 L 20 10 L 10 20 z"
            style={{ fill: meta.stroke, stroke: meta.stroke }}
          />
        )}
        {meta.marker === 'diamond-open' && (
          // 속이 빈 다이아몬드: UML aggregation.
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
          // 제공 쪽 공을 요구 쪽 socket 이 감싼다. 그 사이로 지나는 선은 배경색으로 가린다.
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
          // 열린 화살촉: 두 선만.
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

// Crow's foot 한쪽 끝. markerStart 에서는 auto-start-reverse 가 뒤집는다.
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

// association 한쪽 끝. UML 2.5 는 찾아갈 수 있는 끝에 열린 화살촉, 없는 끝에 x 를 그린다.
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

// 시퀀스 메시지. 끝점은 핸들이 아니라 두 Lifeline 의 중심선이고, 높이는 data.order 행에서 나온다.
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
  // create message 는 새 Lifeline 의 중심선이 아니라 머리 상자 옆면에 닿는다.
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
  // kind 누락 시 fallback (런타임 안전망).
  const kind: EdgeKind = data?.kind ?? DEFAULT_KIND;
  // 자동 정렬 경로는 그때 자리에서 양 끝 노드가 같이 움직였는지 보고 쓴다.
  const route = data?.route;
  const sourceAt = useStore((s) => (route ? positionOf(s, source) : undefined));
  const targetAt = useStore((s) => (route ? positionOf(s, target) : undefined));
  const meta = EDGE_META[kind];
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

  // 직각으로 꺾어 그린다. 같은 면을 공유하는 cycle/back-edge 만 바깥으로 돌린다.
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

  // lg-stream 은 보조적 흐름(토큰/이벤트) 이라 본체 자체를 희미하게 깔아둔다.
  const isStream = kind === 'lg-stream';

  // 선택 시 strokeWidth +1.
  const baseStrokeWidth = selected ? 3 : 2;

  // 마커는 unique id 로 (kind, selected) 별 색상 분리 보장.
  const markerId = `semantic-edge-${kind}-${selected ? 'sel' : 'idle'}-${id}`;

  const edgeStyle: CSSProperties = {
    stroke: meta.stroke,
    strokeWidth: baseStrokeWidth,
    ...(meta.dash ? { strokeDasharray: meta.dash } : {}),
    ...(isStream ? { opacity: 0.6 } : {}),
    fill: 'none',
  };

  // 선택 marquee — 본체 path 뒤에 굵은 ring 색 path 를 깔아 halo 처럼 보이게 한다.
  // pointer-events 는 none 으로 두어 클릭은 본체 path 와 interaction path 가 받는다.
  // lg-stream 은 보조 흐름이라 halo 를 미묘하게 줄여 시각 노이즈를 막는다.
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

      {/* 선택 시 halo — 본체보다 먼저 그려져 뒤로 깔린다 (SVG paint order). */}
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

      {/* 인라인 라벨 — 편집은 PropertyPanel 에서 처리하고, 여기는 표시만. */}
      {labelText && (
        <EdgeLabelRenderer>
          <div
            data-edge-id={id}
            className={cn(
              'absolute pointer-events-auto bg-card text-foreground text-xs font-semibold border border-border rounded-sm px-1.5 py-0.5',
              meta.labelFields && 'whitespace-nowrap'
            )}
            style={{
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
