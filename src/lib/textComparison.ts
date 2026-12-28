import { bookLanguageLabel } from "@/utils/bookLanguages";
import { BOOK_LABELS, SERVICE_LABELS, UNIT_LABELS } from "@/utils/chantLabels";
import { recordAnchor, recordIdentity } from "./comparisonLinks";
import type { chantHistory } from "./hymnHistory";

export type Basis = "edition" | "confirmed" | "address";
export type Witness = {
    lang: string;
    name: string;
    label: string;
    text: string;
    record: string;
    book?: string;
    script?: string;
};
export type Choice = Witness & { id: string; canon?: string; basis: Basis; anchor: string };
export type Comparison = {
    title: string;
    context: string;
    back: string;
    source: Witness;
    choices: Choice[];
};
const names: Record<string, string> = {
    cu_gr: "Церковнославянский",
    cu: "Церковнославянский",
    grc: "Греческий",
    ka: "Грузинский",
    ja: "Японский",
};
const scripts: Record<string, string> = {
    Geok: "Хуцури",
    Geor: "Мхедрули",
    church: "Церковная графика",
    civil: "Гражданский шрифт",
};
function uppercase(s: string) {
    return s.charAt(0).toUpperCase() + s.slice(1);
}
function language(code: string, label?: string | null, script = "") {
    return {
        lang: code.split("_")[0],
        name: names[code] || uppercase(bookLanguageLabel(code)),
        script,
        label: [label, scripts[script] || (code === "cu_gr" ? "Гражданский шрифт" : "")]
            .filter(Boolean)
            .join(" · "),
    };
}
function heading(
    unit: string,
    memory: string,
    service: string,
    kind: string | null,
    ode: number | null,
    resurrection: boolean,
) {
    const part =
        kind === "vespers-small"
            ? "Малая вечерня"
            : kind === "vespers-great"
              ? "Великая вечерня"
              : uppercase(SERVICE_LABELS[service] || service);
    return {
        title:
            unit === "troparion" && ode
                ? resurrection
                    ? "Тропарь воскресного канона"
                    : "Тропарь канона"
                : uppercase(UNIT_LABELS[unit] || "Песнопение"),
        context: [memory, part, ode && "Песнь " + ode].filter(Boolean).join(" · "),
    };
}

export function historyPair(
    data: NonNullable<ReturnType<typeof chantHistory>>,
    dataset: string,
    back: string,
): Comparison {
    const { chant: c, translations } = data;
    const record = (id: number) => "/chants/" + id + "?dataset=" + encodeURIComponent(dataset);
    return {
        ...heading(
            c.unit,
            c.memory || BOOK_LABELS[c.book || ""] || "",
            c.service,
            c.kind,
            c.ode,
            c.role === "voskresny",
        ),
        back,
        source: { ...language(c.language, c.edition), text: c.text, record: record(c.id) },
        choices: translations.map((t) => ({
            ...language(t.language, t.edition),
            text: t.text,
            record: record(t.id),
            id: String(t.id),
            basis: t.method === "edition" ? "edition" : "confirmed",
            anchor: "translation-" + t.id,
        })),
    };
}

function object(value: unknown): value is Record<string, unknown> {
    return !!value && typeof value === "object" && !Array.isArray(value);
}
function str(value: unknown) {
    return typeof value === "string" ? value : "";
}

// Accept only links belonging to this verified record, edition and writing system.
function pointer(row: Record<string, unknown>, block?: string) {
    const sources = row.sources;
    if (!Array.isArray(sources)) return null;
    const s = block ? sources.find((v) => v?.block_id === block) : sources[0];
    if (!object(s) || !s.block_id || !str(s.book_url) || !str(s.record_url)) return null;
    const record = str(s.record_url),
        book = str(s.book_url);
    const target = recordIdentity(record);
    if (!target || target.key !== s.record_key || !book.startsWith("/library/" + target.alias + "?")) return null;
    const url = new URL(book, "https://library.invalid");
    if (
        url.searchParams.get("anchor") !== s.block_id ||
        url.searchParams.get("version") !== target.version ||
        (url.searchParams.get("script") || "") !== target.script
    )
        return null;
    return { target, record, book };
}

export function bookPair(value: unknown, alias: string, query: string): Comparison | null {
    const params = new URLSearchParams(query);
    if (!object(value) || value.alias !== alias || !object(value.record) || !Array.isArray(value.parallel))
        return null;
    const row = value.record,
        key = params.get("key"),
        script = str(value.script);
    const link = pointer(value, params.get("block") || undefined);
    if (
        !link ||
        link.target.alias !== alias ||
        !key ||
        key !== row.record_key ||
        key !== link.target.key ||
        !params.get("version") ||
        params.get("version") !== value.version ||
        link.target.version !== value.version ||
        script !== link.target.script ||
        (params.has("script") && params.get("script") !== script) ||
        !str(row.language) ||
        !str(value.display_text).trim()
    )
        return null;
    const choices: Choice[] = [];
    for (const t of value.parallel) {
        if (!object(t) || !str(t.language) || t.language === row.language || !str(t.display_text).trim()) continue;
        const dest = pointer(t);
        if (
            !dest ||
            t.record_url !== dest.record ||
            dest.target.key !== t.record_key ||
            str(t.script) !== dest.target.script
        )
            continue;
        const basis = t.basis;
        if (basis !== "edition" && basis !== "confirmed" && basis !== "address") continue;
        if (choices.some((c) => c.id === dest.record)) continue;
        choices.push({
            ...language(str(t.language), str(t.book_label), str(t.script)),
            text: str(t.display_text),
            basis,
            id: dest.record,
            record: dest.record,
            book: dest.book,
            anchor: recordAnchor(dest.target.key),
        });
    }
    const canon = str(row.canon_id);
    return {
        ...heading(
            str(row.content_unit),
            str(row.memory_label) || "Октоих",
            str(row.service),
            str(row.service_kind),
            typeof row.ode === "number" ? row.ode : null,
            row.role === "voskresny" || /-voskresny(-|$)/.test(canon),
        ),
        source: {
            ...language(str(row.language), null, script),
            text: str(value.display_text),
            book: link.book,
            record: link.record,
        },
        choices,
        back: "/library/" + alias + "/records?" + query,
    };
}
