import { sectionDescendants } from './section-tree';

it('identifies descendants for a bulk retirement without including another branch', () => {
  expect(
    sectionDescendants(
      [
        { id: 'root', parent_id: null },
        { id: 'child', parent_id: 'root' },
        { id: 'leaf', parent_id: 'child' },
        { id: 'other', parent_id: null },
      ],
      'root',
    ),
  ).toEqual(['root', 'child', 'leaf']);
});
