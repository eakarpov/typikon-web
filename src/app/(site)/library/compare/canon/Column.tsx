import type { CanonDetail, CanonLine } from "@/lib/canons";
import { MARKER_LABELS, UNIT_LABELS } from "@/utils/chantLabels";
import styles from "../compare.module.css";

export default function Column({
    canon,
    items,
    missing,
    label,
}: {
    canon: CanonDetail;
    items: CanonLine[];
    missing: boolean;
    label: string;
}) {
    return (
        <article>
            <span className={styles.mobileLang}>{label}</span>
            {!items.length && <small>{missing ? "В этой записи песни нет" : "Без соответствия"}</small>}
            {items.map((line) => (
                <div key={line.itemId}>
                    {(line.unit !== "troparion" || line.marker || line.repeat > 1 || line.borrowed) && (
                        <small>
                            {[
                                line.unit !== "troparion" &&
                                    (UNIT_LABELS[line.unit] ||
                                        (line.unit === "katavasia" ? "катавасия" : "песнопение")),
                                line.marker &&
                                    (MARKER_LABELS[line.marker] || (line.marker === "pripev" ? "припев" : "")),
                                line.repeat > 1 && "× " + line.repeat,
                                line.borrowed && "по ссылке",
                            ]
                                .filter(Boolean)
                                .join(" · ")}
                        </small>
                    )}
                    {line.reference || !line.text.trim() ? (
                        <p className={styles.meta}>Текст в корпусе недоступен</p>
                    ) : (
                        <p
                            className={styles.text}
                            dir="auto"
                            lang={canon.language.split("_")[0]}
                            data-script={canon.language === "cu" ? "church" : undefined}
                        >
                            {line.text}
                        </p>
                    )}
                </div>
            ))}
        </article>
    );
}
