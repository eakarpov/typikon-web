import { normalize, type Target } from "../study/core";

export const enabled = process.env.NEXT_PUBLIC_TOPICS_ENABLED !== "0";
export type Concept = {
  id: string;
  kind: "topic" | "question";
  title: string;
  aliases: string[];
  parents: string[];
  related: string[];
  sections: string[];
  basis: string;
};
export type Address = {
  text: string;
  book: string;
  version?: string;
  from?: string;
  to?: string;
  note?: {
    original: string;
    page: string;
    line: number;
    side: "left" | "right";
  };
};
export type Fragment = {
  id: string;
  links: string[];
  addresses: Address[];
  reason: string;
};
export type Batch = { concepts: Concept[]; fragments: Fragment[] };
export type Decision = {
  status: "pending" | "accepted" | "rejected";
  revision: number;
  reviewer?: string;
  date?: string;
};
export type Entry = Concept & Decision;
export type Reading = {
  target: Target;
  title: string;
  author: string;
  book: string;
  language: string;
  locator: string;
  excerpt: string;
  truncated: boolean;
  whole: boolean;
  note?: Address["note"];
};
export type Hit = { id: string; links: string[]; readings: Reading[] };
export type Catalog = { concepts: Concept[]; hits: Hit[] };
export type ReviewAddress = Address & { seal?: string };
export type RecordItem = Omit<Fragment, "addresses"> &
  Decision & { addresses: ReviewAddress[] };
export type Preview = {
  hash: string;
  name: string;
  book: string;
  blocks?: { id: string; text: string }[];
  published: boolean;
};
export type Queue = {
  concepts: Entry[];
  fragments: RecordItem[];
  sources: Record<string, Preview>;
  stale: string[];
};

export const fold = (s: string) =>
  normalize(s)
    .replace(/[ѧꙗ]/g, "я")
    .replace(/[ѹꙋ]/g, "у")
    .replace(/ъ(?=$|\s)/g, "");
export const matches = (c: Concept, q: string) =>
  [c.title, ...c.aliases].some((x) => fold(x).includes(fold(q)));
export function descendants(list: Concept[], id: string) {
  const ids = new Set([id]);
  for (const key of ids)
    for (const c of list)
      if (c.kind === "topic" && c.parents.includes(key)) ids.add(c.id);
  return ids;
}
export function lookup(
  { concepts, hits }: Catalog,
  id: string,
  expand = false,
) {
  const ids = expand ? descendants(concepts, id) : new Set([id]);
  return hits.filter((h) => h.links.some((x) => ids.has(x)));
}
export function validateGraph(list: Concept[]) {
  const byId = new Map(list.map((c) => [c.id, c]));
  const done = new Set<string>(),
    path = new Set<string>();
  function visit(c: Concept) {
    if (done.has(c.id)) return;
    if (path.has(c.id)) throw Error("Цикл в иерархии тем");
    path.add(c.id);
    for (const id of [...c.parents, ...c.related])
      if (id === c.id || byId.get(id)?.kind !== "topic")
        throw Error("Проверьте ссылку на тему " + id);
    if (c.kind === "question" && !c.parents.length)
      throw Error("Укажите тему вопроса");
    for (const id of c.parents) visit(byId.get(id)!);
    done.add(c.id);
    path.delete(c.id);
  }
  list.forEach(visit);
}
