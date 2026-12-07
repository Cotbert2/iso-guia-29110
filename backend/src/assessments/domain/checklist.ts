import type { Item, Section } from '../../catalog/application/catalog';

export function freezeChecklist(sections: Section[], items: Item[]) {
  const sectionById = new Map(sections.map((section) => [section.id, section]));
  const pathBySection = new Map<string, Section[]>();

  function pathFor(id: string, visited = new Set<string>()): Section[] {
    const cached = pathBySection.get(id);
    if (cached) return cached;
    const section = sectionById.get(id);
    if (!section || visited.has(id))
      throw new Error('Invalid checklist section hierarchy');
    visited.add(id);
    const path = [
      ...(section.parent_id ? pathFor(section.parent_id, visited) : []),
      { ...section },
    ];
    pathBySection.set(id, path);
    return path;
  }

  return items.map((item, position) => {
    const path = pathFor(item.section_id);
    return {
      item_id: item.id,
      process_id:
        path.find((section) => section.type === 'process')?.id ?? null,
      position,
      item_snapshot: {
        ...item,
        responsible_roles: [...item.responsible_roles],
        path,
      },
    };
  });
}
