import { edgeLabelText } from '../../edges';
import { boundsOf, rectsIntersect } from '../../geometry';
import { reasonRect } from '../../layout';
import { buildDrawing, editDiagram, listParts } from '../diagram';

describe('buildDrawing', () => {
  it('places a Fragment the same with row and span on the node or in data', async () => {
    const place = { row: 2, span: 3 };
    const draw = async (spec: object) => {
      const { snapshot } = await buildDrawing(
        {
          nodes: [
            ...['a', 'b', 'c'].map((id) => ({ id, part: 'sequence:lifeline' })),
            { id: 'alt', part: 'sequence:fragment', parent: 'a', ...spec },
          ],
          edges: ['b', 'c', 'b'].map((to) => ({ from: 'a', to })),
        },
        'RIGHT'
      );
      const { position, data } = snapshot.nodes.find((n) => n.type === 'seq-fragment')!;
      return { position, data };
    };
    const top = await draw({ row: 0, span: 1 });
    const direct = await draw(place);
    expect(direct.position.y).toBeGreaterThan(top.position.y);
    expect(direct.data.width).toBeGreaterThan(top.data.width!);
    expect(await draw({ data: place })).toEqual(direct);
  });

  describe('a backward edge', () => {
    const draw = async (direction: 'DOWN' | 'RIGHT', reason?: string) => {
      const { snapshot } = await buildDrawing(
        {
          nodes: ['a', 'b', 'c', 'd'].map((id) => ({
            id,
            part: 'langgraph:llm-call',
            label: id,
            description: 'Step',
            data: { reason },
          })),
          edges: [
            { from: 'a', to: 'b' },
            { from: 'b', to: 'c' },
            { from: 'c', to: 'd' },
            { from: 'd', to: 'b', kind: 'lg-cycle', label: 'retry' },
          ],
        },
        direction
      );
      const loop = snapshot.edges.find((e) => e.data.kind === 'lg-cycle')!;
      return { nodes: snapshot.nodes, loop };
    };

    it.each([
      ['RIGHT', ['top', 'bottom']],
      ['DOWN', ['left', 'right']],
    ] as const)('draws an arc beside the flow in %s', async (direction, sides) => {
      const { loop } = await draw(direction);
      expect(sides).toContain(loop.sourceHandle);
      expect(loop.targetHandle).toBe(loop.sourceHandle);
      expect(loop.data.route!.points).toHaveLength(4);
    });

    it.each(['RIGHT', 'DOWN'] as const)('stays out of reason text in %s', async (direction) => {
      const { nodes, loop } = await draw(direction, 'Why\nIt checks the answer before it is sent.');
      const lines = loop.data
        .route!.points.slice(1)
        .map((p, i) =>
          boundsOf([p, loop.data.route!.points[i]!].map((q) => ({ ...q, width: 0, height: 0 })))
        );
      for (const node of nodes) {
        const reason = reasonRect(node)!;
        expect(lines.filter((line) => rectsIntersect(line, reason))).toEqual([]);
      }
    });
  });

  it('says where to write a field that would be dropped', async () => {
    const nodes = ['a', 'b'].map((id) => ({ id, part: 'erd:entity' }));
    const cardinality = { sourceCardinality: 'one', targetCardinality: 'many' };
    await expect(
      buildDrawing({ nodes, edges: [{ from: 'a', to: 'b', ...cardinality }] }, 'RIGHT')
    ).rejects.toThrow(/no field sourceCardinality, targetCardinality.* in data/);
    const { snapshot } = await buildDrawing(
      { nodes, edges: [{ from: 'a', to: 'b', data: cardinality }] },
      'RIGHT'
    );
    expect(snapshot.edges[0]!.data).toMatchObject(cardinality);
  });

  it.each([
    ['an unknown field', { data: { bogus: 1 } }, {}, /a:.*bogus/],
    ['a field of another part', { data: { columns: [] } }, {}, /a:.*columns/],
    ['an unknown edge field', {}, { data: { bogus: 1 } }, /a -> b:.*bogus/],
    ['a value that is not allowed', {}, { data: { sourceCardinality: '1' } }, /sourceCardinality/],
  ])('rejects %s in data instead of dropping it', async (_, node, edge, message) => {
    const nodes = [
      { id: 'a', part: 'langgraph:start', ...node },
      { id: 'b', part: 'erd:entity' },
    ];
    await expect(
      buildDrawing({ nodes, edges: [{ from: 'a', to: 'b', ...edge }] }, 'RIGHT')
    ).rejects.toThrow(message);
  });

  it('accepts data that only repeats a default', async () => {
    const data = { emphasis: false, reasonSide: 'bottom', reason: undefined };
    const nodes = [{ id: 'a', part: 'langgraph:start', data }];
    await expect(buildDrawing({ nodes }, 'RIGHT')).resolves.toBeDefined();
  });

  const C4 = ['a', 'b'].map((id) => ({ id, part: 'c4:component' }));

  it.each([
    ['c4-relationship', { label: 'Calls' }, 'Calls'],
    ['c4-relationship', { label: 'Calls', data: { technology: 'HTTPS' } }, 'Calls [HTTPS]'],
    ['c4-relationship', { data: { label: 'Calls' } }, 'Calls'],
    ['sm-transition', { label: 'submit', data: { guard: 'valid' } }, 'submit [valid]'],
    ['act-flow', { label: 'in stock' }, '[in stock]'],
    ['act-flow', { label: '[in stock]' }, '[in stock]'],
    ['lg-data', { label: 'query' }, 'query'],
  ])('shows the label of a %s edge written as %j', async (kind, spec, shown) => {
    const { snapshot } = await buildDrawing(
      { nodes: C4, edges: [{ from: 'a', to: 'b', kind, ...spec }] },
      'RIGHT'
    );
    expect(edgeLabelText(snapshot.edges[0]!.data)).toBe(shown);
  });

  it('rejects a label that conflicts with the field it fills', async () => {
    const edge = { from: 'a', to: 'b', label: 'Calls', data: { description: 'Reads' } };
    await expect(buildDrawing({ nodes: C4, edges: [edge] }, 'RIGHT')).rejects.toThrow(
      /label.*description/
    );
  });

  it('changes the shown label when an edge is updated', async () => {
    const edges = [{ from: 'a', to: 'b', label: 'Calls', data: { technology: 'HTTPS' } }];
    const { snapshot } = await buildDrawing({ nodes: C4, edges }, 'RIGHT');
    const update = [{ id: snapshot.edges[0]!.id, label: 'Reads' }];
    const changed = await editDiagram(snapshot, { update }, 'RIGHT');
    expect(edgeLabelText(changed.snapshot.edges[0]!.data)).toBe('Reads [HTTPS]');
  });
});

describe('listParts', () => {
  it('tells a caller without a domain which question each one answers and how to draw', () => {
    const { domains, rules } = listParts({});
    expect(domains!.length).toBeGreaterThan(0);
    for (const domain of domains!) expect(domain.question, domain.id).toMatch(/\S/);
    expect(rules!.length).toBeGreaterThan(0);
  });
});
