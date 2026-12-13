"use client";

import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { ParallelReader } from "@znamenica/parallel-reader";
import type { ReaderColumn, ReaderMessages, ReaderRow } from "@znamenica/parallel-reader";
import { bibleReaderReferences } from "./readerReferences";
import { verseSelection } from "./verseSelection";

const messages: ReaderMessages = {
    empty: "В выбранных изданиях этой главы нет.",
    select: "Выбрать стихи",
    finish: "Завершить выбор",
    clear: "Снять выделение",
    copyText: "Копировать текст",
    copyReferences: "Копировать ссылки",
    copyAddresses: "Копировать адреса",
    copied: "Скопировано.",
    manualCopy: "Скопируйте текст из поля ниже.",
    clipboardText: "Текст для копирования",
    passage: "Стих",
    selectColumn: (column) => `Выбрать все стихи: ${column}`,
    selectCell: (column, row) => `Выбрать стих ${row}: ${column}`,
    selected: (count) => `Выбрано: ${count}`,
};

export default function BibleReader({ bookId, chapter, base, columns, rows, rowNotes, label, queryHighlight }: {
    bookId: string;
    chapter: number;
    base: string | null;
    columns: readonly ReaderColumn[];
    rows: readonly ReaderRow[];
    rowNotes: Readonly<Record<string, ReactNode>>;
    label: string;
    queryHighlight?: string;
}) {
    const root = useRef<HTMLDivElement>(null);
    const [highlighted, setHighlighted] = useState<readonly string[]>([]);

    // A Next.js query update can replace the URL without firing a history event.
    useEffect(() => {
        let frame: number | undefined;
        const apply = () => {
            if (frame !== undefined) cancelAnimationFrame(frame);
            const selection = verseSelection(window.location.search, window.location.hash);
            const matching = selection ? rows.filter(({ anchor }) => {
                const number = Number(anchor);
                return number >= selection.first && number <= selection.last;
            }) : [];
            setHighlighted(matching.map(({ id }) => id));
            if (matching.length) {
                frame = requestAnimationFrame(() => {
                    const target = document.getElementById(`v${matching[0].anchor}`);
                    if (target && root.current?.contains(target)) target.scrollIntoView({ block: "start" });
                });
            }
        };
        apply();
        window.addEventListener("hashchange", apply);
        window.addEventListener("popstate", apply);
        return () => {
            if (frame !== undefined) cancelAnimationFrame(frame);
            window.removeEventListener("hashchange", apply);
            window.removeEventListener("popstate", apply);
        };
    }, [queryHighlight, rows]);

    return <div ref={root}>
        <ParallelReader bookId={bookId} sectionId={JSON.stringify([chapter, base])}
            columns={columns} rows={rows} rowNotes={rowNotes} label={label}
            anchorPrefix="v" messages={messages} highlightedRowIds={highlighted}
            className="[--parallel-reader-number-color:theme(colors.red.600)]"
            getReferences={(request) => bibleReaderReferences({
                bookId, chapter, base, editionIds: columns.map(({ id }) => id),
            }, request)} />
    </div>;
}
