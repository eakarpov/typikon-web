"use client";
import { useSearchParams } from "next/navigation";
import { editQuery } from "@/lib/webQuery";
import { useState } from "react";
import type { Versions, Version } from "@/lib/textVariants";
import { differences, exact, slavonic, hasStress, type Piece } from "@/lib/variantText";
import styles from "../compare.module.css";
import local from "./variants.module.css";

const kinds = { words: "Различия в словах", spelling: "Различия в написании", marks: "Знаки и ударения" };
export default function Variants({
    data: { language, source, choices },
    isIrmos,
}: {
    data: Versions;
    isIrmos: boolean;
}) {
    const [ignore, set] = useState(exact);
    const params = useSearchParams();
    const to = params?.get("to") ?? choices[0].id;
    const selected = choices.find((v) => v.id === to);
    const diff = selected && differences(source.text, selected.text, language, ignore);
    function article(v: Version, title: string, parts: Piece[]) {
        return (
            <article>
                <a href={v.href}>{title} →</a>
                <p
                    className={styles.text}
                    style={{ fontSize: "calc(var(--reading-base) + var(--canon-size))" }}
                    data-script={language === "cu" ? "church" : undefined}
                    dir="auto"
                    lang={language.split("_")[0]}
                >
                    {parts.map(({ value, changed }, i) =>
                        changed ? (
                            <mark className={local.change} key={i}>
                                {value}
                            </mark>
                        ) : (
                            value
                        ),
                    )}
                </p>
                <small>{v.label}</small>
                {v.edition && <small>{v.edition}</small>}
            </article>
        );
    }
    return (
        <>
            <select
                className="mt-4 w-full"
                aria-label="С чем сравнить"
                value={selected?.id ?? ""}
                onChange={(e) => editQuery((q) => q.set("to", e.target.value), true)}
            >
                {!selected && (
                    <option disabled value="">
                        Выберите другой вариант
                    </option>
                )}
                {choices.map((v, i) => (
                    <option key={v.id} value={v.id}>
                        {i + 1} · {kinds[v.kind]} · {v.edition ? v.edition + " · " : ""}
                        {v.label}
                    </option>
                ))}
            </select>
            {!selected || !diff ? (
                <p role="status">Запрошенная пара не найдена. Выберите другой вариант.</p>
            ) : (
                <>
                    <fieldset className={local.options}>
                        <legend>Не учитывать при сравнении</legend>
                        {(["punctuation", "stress", "spelling"] as const).map((k) =>
                            k === "stress" && !hasStress(language) ? null : (
                                <label key={k}>
                                    <input
                                        type="checkbox"
                                        checked={ignore[k]}
                                        onChange={(e) => set({ ...ignore, [k]: e.target.checked })}
                                    />
                                    {k === "punctuation"
                                        ? "Знаки препинания"
                                        : k === "stress"
                                          ? "Ударения"
                                          : slavonic(language)
                                            ? "Регистр и старое написание"
                                            : "Регистр"}
                                </label>
                            ),
                        )}
                    </fieldset>
                    <p role="status" className={styles.meta}>
                        {diff.changed ? "Различия подчёркнуты." : "С этими настройками различий нет."}{" "}
                        {selected.kind === "words"
                            ? "Пара подобрана автоматически. Проверьте совпадение по контексту."
                            : ""}
                    </p>
                    <div className={styles.pair}>
                        {article(source, "Исходная запись", diff.left)}
                        {article(selected, "Вариант " + (choices.indexOf(selected) + 1), diff.right)}
                    </div>
                </>
            )}
            <details>
                <summary>Как подобраны варианты</summary>
                <p>
                    Подбор автоматический. Сверяем текст целиком на одном языке. Пробелы между словами и переносы
                    строк не выделяем. При различиях в словах дополнительно проверяем начало, конец, глас и{" "}
                    {isIrmos ? "номер песни" : "память"}. Сходство само по себе не устанавливает происхождение и
                    старшинство редакций.
                </p>
            </details>
        </>
    );
}
