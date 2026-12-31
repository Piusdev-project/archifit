// Every part shows the same outline when selected, and nothing else changes.

import { ReactFlow } from '@xyflow/react';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { SELECTED_RING } from '@/components/playground/nodes/partLook';
import { STATIC_NODE_TYPES } from '@/components/playground/staticFlowTypes';
import { cn } from '@/lib/utils';
import type { GraphNode } from '@/types/playground';
import { buildNode } from '@/utils/playground/buildNode';
import { CATALOG } from '@/utils/playground/catalog';

const parts = CATALOG.map((item) =>
  buildNode(
    item,
    item.id,
    { x: 0, y: 0 },
    { catalogId: item.id, domain: item.domain, label: item.id, tags: [] },
    [],
    []
  )
);

// The markup of one part, without the wrapper that React Flow adds around it.
function draw(node: GraphNode, selected: boolean) {
  const html = renderToStaticMarkup(
    createElement(ReactFlow, {
      nodes: [{ ...node, selected, width: 200, height: 100 }],
      nodeTypes: STATIC_NODE_TYPES,
      width: 800,
      height: 600,
    })
  );
  const inner = html
    .slice(html.indexOf('class="react-flow__nodes"'))
    .replace(/^.*?<div class="react-flow__node [^>]*>/, '');
  return {
    rest: inner.replace(/ class="[^"]*"/g, ''),
    classes: [...inner.matchAll(/ class="([^"]*)"/g)].map((m) => m[1].split(' ')),
  };
}

const isOffset = (name: string) => name.startsWith('outline-offset-');
// As the parts render it, after tailwind-merge.
const ring = cn(SELECTED_RING).split(' ');

describe('selected look', () => {
  it('draws every node type of the diagram', () => {
    const drawn = new Set<string>(parts.map((n) => n.type!));
    // A frame has no catalog part and no selected state.
    expect(drawn.add('frame')).toEqual(new Set(Object.keys(STATIC_NODE_TYPES)));
  });

  it.each(parts.map((node) => [node.id, node] as const))(
    '%s adds only the shared outline when selected',
    (_, node) => {
      const off = draw(node, false);
      const on = draw(node, true);
      expect(on.rest).toBe(off.rest);
      const changed = on.classes.flatMap((names, i) => {
        const before = off.classes[i];
        const added = names.filter((n) => !before.includes(n));
        const removed = before.filter((n) => !names.includes(n));
        return added.length + removed.length > 0 ? [{ added, removed }] : [];
      });
      expect(changed).toHaveLength(1);
      const [{ added, removed }] = changed;
      expect(removed).toEqual([]);
      // A shape that reaches past its box may set a wider offset.
      expect(added.filter((n) => !isOffset(n)).sort()).toEqual(
        ring.filter((n) => !isOffset(n)).sort()
      );
      expect(added.filter(isOffset)).toHaveLength(1);
    }
  );

  it('is not copied into another file', () => {
    const nodes = resolve(import.meta.dirname, '../components/playground/nodes');
    const copies = readdirSync(nodes).filter((name) =>
      readFileSync(join(nodes, name), 'utf8').includes(SELECTED_RING)
    );
    expect(copies).toEqual(['partLook.ts']);
  });
});
