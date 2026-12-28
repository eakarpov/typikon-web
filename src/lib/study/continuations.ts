import type { Db } from "mongodb";
import { routes } from "./routes";
import pairs from "@/data/study/continuations.json";
import { sources, type Source } from "../topics/store";
import { fingerprint, type Target, type Continuation } from "./core";

const topics: Record<string, string> = {
  wrath: "Гнев",
  prayer: "Молитва",
  affliction: "Скорби и утешение",
};

type Pair = (typeof pairs)[number];
export function resolveContinuation(pair: Pair, id: string, map: Map<string, Source>): Continuation | undefined {
  const other = pair.places.find(p => p.text !== id);
  if (!other || !pair.places.some(p => p.text === id)) return;
  for (const p of pair.places) {
    const source = map.get(p.text);
    if (!source?.published || source.edition !== p.book || source.hash !== p.version ||
        !source.blocks.some(b => b.id === p.from)) return;
  }
  const route = routes().routes.find(r => r.topics?.includes(pair.topic));
  const fragments = pair.places.map(p => ({
    label: p.label,
    target: {
      kind: "text" as const, id: p.text, edition: p.book, blockId: p.from,
      sourceHash: p.version, quote: map.get(p.text)!.blocks.find(b => b.id === p.from)!.text,
    },
  }));
  return {
    fragments,
    route: route && {
      id: route.id,
      steps: route.items.map(i => ({ id: i.id, title: i.title, text: i.target.id })),
    },
    topic: topics[pair.topic],
    question: pair.question,
    label: other.label,
    target: {
      kind: "text", id: other.text, edition: other.book,
      sourceHash: other.version, blockId: other.from,
    },
  };
}

// Only full texts in the pilot need a database lookup. Check the displayed
// version too: the reading page may still hold a cached copy.
export async function continuationFor(getDb: () => Promise<Db>, target: Target, displayed: { content: string } | { sourceHash: string }) {
  if (target.kind !== "text" || target.statia) return;
  const pair = pairs.find(row => row.places.some(p => p.text === target.id));
  const here = pair?.places.find(p => p.text === target.id);
  if (!pair || !here || here.book !== target.edition) return;
  if (here.version !== ("content" in displayed ? fingerprint(displayed.content) : displayed.sourceHash)) return;
  try {
    const map = await sources(await getDb(), [{ addresses: pair.places }]);
    return resolveContinuation(pair, target.id, map);
  } catch (error) {
    // An unavailable suggestion must never prevent opening the original.
    console.error("study/continuation", error);
  }
}
