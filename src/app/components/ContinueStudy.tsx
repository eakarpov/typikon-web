"use client";
import { useEffect, useState } from "react";
import { href, type Target, type Continuation } from "@/lib/study/core";
import { hasPair, pairBook, pairTitle, recommend } from "@/lib/study/recommendations";
import { quickSave, readerHistory, type Reader } from "@/lib/study/quickSave";

type Props = {
  value?: Continuation;
  study?: Reader & {
    open: (target: Target) => void;
    step: (route: string, item: string) => void;
    save: () => Promise<boolean>;
  };
};

const link = "inline-block min-h-11 py-2 text-left underline underline-offset-4 decoration-amber-600";

function Actions({ pair, study }: { pair: Continuation; study?: Props["study"] }) {
  const [reader, setReader] = useState<Reader>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempt, retry] = useState(0);
  const standalone = !study;
  useEffect(() => {
    if (!standalone) return;
    let active = true;
    const reset = () => {
      active = false;
      setReader(undefined);
      setError("Вход изменился.");
    };
    window.addEventListener("study-owner-changed", reset);
    readerHistory().then(data => {
      if (active) setReader(data);
    }).catch(() => {
      if (active) setError("Не удалось открыть подборки.");
    });
    return () => {
      active = false;
      window.removeEventListener("study-owner-changed", reset);
    };
  }, [standalone, attempt]);

  const current = study ?? reader;
  if (!current) return error ? (
    <button className={link} type="button" onClick={() => { setError(""); retry(n => n + 1); }}>
      {error} Повторить
    </button>
  ) : <p role="status">Загружаю подборки…</p>;

  const book = pairBook(current.history);
  const saved = hasPair(book, pair);
  const tip = recommend(current.history, pair);
  const guest = current.owner === "guest";
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      if (study) {
        if (!await study.save()) setError("Не удалось сохранить отрывки.");
      } else {
        const updated = await quickSave(current.owner, pair);
        setReader(old => old?.owner === updated.owner ? updated : old);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось сохранить отрывки.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="text-sm">
      {saved ? (
        <p role="status" className="py-2">
          В подборке <a className="underline" href={"/study?tab=mine&collection=" + book?.id}>«{book?.title}»</a>
          {guest && " на этом устройстве"}
        </p>
      ) : (
        <button className="min-h-11 py-2 text-left underline underline-offset-4"
          type="button" disabled={busy} onClick={save}>
          {busy ? "Сохраняю…" : "Сохранить оба отрывка в «" + (book?.title ?? pairTitle) + "»"}
          {!busy && guest && " на устройстве"}
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      {tip && <div>
        {tip.reason} · {study ? (
          <button type="button" className={link} onClick={() => study.step(tip.route, tip.step.id)}>
            {tip.step.title} →
          </button>
        ) : (
          <a className={link} href={"/study?tab=topics&route=" + tip.route + "&step=" + tip.step.id}>
            {tip.step.title} →
          </a>
        )}
      </div>}
    </div>
  );
}

export default function ContinueStudy({ value, study }: Props) {
  const [expanded, setExpanded] = useState(false);
  if (!value) return null;
  return (
    <details key={value.target.id} data-continue-study onToggle={e => setExpanded(e.currentTarget.open)}
      className="no-pdf print:hidden my-4 border-t border-amber-700/30 font-serif text-base">
      <summary className="cursor-pointer min-h-11 py-3">
        Продолжить изучение <span className="text-sm opacity-80">· {value.topic}</span>
      </summary>
      <div className="pb-2 pl-4">
        <p>{value.question}</p>
        {study ? (
          <button type="button" className={link} onClick={() => study.open(value.target)}>
            {value.label} →
          </button>
        ) : (
          <a className={link} href={href(value.target)}>{value.label} →</a>
        )}
        {expanded && value.fragments && <Actions pair={value} study={study} />}
      </div>
    </details>
  );
}
