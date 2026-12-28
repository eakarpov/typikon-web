import { canonOptions, compareCanons } from "@/lib/canonComparison";
import type { CanonDetail, CanonLine } from "@/lib/canons";
import { historyHref } from "@/lib/textHistory";
import { bookLanguageLabel } from "@/utils/bookLanguages";
import { CANON_ROLE_LABELS, MARKER_LABELS, SERVICE_LABELS, UNIT_LABELS } from "@/utils/chantLabels";
import { csFontVariables, myFont } from "@/utils/font";
import styles from "../compare.module.css";
import Controls, { Picker } from "./Controls";

export const dynamic = "force-dynamic";
export const metadata = { title: "Сравнение канонов", robots: { index: false } };
const names: Record<string, string> = {
    cu_gr: "Церковнославянский",
    cu: "Церковнославянский",
    grc: "Греческий",
    ja: "Японский",
    ka: "Грузинский",
};
function name(code: string) {
    const label = bookLanguageLabel(code);
    return names[code] || label.charAt(0).toUpperCase() + label.slice(1);
}
function Column({ canon, items, missing }: { canon: CanonDetail; items: CanonLine[]; missing: boolean }) {
    return (
        <article>
            <span className={styles.mobileLang}>{name(canon.language)}</span>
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

type Params = Record<string, string | undefined>;
export default function Page({ searchParams: p }: { searchParams: Params }) {
    const { canon, to, dataset, pair } = p;
    const context: Params = {};
    for (const [k, v] of Object.entries(p))
        if (k.startsWith("back.") && typeof v === "string") context[k.slice(5)] = v;
    const data =
        typeof canon === "string" && typeof to === "string" && typeof dataset === "string"
            ? compareCanons(canon, to, dataset)
            : null;
    const fromPair = typeof pair === "string" && pair.length > 0 && pair.length <= 8000;
    const back = fromPair
        ? "/library/compare?" + new URLSearchParams(pair)
        : historyHref("canon", canon || "", context) + "#compare";
    if (!data)
        return (
            <section className={styles.page}>
                <h1>Сравнение недоступно</h1>
                <p>Не удалось проверить эту версию канона. Выберите канон заново.</p>
                <a href="/canons">← К поиску канонов</a>
            </section>
        );
    const { source, target, options, option, odes } = data;
    const aligned = odes.flatMap((o) => o.rows).filter((r) => r.paired).length;
    const shared = odes.filter(
        (o) => o.rows.some((r) => r.left.length) && o.rows.some((r) => r.right.length),
    ).length;
    const edition = target && canonOptions(target.id).find((o) => o.id === source.id)?.edition;
    return (
        <section className={`${styles.page} ${styles.canon} ${myFont.variable} ${csFontVariables}`}>
            <Controls label={fromPair ? "К сравнению песнопений" : "К истории"} back={back}>
                <h1>Сравнение канонов</h1>
                <div className={styles.meta}>
                    {[
                        source.memory,
                        SERVICE_LABELS[source.service] || source.service,
                        source.role && CANON_ROLE_LABELS[source.role],
                        source.tone && "глас канона " + source.tone,
                    ]
                        .filter(Boolean)
                        .join(" · ")}
                </div>
                <div className={styles.versions}>
                    <div>
                        <a href={"/canons/" + encodeURIComponent(source.id)}>{name(source.language)} →</a>
                        <small>{edition || (source.language === "cu_gr" ? "Гражданский шрифт" : "")}</small>
                    </div>
                    <div>
                        <Picker value={target?.id || ""}>
                            {!target && (
                                <option value="" disabled>
                                    Выберите текст
                                </option>
                            )}
                            {[true, false].map((direct) => {
                                const group = options.filter((o) => !!o.direct === direct);
                                return group.length ? (
                                    <optgroup
                                        key={String(direct)}
                                        label={direct ? "По прямым связям" : "По месту службы"}
                                    >
                                        {group.map((o) => (
                                            <option key={o.id} value={o.id}>
                                                {name(o.language)}
                                                {o.language === "en" && o.edition
                                                    ? " · " +
                                                      o.edition
                                                          .replace(
                                                              /^AGES ALWB, (?:Fr\. Seraphim |Archimandrite Ephrem )?/,
                                                              "",
                                                          )
                                                          .trim()
                                                    : ""}
                                            </option>
                                        ))}
                                    </optgroup>
                                ) : null;
                            })}
                        </Picker>
                        {target && (
                            <small>
                                <a href={"/canons/" + encodeURIComponent(target.id)}>
                                    {option?.edition || "Читать канон"} →
                                </a>
                            </small>
                        )}
                    </div>
                </div>
                {!target ? (
                    <>
                        <p className={styles.note}>Выбранная версия недоступна. Выберите другой текст.</p>
                        {source.odesList.map((o) => (
                            <section key={o.ode} id={"ode-" + o.ode} className={styles.ode}>
                                <h2>Песнь {o.ode}</h2>
                                <Column canon={source} items={[...o.irmos, ...o.troparia]} missing={false} />
                            </section>
                        ))}
                    </>
                ) : (
                    <>
                        <div className={styles.note}>
                            <strong>{option?.direct ? "Прямые связи текстов." : "То же место службы."}</strong>{" "}
                            {option?.direct
                                ? "Выровнены только подтверждённые пары (" +
                                  aligned +
                                  "). Остальные тексты приведены в порядке издания."
                                : "Песни сопоставлены по номеру. Соответствие отдельных тропарей не подтверждено."}
                            <div>
                                Песен в обеих записях — {shared} из {odes.length}.
                            </div>
                        </div>
                        <nav id="songs" aria-label="Песни канона" className={styles.songs}>
                            Песни{" "}
                            {odes.map((o) => (
                                <a key={o.n} href={"#ode-" + o.n}>
                                    {o.n}
                                </a>
                            ))}
                        </nav>
                        {odes.map(({ n, rows }) => {
                            const noLeft = rows.every((r) => !r.left.length),
                                noRight = rows.every((r) => !r.right.length);
                            return (
                                <section className={styles.ode} key={n} id={"ode-" + n}>
                                    <div className={styles.top}>
                                        <h2>Песнь {n}</h2>
                                        <a href="#songs">К песням ↑</a>
                                    </div>
                                    {!option?.direct && !noLeft && !noRight && (
                                        <small>По номеру песни · без сверки тропарей</small>
                                    )}
                                    <div className={styles.languages}>
                                        <span>{name(source.language)}</span>
                                        <span>{name(target.language)}</span>
                                    </div>
                                    {rows.map((r, i) => (
                                        <div key={i} className={styles.row}>
                                            {!r.paired &&
                                            option?.direct &&
                                            r.left.length > 0 &&
                                            r.right.length > 0 ? (
                                                <small className={styles.unpaired}>
                                                    Без попарного сопоставления
                                                </small>
                                            ) : null}
                                            <Column canon={source} items={r.left} missing={noLeft} />
                                            <Column canon={target} items={r.right} missing={noRight} />
                                        </div>
                                    ))}
                                </section>
                            );
                        })}
                    </>
                )}
            </Controls>
        </section>
    );
}
