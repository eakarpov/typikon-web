import { compareRelated, relatedHref } from "@/lib/relatedCanons";
import { languageLabel, type Params } from "@/lib/irmoi";
import { historyHref } from "@/lib/textHistory";
import { csFontVariables, myFont } from "@/utils/font";
import Column from "../canon/Column";
import Controls from "../canon/Controls";
import styles from "../compare.module.css";
import local from "./related.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Родственные каноны по ирмосам", robots: { index: false } };
const states = {
    same: "Ирмосы совпадают",
    different: "Ирмосы различаются",
    unknown: "Недостаточно данных",
    absent: "Песнь есть только в одной записи",
};
export default function Page({ searchParams: p }: { searchParams: Params }) {
    const { canon, to, dataset } = p;
    const data =
        typeof canon === "string" && typeof to === "string" && typeof dataset === "string"
            ? compareRelated(canon, to, dataset)
            : null;
    if (!data)
        return (
            <section className={styles.page}>
                <a href="/canons">← К поиску канонов</a>
                <h1>Сравнение недоступно</h1>
                <p>Эту пару не удалось подтвердить в текущей версии базы. Выберите канон заново.</p>
            </section>
        );
    const { source, target, match, choices, odes, sourceLabel } = data;
    const context: Record<string, string> = {},
        query = new URLSearchParams();
    for (const [k, v] of Object.entries(p))
        if (k.startsWith("back.") && typeof v === "string") {
            context[k.slice(5)] = v;
            query.set(k, v);
        }
    const back = historyHref("canon", source.id, context) + "#related";
    const labels = [sourceLabel, match.label];
    return (
        <section className={`${styles.page} ${styles.canon} ${myFont.variable} ${csFontVariables}`}>
            <Controls label="К истории" back={back}>
                <h1>Родственные каноны</h1>
                <p className={styles.meta}>{languageLabel(source.language)} · По общим ирмосам</p>
                <div className={styles.versions}>
                    {[source, target].map((c, i) => (
                        <div key={c.id}>
                            <small>{i === 0 ? "Исходный канон" : "Для сравнения"}</small>
                            <a href={"/canons/" + encodeURIComponent(c.id)}>{labels[i]}&nbsp;→</a>
                        </div>
                    ))}
                </div>
                {choices.length > 1 && (
                    <details className={local.choices}>
                        <summary>Выбрать другой канон ({choices.length - 1})</summary>
                        <ul>
                            {choices
                                .filter((v) => v.id !== target.id)
                                .map((v, i) => (
                                    <li key={v.id}>
                                        <a href={relatedHref(source.id, v.id, query)}>
                                            {i + 1}. {v.label}&nbsp;→
                                        </a>
                                        <small>Общие ирмосы в песнях {v.shared.join(", ")}</small>
                                    </li>
                                ))}
                        </ul>
                    </details>
                )}
                <nav aria-label="Сопоставление по песням" id="songs" className={local.matrix}>
                    <strong>
                        Ирмосы совпадают в {match.shared.length} песнях из {odes.length}
                    </strong>
                    {(["same", "different", "unknown", "absent"] as const).map((status) => {
                        const group = odes.filter((o) => o.status === status);
                        return (
                            group.length > 0 && (
                                <div key={status} className={local.group}>
                                    {group.length !== odes.length && (
                                        <span>{status === "same" ? "Совпадают" : states[status]}</span>
                                    )}
                                    <div>
                                        {group.map(({ n }) => (
                                            <a
                                                key={n}
                                                href={"#ode-" + n}
                                                aria-label={`Песнь ${n} · ${states[status]}`}
                                            >
                                                {n}
                                            </a>
                                        ))}
                                    </div>
                                </div>
                            )
                        );
                    })}
                </nav>
                <p className={styles.meta}>
                    Песни сопоставлены по номеру. Тропари идут в порядке каждой книги.{" "}
                    {(!source.tone || !target.tone) && "Сверить глас по обеим записям не удалось."}
                </p>
                <details className={local.help}>
                    <summary>Как подобраны каноны</summary>
                    <p>
                        В пяти или более песнях дословно совпадают все ирмосы в том же порядке и на одном языке.
                        Краткие и неполные записи не засчитываем. Если известны оба гласа, они должны совпадать.
                    </p>
                    <p>
                        Исключаем вероятные повторы одного канона, когда совпадает не менее 80 % разных тропарей
                        меньшего текста. Общие ирмосы сами по себе не устанавливают авторство или заимствование.
                    </p>
                </details>
                {odes.map(({ n, left, right, status }) => (
                    <section className={styles.ode} key={n} id={"ode-" + n}>
                        <div className={styles.top}>
                            <h2>Песнь {n}</h2>
                            <a href="#songs">К песням ↑</a>
                        </div>
                        <small>{states[status]}</small>
                        <div className={styles.languages}>
                            <span>Исходный канон</span>
                            <span>Для сравнения</span>
                        </div>
                        <div className={styles.row}>
                            <Column
                                canon={source}
                                items={left ? [...left.irmos, ...left.troparia] : []}
                                label="Исходный канон"
                                missing={!left}
                            />
                            <Column
                                canon={target}
                                items={right ? [...right.irmos, ...right.troparia] : []}
                                label="Для сравнения"
                                missing={!right}
                            />
                        </div>
                    </section>
                ))}
            </Controls>
        </section>
    );
}
