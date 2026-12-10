export type Standard = {
  id: string;
  type: string;
  code?: string;
  title?: string;
  edition?: string;
  official_url?: string;
  access_type?: string;
  introduction?: string;
  audience?: string;
  purpose?: string;
  profiles?: string[];
  main_content?: string;
  sources?: Array<{ title: string; url: string }>;
};
export type StandardLink = {
  source_standard_id: string;
  target_standard_id: string;
};
export type Section = {
  id: string;
  parent_id: string | null;
  type: string;
  code: string;
  name: string;
  sort_order: number;
};
export type Item = {
  id: string;
  section_id: string;
  code: string;
  statement: string;
  expected_work_product: string;
  responsible_roles: string[];
  sort_order: number;
};

export interface CatalogStore {
  current(): Promise<Standard[]>;
  links(ids: string[]): Promise<StandardLink[]>;
  standard(id: string): Promise<Standard | undefined>;
  checklist(id: string): Promise<{ sections: Section[]; items: Item[] }>;
}

export class Catalog {
  constructor(private readonly store: CatalogStore) {}

  async browse() {
    const standards = await this.store.current();
    const visible = new Set(standards.map(({ id }) => id));
    const groups: Record<string, Standard[]> = {};
    for (const standard of standards)
      (groups[standard.type] ??= []).push(standard);

    const links = visible.size ? await this.store.links([...visible]) : [];
    return {
      groups,
      links: links.filter(
        (link) =>
          visible.has(link.source_standard_id) &&
          visible.has(link.target_standard_id),
      ),
    };
  }

  standard(id: string) {
    return this.store.standard(id);
  }

  checklist(id: string) {
    return this.store.checklist(id);
  }
}
