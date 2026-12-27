import { edgeLabelText } from '../../edges';
import { boundsOf, getNodeRect, rectContains, rectsIntersect } from '../../geometry';
import { crossingCount } from '../../backEdges';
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

  it.each(['RIGHT', 'DOWN'] as const)(
    'attaches lines to the corners of a flowchart decision in %s',
    async (direction) => {
      const { snapshot } = await buildDrawing(
        {
          nodes: [
            { id: 'in', part: 'flowchart:data' },
            { id: 'ask', part: 'flowchart:decision', data: { reason: 'Why\nIt can fail.' } },
            { id: 'again', part: 'flowchart:decision' },
            { id: 'ok', part: 'flowchart:process' },
            { id: 'stop', part: 'flowchart:terminator' },
          ],
          edges: [
            { from: 'in', to: 'ask' },
            { from: 'ask', to: 'ok', label: 'Yes' },
            { from: 'ask', to: 'again', label: 'No' },
            { from: 'again', to: 'in', label: 'Yes' },
            { from: 'again', to: 'stop', label: 'No' },
            { from: 'ok', to: 'stop' },
          ],
        },
        direction
      );
      const out = direction === 'DOWN' ? 'bottom' : 'right';
      const decisions = snapshot.nodes.filter((n) => n.data.catalogId === 'flowchart:decision');
      expect(decisions).toHaveLength(2);
      for (const node of decisions) {
        const { x, y, width, height } = getNodeRect(node);
        const corners = {
          top: { x: x + width / 2, y },
          right: { x: x + width, y: y + height / 2 },
          bottom: { x: x + width / 2, y: y + height },
          left: { x, y: y + height / 2 },
        };
        const leaving = snapshot.edges.filter((e) => e.source === node.id);
        const ends = [
          ...leaving.map((e) => [e.data.route!.points[0]!, e.sourceHandle] as const),
          ...snapshot.edges
            .filter((e) => e.target === node.id)
            .map((e) => [e.data.route!.points.at(-1)!, e.targetHandle] as const),
        ];
        for (const [point, side] of ends) {
          const corner = corners[side as keyof typeof corners];
          expect(point.x).toBeCloseTo(corner.x);
          expect(point.y).toBeCloseTo(corner.y);
        }
        const sides = leaving.map((e) => e.sourceHandle);
        expect(new Set(sides).size).toBe(leaving.length);
        expect(sides).toContain(out);
      }
      const reason = reasonRect(decisions[0]!)!;
      const crossing = snapshot.edges.filter((e) =>
        e.data
          .route!.points.slice(1)
          .some((p, i) =>
            rectsIntersect(
              boundsOf([p, e.data.route!.points[i]!].map((q) => ({ ...q, width: 0, height: 0 }))),
              reason
            )
          )
      );
      expect(crossing.map((e) => e.data.label)).toEqual([]);
      expect(crossingCount(snapshot.edges.map((e) => e.data.route!.points))).toBe(0);
    }
  );

  it.each(['RIGHT', 'DOWN'] as const)(
    'fits a trust boundary around its parts and keeps the others out in %s',
    async (direction) => {
      const { snapshot } = await buildDrawing(
        {
          nodes: [
            { id: 'user', part: 'data-flow:source' },
            { id: 'inside', part: 'data-flow:trust-boundary' },
            { id: 'clean', part: 'data-flow:process', parent: 'inside' },
            { id: 'db', part: 'data-flow:store', parent: 'inside' },
            { id: 'report', part: 'data-flow:consumer' },
          ],
          edges: [
            { from: 'user', to: 'clean', label: 'signup form' },
            { from: 'clean', to: 'db', label: 'masked profile' },
            { from: 'db', to: 'report', label: 'monthly counts' },
          ],
        },
        direction
      );
      const rectOf = (part: string) =>
        getNodeRect(snapshot.nodes.find((n) => n.data.catalogId === `data-flow:${part}`)!);
      const boundary = rectOf('trust-boundary');
      for (const part of ['process', 'store']) {
        expect(rectContains(boundary, rectOf(part))).toBe(true);
      }
      for (const part of ['source', 'consumer']) {
        expect(rectsIntersect(boundary, rectOf(part))).toBe(false);
      }
      expect(snapshot.edges.every((e) => e.data.kind === 'df-flow' && e.data.route)).toBe(true);
    }
  );

  it.each(['RIGHT', 'DOWN'] as const)(
    'starts at the source even when data comes back to it in %s',
    async (direction) => {
      const { snapshot } = await buildDrawing(
        {
          nodes: [
            { id: 'browser', part: 'data-flow:source' },
            { id: 'public', part: 'data-flow:trust-boundary' },
            { id: 'private', part: 'data-flow:trust-boundary' },
            { id: 'auth', part: 'data-flow:process', parent: 'public' },
            { id: 'users', part: 'data-flow:store', parent: 'private' },
            { id: 'log', part: 'data-flow:store', parent: 'private' },
          ],
          edges: [
            { from: 'browser', to: 'auth', label: 'password' },
            { from: 'auth', to: 'users', label: 'email' },
            { from: 'users', to: 'auth', label: 'password hash' },
            { from: 'auth', to: 'browser', label: 'session token' },
            { from: 'auth', to: 'log', label: 'sign-in event' },
          ],
        },
        direction
      );
      const axis = direction === 'RIGHT' ? 'x' : 'y';
      const start = (part: string) =>
        getNodeRect(snapshot.nodes.find((n) => n.data.catalogId === `data-flow:${part}`)!)[axis];
      expect(start('source')).toBeLessThan(start('process'));
    }
  );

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
    ['a rule of another edge kind', {}, { data: { onDelete: 'cascade' } }, /onDelete/],
  ])('rejects %s in data instead of dropping it', async (_, node, edge, message) => {
    const nodes = [
      { id: 'a', part: 'langgraph:start', ...node },
      { id: 'b', part: 'erd:entity' },
    ];
    await expect(
      buildDrawing({ nodes, edges: [{ from: 'a', to: 'b', ...edge }] }, 'RIGHT')
    ).rejects.toThrow(message);
  });

  it.each([
    [
      'an unknown column field',
      { columns: [{ name: 'id', nullable: false }] },
      /columns.0.nullable/,
    ],
    [
      'a column without a name',
      { columns: [{ name: 'id' }, { type: 'uuid' }] },
      /columns = .*uuid/,
    ],
    ['a value of the wrong type', { columns: [{ name: 'id', unique: 'yes' }] }, /columns.0.unique/],
    ['an index without columns', { indexes: [{ unique: true }] }, /indexes = /],
  ])('rejects %s in an entity instead of dropping it', async (_, data, message) => {
    const nodes = [{ id: 'a', part: 'erd:entity', data }];
    await expect(buildDrawing({ nodes }, 'RIGHT')).rejects.toThrow(message);
  });

  it('keeps the constraints of a database schema', async () => {
    const columns = [
      { name: 'id', type: 'uuid', pk: true },
      { name: 'user_id', type: 'uuid', fk: true, notNull: true },
      { name: 'code', type: 'text', unique: true, notNull: false },
    ];
    const indexes = [{ columns: ['user_id', 'code'], unique: true }, { columns: ['code'] }];
    const { snapshot } = await buildDrawing(
      {
        nodes: [
          { id: 'a', part: 'erd:entity' },
          { id: 'b', part: 'erd:entity', data: { columns, indexes } },
        ],
        edges: [{ from: 'a', to: 'b', data: { onDelete: 'set-null' } }],
      },
      'RIGHT'
    );
    expect(snapshot.nodes[1]!.data).toMatchObject({ columns, indexes });
    expect(snapshot.edges[0]!.data).toMatchObject({ onDelete: 'set-null' });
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
    ['fc-flow', { label: 'Yes' }, 'Yes'],
    ['df-flow', { label: 'orders' }, 'orders'],
    ['lg-data', { label: 'query' }, 'query'],
    ['erd-identifying', { data: { onDelete: 'cascade' } }, 'ON DELETE CASCADE'],
    [
      'erd-identifying',
      { label: 'has', data: { onDelete: 'no-action' } },
      'has [ON DELETE NO ACTION]',
    ],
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
