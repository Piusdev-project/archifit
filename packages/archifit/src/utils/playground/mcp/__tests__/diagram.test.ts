import { buildDrawing } from '../diagram';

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
});
