import { Catalog } from './catalog';

describe('catalog map', () => {
  it('groups standards and only keeps links among visible entries', async () => {
    const rows = [
      { id: 'a', type: 'overview' },
      { id: 'b', type: 'guide' },
    ];
    const catalog = new Catalog({
      current: async () => rows,
      links: async () => [
        { source_standard_id: 'a', target_standard_id: 'b' },
        { source_standard_id: 'a', target_standard_id: 'hidden' },
      ],
      standard: async () => undefined,
      checklist: async () => ({ sections: [], items: [] }),
    });
    expect(await catalog.browse()).toEqual({
      groups: { overview: [rows[0]], guide: [rows[1]] },
      links: [{ source_standard_id: 'a', target_standard_id: 'b' }],
    });
  });
});
