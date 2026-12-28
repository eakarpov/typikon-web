"use client";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { editQuery } from "@/lib/webQuery";
import type { Basis, Choice, Comparison, Witness } from "@/lib/textComparison";
import styles from "./compare.module.css";

const evidence: Record<Basis, [string, string, string]> = {
    address: [
        "То же место службы",
        "Перевод не подтверждён.",
        "Совпадают день, часть службы и положение песнопения в группе или песни канона. В разных изданиях здесь могут стоять разные тексты.",
    ],
    edition: [
        "Перевод по изданию",
        "Издатель связал эти тексты.",
        "Один и тот же текст может иметь несколько переводов на одном языке. В списке они указаны по изданиям.",
    ],
    confirmed: [
        "Перевод подтверждён",
        "В корпусе есть прямая связь между текстами.",
        "Совпадения только по месту в службе отмечены отдельно.",
    ],
};

function Reading({ item, size, children }: { item: Witness; size: number; children?: React.ReactNode }) {
    return (
        <article>
            <div className={styles.head}>{children || item.name}</div>
            <small>{item.label}</small>
            <p
                className={styles.text}
                style={{ fontSize: `calc(var(--reading-base) + ${size}px)` }}
                lang={item.lang}
                data-script={item.script}
                dir="auto"
            >
                {item.text}
            </p>
            <div className={styles.links}>
                {item.book && <a href={item.book}>Открыть в книге →</a>}
                <a href={item.record}>{item.book ? "Запись в БД" : "Песнопение"} →</a>
            </div>
        </article>
    );
}

export default function Compare({ data, history }: { data: Comparison; history: boolean }) {
    const params = useSearchParams();
    const [size, setSize] = useState(0);
    const { source, choices } = data;
    const target = params?.get("to");
    const peer = choices.find((t) => t.id === target);
    const note = peer && evidence[peer.basis];
    const back = data.back + (peer ? "#" + encodeURIComponent(peer.anchor) : "");
    function option(t: Choice) {
        const shared = choices.some((u) => u.id !== t.id && u.name === t.name);
        const edition = t.label.replace(/^AGES ALWB, (?:Fr\. |Archimandrite )?/, "");
        return (
            <option key={t.id} value={t.id}>
                {t.name}
                {shared ? " · " + (edition || "Вариант " + (choices.indexOf(t) + 1)) : ""}
            </option>
        );
    }
    const picker = choices.length > 0 && (
        <select
            aria-label="С чем сравнить"
            value={peer?.id || ""}
            onChange={(e) => editQuery((q) => q.set("to", e.target.value), true)}
        >
            {!peer && (
                <option value="" disabled>
                    Выберите текст
                </option>
            )}
            {(["edition", "confirmed", "address"] as const).map((b) => {
                const group = choices.filter((t) => t.basis === b);
                return group.length ? (
                    <optgroup key={b} label={evidence[b][0]}>
                        {group.map(option)}
                    </optgroup>
                ) : null;
            })}
        </select>
    );
    return (
        <>
            <div className={styles.top}>
                <a href={back}>{history ? "← К истории" : "← К записи"}</a>
                <div>
                    <button
                        aria-label="Уменьшить шрифт"
                        disabled={size <= -4}
                        onClick={() => setSize((s) => s - 2)}
                    >
                        А−
                    </button>
                    <button
                        aria-label="Увеличить шрифт"
                        disabled={size >= 10}
                        onClick={() => setSize((s) => s + 2)}
                    >
                        А+
                    </button>
                </div>
            </div>
            <h1>{data.title}</h1>
            <div className={styles.meta}>{data.context}</div>
            <div className={styles.note} role="status">
                {note ? (
                    <>
                        <strong>{note[0]}.</strong> {note[1]}
                    </>
                ) : !choices.length ? (
                    "Для этой записи пока нет доступных сопоставлений."
                ) : target ? (
                    "Выбранная версия недоступна. Выберите другой текст."
                ) : (
                    "Выберите текст для сравнения."
                )}
            </div>
            <div className={styles.pair}>
                <div className={styles.picker}>{picker}</div>
                <Reading item={source} size={size} />
                {peer && (
                    <Reading item={peer} size={size}>
                        <span className={styles.peerName}>{peer.name}</span>
                    </Reading>
                )}
            </div>
            {peer?.canon && (
                <div className={styles.links} style={{ marginTop: 24 }}>
                    <a
                        href={peer.canon.replace(
                            "#",
                            "&pair=" + encodeURIComponent(params?.toString() || "") + "#",
                        )}
                    >
                        Сравнить каноны целиком →
                    </a>
                </div>
            )}
            {note && (
                <details>
                    <summary>Как связаны эти тексты?</summary>
                    <p>{note[2]} Строки внутри песнопения не выровнены.</p>
                </details>
            )}
        </>
    );
}
