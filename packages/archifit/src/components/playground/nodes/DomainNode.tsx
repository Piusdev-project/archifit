'use client';

// LangGraph · Backend · Infra(AWS/GCP/Azure) 공용 도메인 노드.
// catalogId 로 CatalogItem 을 조회해 아이콘과 라벨을 결정하고,
// 도메인 톤(primary/accent/creative/muted) 으로 테두리와 강조 색을 분기한다.

import { useMemo } from 'react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { AlertTriangle, Box, Radio, Sparkles } from 'lucide-react';

import { cn } from '@/lib/utils';
import { getCatalogItem } from '@/utils/playground/catalog';
import { capsuleSize } from '@/utils/playground/geometry';
import type { Domain, NodeData } from '@/types/playground';

import { CATALOG_ICONS } from './catalogIcons';
import { NodeReason } from './NodeReason';

// React Flow Node 타입 별칭 — 'domain' 타입의 노드는 NodeData 를 data 로 가진다.
type DomainNodeType = Node<NodeData, 'domain'>;

// 도메인 별 스타일 묶음. 판과 먹선은 공통이고 위쪽 띠와 아이콘이 분야를 말한다.
interface DomainStyleSpec {
  container: string;
  band: string;
  icon: string;
  // 판단이 일어나는 자리: 라이트는 먹, 다크는 분야 색으로 채운다.
  fill: string;
}

function getDomainStyle(domain: Domain): DomainStyleSpec {
  switch (domain) {
    case 'langgraph':
      return {
        container: 'border-rule dark:border-field-llm',
        band: 'bg-field-llm',
        icon: 'text-field-llm',
        fill: 'bg-foreground dark:bg-field-llm',
      };
    case 'backend':
      return {
        container: 'border-rule dark:border-field-service',
        band: 'bg-field-service',
        icon: 'text-field-service',
        fill: 'bg-foreground dark:bg-field-service',
      };
    case 'infra-aws':
    case 'infra-gcp':
    case 'infra-azure':
      return {
        container: 'border-rule dark:border-field-cloud',
        band: 'bg-field-cloud',
        icon: 'text-field-cloud',
        fill: 'bg-foreground dark:bg-field-cloud',
      };
    case 'uml':
    case 'design-pattern':
    default:
      return {
        container: 'border-rule dark:border-field-class',
        band: 'bg-field-class',
        icon: 'text-field-class',
        fill: 'bg-foreground dark:bg-field-class',
      };
  }
}

// 칩 공통 모양. 색은 띠가 맡으므로 칩은 중립으로 둔다.
const CHIP = 'rounded-sm border border-border px-1.5 text-xs leading-4 text-foreground';

