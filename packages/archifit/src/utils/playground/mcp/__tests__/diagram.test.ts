import { edgeLabelText } from '../../edges';
import { buildDrawing, editDiagram } from '../diagram';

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
