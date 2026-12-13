"use client";

import { useEffect, useState } from "react";
import {
    ADMIN_NOTES_FILTERS, ADMIN_NOTES_PAGE_SIZE, NOTE_PHASE_LABELS, adminNoteDate, type AdminNotesFilter,
} from "@/lib/pomyannik/adminNoteLabels";
import type { listAdminNotes } from "@/lib/pomyannik/adminNotes";
import { NOTE_KIND_BY_KEY } from "@/lib/pomyannik/types";

type NotesPage = Awaited<ReturnType<typeof listAdminNotes>>;
const API = "/api/admin/commemoration-notes";
const button = "rounded border px-3 py-1.5 bg-slate-50 hover:bg-slate-100 disabled:opacity-50";
const date = (value: string) => adminNoteDate.format(new Date(value));

async function responseError(response: Response, fallback: string) {
    const body = await response.json().catch(() => null);
    return new Error(body?.error || fallback);
}

export default function Content() {
    const [status, setStatus] = useState<AdminNotesFilter>("pending");
    const [offset, setOffset] = useState(0);
    const [revision, setRevision] = useState(0);
    const [page, setPage] = useState<NotesPage | null>(null);
    const [selected, setSelected] = useState<string[]>([]);
    const [working, setWorking] = useState(false);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");

    useEffect(() => {
        const controller = new AbortController();
        fetch(`${API}?status=${status}&offset=${offset}`, { signal: controller.signal })
            .then(async response => {
                if (!response.ok) throw await responseError(response, "Не удалось загрузить записки");
                const result: NotesPage = await response.json();
                if (controller.signal.aborted) return;
                if (offset > 0 && result.rows.length === 0) {
                    setOffset(Math.max(0, Math.ceil(result.total / ADMIN_NOTES_PAGE_SIZE) - 1) * ADMIN_NOTES_PAGE_SIZE);
                } else {
                    setPage(result);
                }
            }).catch(error => {
                if (!controller.signal.aborted) setError(error instanceof Error ? error.message : "Не удалось загрузить записки");
            });
        return () => controller.abort();
    }, [status, offset, revision]);

    const load = (newStatus = status, newOffset = offset) => {
        setStatus(newStatus);
        setOffset(newOffset);
        setPage(null);
        setSelected([]);
        setError("");
        setRevision(n => n + 1);
    };

    const selectable = page?.rows.filter(row => row.groups.length) ?? [];
    const selectedPending = selectable.filter(row => row.state === "pending" && selected.includes(row.id));
    const act = async (action: "pdf" | "read") => {
        const ids = action === "read" ? selectedPending.map(row => row.id) : selected;
        if (!ids.length || working) return;
        if (action === "read" && !window.confirm(`Подтвердите, что оставшиеся имена в этих записках уже помянуты. Записок к отметке — ${ids.length}.`)) return;
        setWorking(true);
        setError("");
        setMessage("");
        try {
            const response = await fetch(API, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action, ids }),
            });
            if (!response.ok) throw await responseError(response, "Не удалось выполнить действие");
            if (action === "read") {
                const { marked } = await response.json();
                setMessage(marked === ids.length ? `Отмечено прочитанными — ${marked}.`
                    : `Отмечено прочитанными — ${marked} из ${ids.length}. Остальные уже прочитаны или имена удалены.`);
                load();
            } else {
                const url = URL.createObjectURL(await response.blob());
                const link = document.createElement("a");
                link.href = url;
                link.download = "zapiski.pdf";
                link.click();
                window.setTimeout(() => URL.revokeObjectURL(url), 1000);
            }
        } catch (error) {
            setError(error instanceof Error ? error.message : "Не удалось выполнить действие");
        } finally {
            setWorking(false);
        }
    };

    return (
        <div className="flex max-w-4xl flex-col gap-4 p-4 font-serif">
            <h1 className="text-xl font-bold">Поданные записки</h1>
            {page && <div className="rounded border bg-slate-50 px-4 py-3">
                <p>К прочтению <strong>{page.backlog.notes}</strong> записок · <strong>{page.backlog.names}</strong> имён</p>
                {page.backlog.oldest && <p className="text-sm text-slate-600">Самая ранняя подана {date(page.backlog.oldest)} (МСК)</p>}
            </div>}
            <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="note-status">Статус</label>
                <select id="note-status" className="rounded border px-2 py-1.5" value={status} disabled={working}
                    onChange={event => { setMessage(""); load(event.target.value as AdminNotesFilter, 0); }}>
                    {Object.entries(ADMIN_NOTES_FILTERS).map(([key, title]) => <option key={key} value={key}>{title}</option>)}
                </select>
                <button className={button} disabled={working} onClick={() => { setMessage(""); load(); }}>Обновить</button>
            </div>
            {message && <p role="status">{message}</p>}
            {error && <p role="alert" className="text-red-800">{error}</p>}
            {!page && !error && <p role="status">Загрузка…</p>}
            {page && !page.rows.length && <p>В этом списке пока нет записок.</p>}
            {page && !!page.rows.length && <>
                <div className="flex flex-wrap items-center gap-2 border-y py-2">
                    <label className="mr-2 inline-flex items-center gap-2">
                        <input type="checkbox" disabled={working || !selectable.length}
                            checked={!!selectable.length && selectable.length === selected.length}
                            onChange={event => setSelected(event.target.checked ? selectable.map(row => row.id) : [])} />
                        Выбрать на странице{selected.length ? ` (${selected.length})` : ""}
                    </label>
                    <button className={button} disabled={working || !selected.length} onClick={() => act("pdf")}>Скачать PDF</button>
                    <button className={button} disabled={working || !selectedPending.length}
                        onClick={() => act("read")}>Отметить прочитанными{selectedPending.length ? ` (${selectedPending.length})` : ""}</button>
                </div>
                {page.rows.map(row => {
                    const title = NOTE_KIND_BY_KEY[row.kind]?.label ?? row.kind;
                    return <article key={row.id} className="rounded border p-3">
                        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                            <label className="inline-flex items-center gap-2 font-bold">
                                <input type="checkbox" disabled={working || !row.groups.length} checked={selected.includes(row.id)}
                                    onChange={event => setSelected(ids => event.target.checked ? [...ids, row.id] : ids.filter(id => id !== row.id))}
                                    aria-label={`Выбрать записку «${title}» от ${date(row.createdAt)}`} />
                                {title}
                            </label>
                            <span className="text-sm text-slate-600">{date(row.createdAt)} (МСК) · имён {row.namesCount}</span>
                        </div>
                        <p className="mt-1 text-sm text-slate-600">
                            {row.readAt ? `Прочитана ${date(row.readAt)}${row.readByAdmin ? " · отметка администрации" : ""}`
                                : row.state === "expired" ? "Срок хранения имён истёк"
                                : row.groups.some(group => group.readAt) ? "Прочитана частично"
                                : row.startsAt ? "Назначена на службу"
                                : row.queueRequested ? "Ожидает назначения" : "Ожидает прочтения"}
                            {row.recipient && ` · ${row.recipient}`}
                            {row.startsAt && ` · служба ${date(row.startsAt)} (МСК)`}
                        </p>
                        {row.span && <p className="text-sm text-slate-600">Срок с {row.span.from} по {row.span.to}</p>}
                        {row.groups.map(group => <p key={group.phase} className="mt-1 break-words">
                            <strong>{NOTE_PHASE_LABELS[group.phase]}</strong>{group.readAt && !row.readAt && " (прочитано)"} · {group.names.join(", ")}
                        </p>)}
                        {row.readAt && !row.groups.length && <p className="text-sm text-slate-600">Имена удалены по сроку хранения.</p>}
                    </article>;
                })}
                <div className="flex flex-wrap items-center gap-3">
                    <button className={button} disabled={working || offset === 0}
                        onClick={() => load(status, Math.max(0, offset - ADMIN_NOTES_PAGE_SIZE))}>Назад</button>
                    <span>{offset + 1}–{offset + page.rows.length} из {page.total}</span>
                    <button className={button} disabled={working || offset + ADMIN_NOTES_PAGE_SIZE >= page.total}
                        onClick={() => load(status, offset + ADMIN_NOTES_PAGE_SIZE)}>Далее</button>
                </div>
            </>}
        </div>
    );
}
