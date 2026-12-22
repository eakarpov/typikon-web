"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { Material } from "@/lib/study/core";
import { enabled, type Concept, type Catalog } from "@/lib/topics/model";

export function useTopicMargins(material: Material | null) {
  const [show, set] = useState(true),
    [data, save] = useState<Catalog>();
  const id =
    material?.target.kind === "text" && !material.target.statia
      ? material.target.id
      : null;
  useEffect(() => {
    if (!enabled || !id) return;
    const controller = new AbortController();
    save(undefined);
    try {
      set(localStorage.getItem("topics.hide") !== "1");
    } catch {}
    fetch("/api/v2/study/topics?text=" + encodeURIComponent(id), {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (r) => {
        if (r.ok) save(await r.json());
      })
      .catch(() => {});
    return () => controller.abort();
  }, [id]);
  const marks = new Map<string, Concept[]>();
  if (enabled && id && data)
    for (const h of data.hits) {
      const r = h.readings.find(
        (x) =>
          x.target.id === id && x.target.sourceHash === material?.sourceHash,
      );
      if (!r) continue;
      const key = r.whole ? "heading" : r.target.blockId!;
      const items = marks.get(key) ?? [];
      for (const c of data.concepts)
        if (h.links.includes(c.id) && !items.includes(c)) items.push(c);
      marks.set(key, items);
    }
  const toggle =
    marks.size > 0 ? (
      <label className="block my-2 text-sm">
        <input
          type="checkbox"
          checked={show}
          onChange={(e) => {
            set(e.target.checked);
            try {
              localStorage.setItem("topics.hide", e.target.checked ? "0" : "1");
            } catch {}
          }}
        />{" "}
        Тематические пометы
      </label>
    ) : null;
  return { marks, show, toggle };
}
export function TopicsAt({ items }: { items?: Concept[] }) {
  return items?.length ? (
    <nav
      className="flex flex-col gap-1 text-sm font-serif break-words"
      aria-label="Темы и вопросы"
    >
      {items.map((c) => (
        <Link
          className="underline decoration-amber-600 underline-offset-2"
          key={c.id}
          href={"/topics?concept=" + c.id}
        >
          {c.title}
        </Link>
      ))}
    </nav>
  ) : null;
}
export function Margin({ items }: { items: Concept[] }) {
  return (
    <aside
      onMouseUp={(e) => e.stopPropagation()}
      className="float-right ml-3 mb-2 select-none border-l border-amber-600 pl-2 max-w-[48%] xl:w-36"
    >
      <div className="hidden xl:block">
        <TopicsAt items={items} />
      </div>
      <details className="xl:hidden">
        <summary
          className="cursor-pointer font-serif text-sm"
          aria-label="Темы этого места"
        >
          § {items.length}
        </summary>
        <TopicsAt items={items} />
      </details>
    </aside>
  );
}
