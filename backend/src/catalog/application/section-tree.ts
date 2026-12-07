export function sectionDescendants(
  sections: Array<{ id: string; parent_id: string | null }>,
  id: string,
): string[] {
  const children = new Map<string, string[]>();
  for (const section of sections) {
    if (!section.parent_id) continue;
    const branch = children.get(section.parent_id) ?? [];
    branch.push(section.id);
    children.set(section.parent_id, branch);
  }
  const visited = new Set([id]);
  const queue = [id];
  for (const current of queue) {
    for (const child of children.get(current) ?? []) {
      if (visited.has(child)) continue;
      visited.add(child);
      queue.push(child);
    }
  }
  return queue;
}
