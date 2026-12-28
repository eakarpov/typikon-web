import { attachCanonLinks, canonHref, canonOptions } from "@/lib/canonComparison";
import { notFound } from "next/navigation";
import { FULL_BOOK_ALIASES, fullBookQuery, type BookSearch } from "@/lib/fullBooks";
import { BookResponseError, readBookRecord } from "@/lib/fullBookData";
import { chantHistory } from "@/lib/hymnHistory";
import { rulesDb } from "@/lib/rulesDb";
import { bookPair, historyPair, type Witness } from "@/lib/textComparison";
import { historyHref } from "@/lib/textHistory";
import { csFontVariables, myFont } from "@/utils/font";
import Compare from "./Compare";
import styles from "./compare.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Сравнение песнопений", robots: { index: false } };

// Only the Greek AGES edition has a known correspondence to a full book in this corpus.
async function attachGreekBook(item: Witness, id: number) {
    if (item.lang !== "grc") return;
    const db = rulesDb();
    if (!db?.prepare("SELECT 1 FROM sqlite_master WHERE name='library_content_links'").get()) return;
    const matches = db
        .prepare(
            `
        SELECT DISTINCT book_version AS version, record_key AS key, block_id AS block
        FROM library_content_links WHERE edition_id='octoechos-grc-ages' AND item_id=? LIMIT 2
    `,
        )
        .all(id) as { version: string; key: string; block: string }[];
    if (matches.length !== 1) return;
    const query = new URLSearchParams(matches[0]).toString();
    const alias = "octoechos-grc";
    try {
        const response = await readBookRecord(alias, query, AbortSignal.timeout(4000));
        const source = bookPair(response, alias, query)?.source;
        if (source && source.lang === item.lang && source.text === item.text) {
            item.record = source.record;
            item.book = source.book;
        }
    } catch {
        // A missing or offline book must not prevent comparing the two local texts.
    }
}

export default async function Page({ searchParams }: { searchParams: BookSearch }) {
    const { alias, chant, dataset } = searchParams;
    let data;
    let unavailable = false;
    const history = typeof chant === "string";
    if (history && !alias && /^\d+$/.test(chant) && typeof dataset === "string") {
        const result = chantHistory(Number(chant), dataset);
        if (result) {
            const context: Record<string, string> = {};
            for (const [k, v] of Object.entries(searchParams)) {
                if (k.startsWith("back.") && typeof v === "string") context[k.slice(5)] = v;
            }
            data = historyPair(result, dataset, historyHref("chant", chant, context, dataset));
            if (result.chant.canonId && result.chant.ode) {
                const id = result.chant.canonId;
                const options = canonOptions(id);
                for (const [i, t] of result.translations.entries()) {
                    if (
                        t.ode === result.chant.ode &&
                        t.canonId &&
                        options.some((o) => o.id === t.canonId && o.direct)
                    ) {
                        data.choices[i].canon = canonHref(id, t.canonId) + "#ode-" + t.ode;
                    }
                }
            }
            await Promise.all([
                attachGreekBook(data.source, result.chant.id),
                ...data.choices.map((item) => attachGreekBook(item, Number(item.id))),
            ]);
        }
    } else if (
        !chant &&
        typeof alias === "string" &&
        FULL_BOOK_ALIASES.has(alias) &&
        typeof searchParams.key === "string" &&
        typeof searchParams.version === "string"
    ) {
        const query = fullBookQuery(searchParams);
        if (query.length > 3000) notFound();
        try {
            data = bookPair(await readBookRecord(alias, query), alias, query);
        } catch (error) {
            unavailable = !(error instanceof BookResponseError && error.status === 404);
        }
        if (data) attachCanonLinks(data);
    } else notFound();
    return (
        <section className={`${styles.page} ${myFont.variable} ${csFontVariables}`}>
            {data ? (
                <Compare data={data} history={history} />
            ) : (
                <>
                    <h1>Сравнение недоступно</h1>
                    <p>
                        {unavailable
                            ? "Служба чтения не отвечает. Попробуйте обновить страницу позже."
                            : "Не удалось проверить эту версию записи. Откройте песнопение заново."}
                    </p>
                    {history ? (
                        <a href="/chants">← К поиску песнопений</a>
                    ) : (
                        <a href={"/library/" + alias}>← К полной книге</a>
                    )}
                </>
            )}
        </section>
    );
}
