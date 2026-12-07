import { freezeChecklist } from './checklist';

it('captures the process and path of an item independently of the catalog', () => {
  const sections = [
    {
      id: 'a',
      parent_id: null,
      type: 'process',
      code: 'GP',
      name: 'Gestión',
      sort_order: 0,
    },
    {
      id: 'b',
      parent_id: 'a',
      type: 'task',
      code: 'GP.1',
      name: 'Plan',
      sort_order: 1,
    },
  ];
  const item = {
    id: 'x',
    section_id: 'b',
    code: '1',
    statement: 'Preparar un plan',
    expected_work_product: 'Plan',
    responsible_roles: ['GP'],
    sort_order: 0,
  };
  const [snapshot] = freezeChecklist(sections, [item]);
  sections[0].name = 'Updated';
  expect(snapshot.process_id).toBe('a');
  expect(snapshot.item_snapshot.path.map(({ name }) => name)).toEqual([
    'Gestión',
    'Plan',
  ]);
});
