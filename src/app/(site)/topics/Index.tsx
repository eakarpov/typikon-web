"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { href } from "@/lib/study/core";
import {
  lookup,
  matches,
  type Catalog,
  type Hit,
  type Concept,
} from "@/lib/topics/model";
import { bookLanguageLabel, needsChurchFont } from "@/utils/bookLanguages";
import styles from "./topics.module.css";

function Place({ hit, preview }: { hit: Hit; preview: boolean }) {
  const [index, select] = useState(0),
    [body, setBody] = useState(""),
    [error, setError] = useState(""),
    [busy, wait] = useState(false);
  const r = hit.readings[index] ?? hit.readings[0];
  async function expand() {
    if (body) {
      setBody("");
      return;
    }
    wait(true);
    setError("");
    try {
      const response = await (preview
        ? fetch("/api/admin/topics", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "preview",
              data: { place: hit.id },
            }),
          })
        : fetch("/api/v2/study/topics?place=" + hit.id, { cache: "no-store" }));
      if (!response.ok) throw Error();
      const data: Catalog = await response.json();
      const found = data.hits[0]?.readings.find(
        (x) =>
          x.target.id === r.target.id &&
          x.target.sourceHash === r.target.sourceHash,
      );
      if (
        !found ||
        found.target.blockId !== r.target.blockId ||
        found.target.endBlockId !== r.target.endBlockId ||
        found.whole !== r.whole
      )
        throw Error();
      setBody(found.excerpt);
    } catch {
      setError("Место недоступно. Обновите страницу.");
    } finally {
      wait(false);
    }
  }
  return (
    <article className={styles.place}>
      <small>
        {r.author} {r.author && " · "}
        {r.book}
      </small>
      <h3>{r.title}</h3>
      <div className={styles.row}>
        <small>{r.locator}</small>
        {hit.readings.length > 1 ? (
          <select
            disabled={busy}
            aria-label="Язык и издание"
            value={index}
            onChange={(e) => {
              select(+e.target.value);
              setBody("");
              setError("");
            }}
          >
            {hit.readings.map((x, i) => (
              <option key={i} value={i}>
                {bookLanguageLabel(x.language)} · {x.book}
              </option>
            ))}
          </select>
        ) : (
          <small>{bookLanguageLabel(r.language)}</small>
        )}
      </div>
      {r.note && (
        <p>
          Помета издания · {r.note.original} (с. {r.note.page}, строка{" "}
          {r.note.line}, {r.note.side === "left" ? "слева" : "справа"})
        </p>
      )}
      <blockquote
        style={
          needsChurchFont(r.language)
            ? { fontFamily: "var(--cs-font,var(--font-ponomar))" }
            : {}
        }
      >
        {body || r.excerpt}
      </blockquote>
      <div className={styles.row}>
        {r.truncated && (
          <button disabled={busy} onClick={expand} aria-expanded={!!body}>
            {busy ? "Загрузка…" : body ? "Свернуть" : "Раскрыть"}
          </button>
        )}
        <Link href={href(r.target)}>Читать в контексте →</Link>
      </div>
      {error && <p role="alert">{error}</p>}
    </article>
  );
}
export default function Index({
  data,
  initial,
  routes = [],
  expanded = false,
  preview = false,
}: {
  data: Catalog;
  initial?: string;
  routes?: { id: string; title: string; topics: string[]; count: number }[];
  expanded?: boolean;
  preview?: boolean;
}) {
  const [q, search] = useState(""),
    [id, pick] = useState(initial),
    [sub, include] = useState(expanded),
    [section, filter] = useState(""),
    [tab, setTab] = useState("topic");
  const list = [...data.concepts].sort((a, b) =>
    a.title.localeCompare(b.title, "ru"),
  );
  const hasQuestions = list.some((t) => t.kind === "question");
  const active = list.find((t) => t.id === id);
  const results = active ? lookup(data, active.id, sub) : [];
  const editions = data.hits.flatMap((h) => h.readings);
  const books = Array.from(new Set(editions.map((r) => r.book)));
  const sections = Array.from(new Set(list.flatMap((t) => t.sections))).sort();
  useEffect(() => {
    if (preview) return;
    const sync = () => {
      const p = new URLSearchParams(location.search);
      pick(p.get("concept") || undefined);
      include(p.get("subtopics") === "1");
    };
    const restore = () => {
      const p = new URLSearchParams(location.search);
      search(p.get("q") || "");
      setTab(hasQuestions && p.get("tab") === "question" ? "question" : "topic");
      filter(p.get("section") || "");
    };
    restore();
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, [preview, hasQuestions]);
  function go(next?: string, children = false) {
    pick(next);
    include(children);
    if (!preview) {
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      if (tab === "question") params.set("tab", tab);
      if (section) params.set("section", section);
      if (next) params.set("concept", next);
      if (children) params.set("subtopics", "1");
      history.pushState(
        null,
        "",
        params.size ? "/topics?" + params.toString() : "/topics",
      );
    }
    if (next !== id) document.getElementById("topics-start")?.scrollIntoView();
  }
  function links(title: string, items: Concept[]) {
    return (
      items.length > 0 && (
        <div className={styles.row}>
          <strong>{title}</strong>
          {items.map((t) => (
            <button key={t.id} onClick={() => go(t.id)}>
              {t.title}
            </button>
          ))}
        </div>
      )
    );
  }
  const filtered = list.filter((t) =>
    q
      ? matches(t, q)
      : t.kind === tab && (!section || t.sections.includes(section)),
  );
  const children = list.filter(
    (t) => t.kind === "topic" && t.parents.includes(id || ""),
  );
  return (
    <div id="topics-start" className={styles.index}>
      {active ? (
        <>
          <button onClick={() => go()}>← Тематический указатель</button>
          <h1>{active.title}</h1>
          {active.sections.length > 0 && (
            <small>{active.sections.join(" · ")}</small>
          )}
          {active.aliases.length > 0 && (
            <p>Другие названия · {active.aliases.join(", ")}</p>
          )}
          {links(
            active.kind === "topic" ? "Шире" : "Темы",
            list.filter((t) => active.parents.includes(t.id)),
          )}
          {routes.filter(r => r.topics.includes(active.id)).map(r => (
            <p key={r.id} className={styles.row}>
              <Link href={"/study?tab=topics&route=" + r.id}>
                {r.title} · маршрут из {r.count} чтений →
              </Link>
            </p>
          ))}
          {links("Подтемы", children)}
          {links(
            "См. также",
            list.filter(
              (t) =>
                active.related.includes(t.id) || t.related.includes(active.id),
            ),
          )}
          {links(
            "Вопросы",
            list.filter(
              (t) => t.kind === "question" && t.parents.includes(active.id),
            ),
          )}
          <div className={styles.row}>
            <h2>Места для чтения · {results.length}</h2>
            {!!children.length && (
              <label>
                <input
                  type="checkbox"
                  checked={sub}
                  onChange={(e) => go(id, e.target.checked)}
                />{" "}
                Включить подтемы
              </label>
            )}
          </div>
          {!results.length && (
            <p>
              Прямых привязок пока нет.{" "}
              {children.length
                ? "Включите подтемы или выберите подтему выше."
                : "Выберите другую тему."}
            </p>
          )}
          {results.map((h) => (
            <Place key={h.id} hit={h} preview={preview} />
          ))}
        </>
      ) : (
        <>
          <h1>Тематический указатель</h1>
          {id && <p role="status">Для этой рубрики пока нет доступных мест.</p>}
          <details>
            <summary>
              Проверенные материалы · книг и изданий {books.length} ·
              произведений {new Set(editions.map((r) => r.target.id)).size} ·
              мест {data.hits.length}
            </summary>
            <p>
              Указатель пополняется. Здесь перечислены только произведения с
              проверенными местами.
            </p>
            {books.map((b) => (
              <p key={b}>
                <strong>{b}</strong> ·{" "}
                {Array.from(
                  new Set(
                    editions.filter((r) => r.book === b).map((r) => r.title),
                  ),
                ).join(" · ")}
              </p>
            ))}
          </details>
          <input
            type="search"
            aria-label={hasQuestions ? "Поиск по темам и вопросам" : "Поиск по темам"}
            placeholder={hasQuestions ? "Тема, синоним или вопрос" : "Тема или синоним"}
            value={q}
            onChange={(e) => search(e.target.value)}
          />
          <div className={styles.row}>
            {(hasQuestions ? ["topic", "question"] : ["topic"]).map((k) => (
              <button
                key={k}
                aria-pressed={!q && tab === k}
                onClick={() => {
                  setTab(k);
                  filter("");
                  search("");
                }}
              >
                {k === "topic" ? "Темы" : "Вопросы"} ·{" "}
                {list.filter((t) => t.kind === k).length}
              </button>
            ))}
            {!q && tab === "topic" && (
              <select
                aria-label="Раздел"
                value={section}
                onChange={(e) => filter(e.target.value)}
              >
                <option value="">Все разделы</option>
                {sections.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            )}
          </div>
          {!filtered.length && (
            <p>
              {q
                ? "Ничего не найдено. Попробуйте другое название."
                : "Проверенных мест пока нет."}
            </p>
          )}
          <div className={styles.list}>
            {filtered.map((t, i) => (
              <div key={t.id}>
                {(!i || filtered[i - 1].title[0] !== t.title[0]) && (
                  <h2>{t.title[0].toUpperCase()}</h2>
                )}
                <button onClick={() => go(t.id)}>{t.title}</button>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