export function DomainNode({ data, selected }: NodeProps<DomainNodeType>) {
  // 카탈로그 조회는 catalogId 가 바뀌지 않는 한 한 번만.
  const catalogItem = useMemo(() => getCatalogItem(data.catalogId), [data.catalogId]);

  // 도메인은 NodeData 에 명시되어 있어 카탈로그 누락 시에도 색 분기는 안전.
  const style = getDomainStyle(data.domain);

  // 아이콘은 카탈로그 메타에서 가져오고, 누락 시 경고 아이콘으로 fallback.
  const Icon = catalogItem ? (CATALOG_ICONS[catalogItem.icon] ?? Box) : AlertTriangle;

  // 카탈로그 누락 시 fallback 스타일(경고 톤).
  const isMissing = !catalogItem;
  const containerClass = isMissing ? 'border-destructive' : style.container;
  const filled = data.emphasis === true && !isMissing;
  const iconClass = isMissing ? 'text-destructive' : filled ? 'text-background' : style.icon;

  // 노드 표현 축: 구조(structural) 노드는 설명이 없을 때만 캡슐로, 그 외는 카드로 렌더.
  const capsule = capsuleSize(data.catalogId, data.description);

  // 컴파일된 서브그래프는 점선 테두리로 구분한다.
  const isSubgraph = catalogItem?.id === 'langgraph:subgraph';

  // 구조 노드는 캡슐 단일 행이므로 핸들만 공통으로 렌더하고 칩은 생략.
  if (capsule) {
    return (
      <div
        style={capsule}
        className={cn(
          'relative rounded-full border-[1.5px] px-4',
          filled ? style.fill : 'bg-card',
          'flex items-center gap-2',
          containerClass,
          isSubgraph && 'border-dashed',
          // Figma 스타일 — 점선 outline + offset 으로 선택 marquee 느낌.
          selected && 'outline outline-dashed outline-offset-4 outline-ring'
        )}
      >
        {/* 사방 4 핸들 — 캡슐 노드도 동일하게 4 면 연결을 허용. */}
        <Handle id="top" type="source" position={Position.Top} />
        <Handle id="right" type="source" position={Position.Right} />
        <Handle id="bottom" type="source" position={Position.Bottom} />
        <Handle id="left" type="source" position={Position.Left} />

        <Icon size={16} className={cn('shrink-0', iconClass)} />
        <span
          className={cn(
            'text-sm font-semibold line-clamp-1 flex-1',
            filled ? 'text-background' : 'text-foreground'
          )}
        >
          {data.label}
        </span>

        {data.reason && (
          <NodeReason text={data.reason} drop={data.reasonDrop} side={data.reasonSide} />
        )}
      </div>
    );
  }

  // Backend 도메인의 framework 칩 (generic 은 표시하지 않음).
  const showFrameworkChip =
    data.domain === 'backend' && data.framework && data.framework !== 'generic';

  // Infra 도메인의 provider 칩 (generic 은 표시하지 않음).
  const isInfra =
    data.domain === 'infra-aws' || data.domain === 'infra-gcp' || data.domain === 'infra-azure';
  const showProviderChip = isInfra && data.provider && data.provider !== 'generic';

  // variant 칩 — 카탈로그에 variants 가 정의되어 있고 노드가 특정 variant 를 가지고 있을 때만 노출.
  const showVariantChip = Boolean(
    data.variant && catalogItem?.variants && catalogItem.variants.length > 0
  );
  // variant value → label 매핑 (없으면 value 그대로 노출).
  const variantLabel =
    catalogItem?.variants?.find((v) => v.value === data.variant)?.label ?? data.variant;

  // LLM 모델 티어 칩 — small/medium/large → S/M/L 한 글자 칩.
  const modelTier = data.llm?.modelTier;
  const tierLetter =
    modelTier === 'small' ? 'S' : modelTier === 'medium' ? 'M' : modelTier === 'large' ? 'L' : null;

  // 실제 LLM 사용 여부 — 노드의 명시값이 우선, 없으면 카탈로그 기본값으로 폴백.
  const effectiveUsesLLM = data.usesLLM ?? catalogItem?.usesLLMByDefault ?? false;

  return (
    <div
      className={cn(
        'relative w-[200px] min-h-[80px] rounded-[3px] border px-3 pt-2.5 pb-1.5',
        'flex flex-col justify-center gap-1',
        filled ? style.fill : 'bg-card',
        containerClass,
        isSubgraph && 'border-dashed',
        // Figma 스타일 — 점선 outline + offset 으로 선택 marquee 느낌. ring 보다
        // 노드 본체와 분리되어 "지금 이걸 선택했다" 가 한눈에 보인다.
        selected && 'outline outline-dashed outline-offset-4 outline-ring'
      )}
    >
      {/* 사방 4 핸들 — 모두 type='source'. connectionMode='loose' 가 type 제약을 무시하므로
          어디서든 드래그를 시작할 수 있고, 어느 핸들에든 드롭할 수 있다.
          핸들이 위치별로 1 개씩이라 closest-handle 알고리즘이 항상 정확한 위치를 선택한다. */}
      <Handle id="top" type="source" position={Position.Top} />
      <Handle id="right" type="source" position={Position.Right} />
      <Handle id="bottom" type="source" position={Position.Bottom} />
      <Handle id="left" type="source" position={Position.Left} />

      {/* LLM 사용 표식 — 우상단 sparkle 마커로 "이 노드는 LLM 을 호출한다" 를 한눈에 표시.
          streamable 인 경우 sparkle 옆에 작은 Radio 아이콘을 덧붙여 "스트리밍 응답을 낸다" 를 표시. */}
      {effectiveUsesLLM && (
        <div className="absolute top-2 right-1.5 flex items-center gap-0.5">
          <Sparkles size={12} className={iconClass} />
          {data.llm?.streamable === true && <Radio size={10} className={iconClass} />}
        </div>
      )}

      <span
        aria-hidden
        className={cn('absolute inset-x-0 top-0 h-1', isMissing ? 'bg-destructive' : style.band)}
      />

      {/* 아이콘 + 라벨 한 줄. */}
      <div className="flex items-center gap-2">
        <Icon size={16} className={cn('shrink-0', iconClass)} />
        <span
          className={cn(
            'text-sm font-semibold line-clamp-1 flex-1',
            filled ? 'text-background' : 'text-foreground'
          )}
        >
          {data.label}
        </span>
      </div>

      {/* 설명이 있으면 둘째 줄은 설명 하나로 끝낸다. 칩의 값은 속성 패널에서 본다. */}
      {data.description && (
        <span
          className={cn(
            'pl-6 text-[13px] line-clamp-1',
            filled ? 'text-background/85' : 'text-muted-foreground'
          )}
        >
          {data.description}
        </span>
      )}

      {/* framework / provider / variant / tier 칩 묶음: 도메인별로 조건부 노출. */}
      {!data.description &&
        (showFrameworkChip || showProviderChip || showVariantChip || tierLetter) && (
          <div className="flex items-center gap-1 flex-wrap">
            {showFrameworkChip && <span className={CHIP}>{data.framework}</span>}
            {showProviderChip && <span className={cn(CHIP, 'uppercase')}>{data.provider}</span>}
            {showVariantChip && <span className={CHIP}>{variantLabel}</span>}
            {tierLetter && <span className={cn(CHIP, 'font-mono')}>{tierLetter}</span>}
          </div>
        )}

      {data.reason && (
        <NodeReason text={data.reason} drop={data.reasonDrop} side={data.reasonSide} />
      )}
    </div>
  );
}
