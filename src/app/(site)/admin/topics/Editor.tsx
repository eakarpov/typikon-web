"use client";
import relatedQuestions from "@/data/topics/related-questions.json";
import { useCallback, useEffect, useState } from "react";
import {
  matches,
  type Entry,
  type RecordItem,
  type Queue,
  type Catalog,
  type ReviewAddress,
} from "@/lib/topics/model";
import Index from "../../topics/Index";
import styles from "./editor.module.css";

async function request(action: string, data?: unknown) {
  const r = await fetch("/api/admin/topics", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, data }),
  });
  const result = await r.json();
  if (!r.ok) throw Error(result.error || "Ошибка загрузки");
  return result;
}
const labels = {
  pending: "На проверке",
  accepted: "Принято",
  rejected: "Отклонено",
  stale: "Сверить заново",
};
function csv(s: string) {
  return s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
}
function Choices({
  list,
  selected,
  change,
}: {
  list: Entry[];
  selected: string[];
  change: (ids: string[]) => void;
}) {
  const [q, set] = useState("");
  return (
    <div>
      <input
        value={q}
        placeholder="Найти название"
        onChange={(e) => set(e.target.value)}
      />
      <div className={styles.choices}>
        {list
          .filter((c) => selected.includes(c.id) || matches(c, q))
          .sort(
            (a, b) =>
              Number(selected.includes(b.id)) - Number(selected.includes(a.id)),
          )
          .map((c) => (
            <label key={c.id}>
              <input
                type="checkbox"
                checked={selected.includes(c.id)}
                onChange={(e) =>
                  change(
                    e.target.checked
                      ? [...selected, c.id]
                      : selected.filter((x) => x !== c.id),
                  )
                }
              />{" "}
              {c.title}{" "}
              {c.status !== "accepted" && <small> · {labels[c.status]}</small>}
            </label>
          ))}
      </div>
    </div>
  );
}
function Card({
  item,
  queue,
  submit,
}: {
  item: Entry | RecordItem;
  queue: Queue;
  submit: (value: unknown) => void;
}) {
  const [draft, set] = useState(item),
    [reset, resetFields] = useState(0);
  const topics = queue.concepts.filter(
    (t) => t.kind === "topic" && t.id !== draft.id,
  );
  function range(a: ReviewAddress, i: number) {
    const s = queue.sources[a.text];
    if (!s?.blocks)
      return (
        <p key={i}>
          Нет исходного текста {a.text}. Проверьте адрес при загрузке книги.
        </p>
      );
    const start = a.from ? s.blocks.findIndex((b) => b.id === a.from) : 0;
    const end = a.to
      ? s.blocks.findIndex((b) => b.id === a.to)
      : s.blocks.length - 1;
    function update(from?: string, to?: string) {
      if ("addresses" in draft)
        set({
          ...draft,
          addresses: draft.addresses.map((x, j) =>
            j === i ? { ...x, from, to } : x,
          ),
        });
    }
    const options = s.blocks.map((b, n) => (
      <option value={b.id} key={b.id}>
        {n + 1}. {b.text.slice(0, 55)}
      </option>
    ));
    return (
      <section key={i}>
        <h3>
          {s.book} · {s.name}
        </h3>
        <small>
          {s.published ? "Опубликовано" : "До публикации"} · {a.text}
        </small>
        {a.version && a.version !== s.hash && (
          <p role="status">
            Исходник изменился после анализа. Сверьте текст и границы.
          </p>
        )}
        {a.note && (
          <p>
            Помета «{a.note.original}», с. {a.note.page}, строка {a.note.line}
          </p>
        )}
        <label>
          Начало{" "}
          <select
            value={a.from || ""}
            onChange={(e) =>
              update(e.target.value || undefined, e.target.value || undefined)
            }
          >
            <option value="">Всё произведение</option>
            {options}
          </select>
        </label>
        {a.from && (
          <label>
            Конец{" "}
            <select
              value={a.to}
              onChange={(e) => update(a.from, e.target.value)}
            >
              {options}
            </select>
          </label>
        )}
        {start < 0 || end < start ? (
          <p>Заново выберите границы отрывка.</p>
        ) : (
          <div className={styles.source}>
            {s.blocks.slice(Math.max(0, start - 1), end + 2).map((b, j) => {
              const n = j + Math.max(0, start - 1);
              return (
                <p
                  key={b.id}
                  className={
                    n < start || n > end
                      ? "opacity-60"
                      : "border-l-2 border-amber-600 pl-3"
                  }
                >
                  {n + 1}. {b.text}
                </p>
              );
            })}
          </div>
        )}
      </section>
    );
  }
  function decide(status: string) {
    const versions =
      "addresses" in draft
        ? Object.fromEntries(
            draft.addresses.map((a) => [a.text, queue.sources[a.text]?.hash]),
          )
        : undefined;
    submit({ ...draft, status, versions });
  }
  return (
    <div className={styles.card} key={reset}>
      {"kind" in draft ? (
        <>
          <label>
            Название{" "}
            <input
              value={draft.title}
              onChange={(e) => set({ ...draft, title: e.target.value })}
            />
          </label>
          <p>{draft.basis}</p>
          <details>
            <summary>
              Предложенные места (
              {queue.fragments.filter((f) => f.links.includes(draft.id)).length}
              )
            </summary>
            {queue.fragments
              .filter((f) => f.links.includes(draft.id))
              .map((f) => (
                <p key={f.id}>
                  {queue.sources[f.addresses[0].text]?.name} · {f.reason}
                </p>
              ))}
          </details>
          <label>
            Варианты названия через запятую{" "}
            <input
              defaultValue={draft.aliases.join(", ")}
              onChange={(e) => set({ ...draft, aliases: csv(e.target.value) })}
            />
          </label>
          {draft.kind === "topic" && (
            <label>
              Разделы через запятую{" "}
              <input
                defaultValue={draft.sections.join(", ")}
                onChange={(e) =>
                  set({ ...draft, sections: csv(e.target.value) })
                }
              />
            </label>
          )}
          <strong>
            {draft.kind === "topic" ? "Более широкие темы" : "Темы вопроса"}
          </strong>
          <Choices
            list={topics}
            selected={draft.parents}
            change={(parents) => set({ ...draft, parents })}
          />
          {draft.kind === "topic" && (
            <>
              <strong>Родственные темы</strong>
              <Choices
                list={topics}
                selected={draft.related}
                change={(related) => set({ ...draft, related })}
              />
            </>
          )}
          <p>
            Похожие названия ·{" "}
            {queue.concepts
              .filter(
                (c) =>
                  c.id !== draft.id &&
                  (matches(c, draft.title) || matches(draft, c.title)),
              )
              .map((c) => c.title)
              .join(", ") || "совпадений нет"}
          </p>
        </>
      ) : (
        <>
          {draft.addresses.map(range)}
          {draft.addresses.length > 1 && (
            <p>
              Проверьте соответствие отрывков во всех изданиях. Подтверждение
              относится к каждому показанному адресу.
            </p>
          )}
          <label>
            Основание{" "}
            <textarea
              value={draft.reason}
              onChange={(e) => set({ ...draft, reason: e.target.value })}
            />
          </label>
          <strong>Темы и вопросы</strong>
          <Choices
            list={queue.concepts}
            selected={draft.links}
            change={(links) => set({ ...draft, links })}
          />
        </>
      )}
      <div className={styles.row}>
        <button
          type="button"
          className={styles.primary}
          onClick={() => decide("accepted")}
        >
          {"kind" in draft ? "Одобрить понятие" : "Подтвердить фрагмент"}
        </button>
        <button type="button" onClick={() => decide("rejected")}>
          Отклонить
        </button>
        <button
          type="button"
          onClick={() => {
            set(item);
            resetFields(reset + 1);
          }}
        >
          Сбросить правки
        </button>
      </div>
    </div>
  );
}
const tabs = [
  "Обзор",
  "Темы",
  "Вопросы",
  "По книге",
  "По теме",
  "Импорт",
  "Предпросмотр",
];
export default function Editor() {
  const [data, set] = useState<Queue>(),
    [tab, show] = useState(0),
    [msg, notify] = useState(""),
    [busy, wait] = useState(false),
    [filter, choose] = useState(""),
    [status, limit] = useState("pending"),
    [opened, open] = useState(""),
    [preview, display] = useState<Catalog>(),
    [file, upload] = useState<File>();
  const run = useCallback(async (action: string, value?: unknown) => {
    wait(true);
    notify("");
    try {
      if (action === "preview") {
        display(undefined);
        display(await request(action));
        return;
      }
      if (action !== "queue") {
        const result = await request(
          action,
          action === "import" && value instanceof File
            ? JSON.parse(await value.text())
            : value,
        );
        notify(
          action === "import" || action === "pilot"
            ? "Добавлено " +
                result.added +
                " · Уже есть " +
                result.existing +
                " · Требуют сверки адреса " +
                (result.unresolved.join(", ") || "нет")
            : "Решение сохранено",
        );
        open("");
      }
      set(await request("queue"));
    } catch (e) {
      notify((e as Error).message);
    } finally {
      wait(false);
    }
  }, []);
  useEffect(() => {
    void run("queue");
  }, [run]);
  async function toggle(item: Entry | RecordItem) {
    if (opened === item.id) {
      open("");
      return;
    }
    if ("addresses" in item) {
      wait(true);
      notify("");
      try {
        const sources = await request("context", item.id);
        set((previous) =>
          previous
            ? { ...previous, sources: { ...previous.sources, ...sources } }
            : previous,
        );
      } catch (e) {
        notify((e as Error).message);
        return;
      } finally {
        wait(false);
      }
    }
    open(item.id);
  }
  const rows = data?.fragments || [],
    terms = data?.concepts || [];
  const book = (f: RecordItem) =>
    data?.sources[f.addresses[0].text]?.book || f.addresses[0].book;
  const books = Array.from(new Set(rows.map(book))).sort();
  const state = (f: RecordItem | Entry) =>
    "addresses" in f && data?.stale.includes(f.id) ? "stale" : f.status;
  const items =
    tab < 3
      ? terms.filter(
          (c) =>
            c.kind === (tab === 1 ? "topic" : "question") && matches(c, filter),
        )
      : rows.filter(
          (f) =>
            !filter ||
            (tab === 3 ? book(f) === filter : f.links.includes(filter)),
        );
  return (
    <div className={styles.editor}>
      <h1>Тематический указатель</h1>
      <div className={styles.row}>
        {tabs.map((t, i) => (
          <button
            key={i}
            disabled={busy}
            aria-pressed={tab === i}
            onClick={() => {
              show(i);
              choose("");
              open("");
              notify("");
              if (i === 6) void run("preview");
            }}
          >
            {t}
          </button>
        ))}
      </div>
      <p className="sticky top-0 bg-inherit font-bold" role="status">
        {busy ? "Загрузка…" : msg}
      </p>
      {!data && !busy && (
        <button onClick={() => run("queue")}>Повторить</button>
      )}
      {tab === 6 && preview && <Index data={preview} preview />}
      {data && tab !== 6 && (
        <fieldset disabled={busy}>
          {tab === 0 ? (
            <>
              <h2>Очередь проверки</h2>
              <p>
                Тем и вопросов · {terms.length} · Из них новых{" "}
                {terms.filter((c) => !c.revision).length}
              </p>
              <p>
                Мест · {rows.length} · Требуют повторной сверки{" "}
                {data.stale.length}
              </p>
              {books.map((b) => {
                const group = rows.filter((f) => book(f) === b);
                return (
                  <section key={b}>
                    <h3>{b}</h3>
                    <p>
                      Произведений в разметке ·{" "}
                      {new Set(group.map((f) => f.addresses[0].text)).size} ·
                      Мест всего · {group.length}
                    </p>
                    {Object.entries(labels).map(([k, l]) => (
                      <span key={k}>
                        {l} · {group.filter((f) => state(f) === k).length}　
                      </span>
                    ))}
                  </section>
                );
              })}
            </>
          ) : tab === 5 ? (
            <>
              <h2>Импорт предложений Codex</h2>
              <p>
                Пакет JSON добавит только новые записи. Решения по существующим
                записям сохранятся.
              </p>
              <div className={styles.row}>
                <button onClick={() => run("pilot")}>
                  Добавить стартовые предложения из пяти книг
                </button>
                <button disabled={busy} onClick={() => run("import", relatedQuestions)}>
                  Добавить к трём вопросам вторые источники
                </button>
              </div>
              <input
                type="file"
                accept=".json"
                onChange={(e) => upload(e.target.files?.[0])}
              />
              <button disabled={!file} onClick={() => run("import", file)}>
                Загрузить в очередь
              </button>
            </>
          ) : (
            <>
              <div className={styles.row}>
                {tab < 3 ? (
                  <input
                    type="search"
                    placeholder="Поиск"
                    value={filter}
                    onChange={(e) => choose(e.target.value)}
                  />
                ) : (
                  <select
                    aria-label="Источник"
                    value={filter}
                    onChange={(e) => choose(e.target.value)}
                  >
                    <option value="">
                      Все {tab === 3 ? "книги" : "темы и вопросы"}
                    </option>
                    {tab === 3
                      ? books.map((b) => <option key={b}>{b}</option>)
                      : terms.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.title}
                          </option>
                        ))}
                  </select>
                )}
                <select
                  aria-label="Статус"
                  value={status}
                  onChange={(e) => limit(e.target.value)}
                >
                  <option value="">Все статусы</option>
                  {Object.entries(labels).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
              {items
                .filter((f) => !status || state(f) === status)
                .map((f) => (
                  <section key={f.id}>
                    <button
                      className="text-left"
                      onClick={() => toggle(f)}
                      aria-expanded={opened === f.id}
                    >
                      {"kind" in f ? f.title : book(f) + " · " + f.reason} ·{" "}
                      {labels[state(f)]}
                    </button>
                    {f.date && (
                      <small className="block my-1">
                        Решение от{" "}
                        {new Date(f.date).toLocaleDateString("ru-RU")} · версия{" "}
                        {f.revision}
                      </small>
                    )}
                    {opened === f.id && (
                      <Card
                        key={f.revision}
                        item={f}
                        queue={data}
                        submit={(v) =>
                          run("kind" in f ? "concept" : "fragment", v)
                        }
                      />
                    )}
                  </section>
                ))}
              {!items.some((f) => !status || state(f) === status) && (
                <p>Нет записей с такими условиями.</p>
              )}
            </>
          )}
        </fieldset>
      )}
    </div>
  );
}
