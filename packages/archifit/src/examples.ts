// The support agent on the archifit.io plugin page and in the README. Every picture of it is drawn
// from this input, so none of them shows an older drawing.

import { localize, type Locale } from './i18n/localized';

const SUPPORT_AGENT = {
  title: { en: 'Support agent', ko: '고객 지원 에이전트' },
  direction: 'RIGHT',
  frames: [{ id: 'f0', label: { en: 'Support agent', ko: '고객 지원 에이전트' }, color: 'blue' }],
  nodes: [
    { id: 'n0', part: 'langgraph:start', label: { en: 'Question', ko: '질문' }, parent: 'f0' },
    {
      id: 'n1',
      part: 'langgraph:router',
      label: { en: 'Intent router', ko: '질문 분류' },
      description: { en: 'Docs, order, or refund', ko: '문서, 주문, 환불' },
      parent: 'f0',
      data: {
        reason: {
          en: 'Why route first\nOnly questions about docs pay for a search.',
          ko: '먼저 나누는 이유\n문서 질문일 때만 검색 비용이 듭니다.',
        },
        variant: 'intent-classify',
      },
    },
    {
      id: 'n2',
      part: 'langgraph:retrieve',
      label: { en: 'Search docs', ko: '문서 검색' },
      description: { en: 'Help center articles', ko: '도움말 문서' },
      parent: 'f0',
      data: { variant: 'hybrid' },
    },
    {
      id: 'n3',
      part: 'langgraph:tool-node',
      label: { en: 'Look up order', ko: '주문 조회' },
      description: { en: 'Orders API', ko: '주문 API' },
      parent: 'f0',
      data: { variant: 'local' },
    },
    {
      id: 'n4',
      part: 'langgraph:human-in-loop',
      label: { en: 'Approve refund', ko: '환불 승인' },
      description: { en: 'Support lead', ko: '상담 책임자' },
      parent: 'f0',
      data: { variant: 'approval' },
    },
    {
      id: 'n5',
      part: 'langgraph:llm-call',
      label: { en: 'Write answer', ko: '답변 작성' },
      description: { en: 'Cites its sources', ko: '출처를 함께 적음' },
      parent: 'f0',
      data: { variant: 'generate' },
    },
    {
      id: 'n6',
      part: 'langgraph:critic',
      label: { en: 'Check answer', ko: '답변 검사' },
      description: { en: 'Is it backed by a source?', ko: '출처가 있는지 확인' },
      parent: 'f0',
      data: { variant: 'quality' },
    },
    { id: 'n7', part: 'langgraph:end', label: { en: 'Reply', ko: '답변' }, parent: 'f0' },
  ],
  edges: [
    { from: 'n0', to: 'n1', kind: 'lg-data' },
    { from: 'n1', to: 'n2', kind: 'lg-conditional', label: { en: 'docs', ko: '문서' } },
    { from: 'n1', to: 'n3', kind: 'lg-conditional', label: { en: 'order', ko: '주문' } },
    { from: 'n1', to: 'n4', kind: 'lg-conditional', label: { en: 'refund', ko: '환불' } },
    { from: 'n2', to: 'n5', kind: 'lg-data' },
    { from: 'n3', to: 'n5', kind: 'lg-tool-result' },
    { from: 'n4', to: 'n5', kind: 'lg-data' },
    { from: 'n5', to: 'n6', kind: 'lg-data' },
    { from: 'n6', to: 'n2', kind: 'lg-cycle', label: { en: 'no source', ko: '출처 없음' } },
    { from: 'n6', to: 'n7', kind: 'lg-conditional', label: { en: 'ok', ko: '통과' } },
  ],
};

/** Input for `archifit draw` */
export const supportAgent = (locale: Locale) => localize(SUPPORT_AGENT, locale);
