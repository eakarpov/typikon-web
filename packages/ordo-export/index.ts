import { readFileSync } from "node:fs";
import { parsePackage } from "../../src/lib/ordoPackageReader";
import { applyView, displayOf, UKAZANIYA } from "../../src/lib/ordoView";
import { isResolveQuery, isResolveResult, RESOLVE_BATCH_SIZE } from "../../src/lib/ordoResolveProtocol";
import type { ResolveQuery, ResolveResult } from "../../src/lib/ordoResolveProtocol";
import type { OrdoStep, OrdoViewRules } from "../../src/lib/ordo";
import { renderRtf } from "./rtf";
import type { Paragraph, Run, Style } from "./rtf";

interface Options {
    view?: string;
    languages?: string[];
    services?: string[];
    online?: boolean;
    apiKey?: string;
    fetch?: typeof globalThis.fetch;
}

const registry: { rules: OrdoViewRules; languages: Record<string, string> } =
    JSON.parse(readFileSync(new URL("./registry.json", import.meta.url), "utf8"));
const { rules } = registry;
const own = Object.hasOwn;
type Candidate = {
    text?: string | null; absent?: string | null; address?: string; edition?: string;
    language?: string; basis?: string | null; cite?: string | null; book_label?: string;
    source_url?: string | null; license?: string | null; part?: string; cue?: string;
};
type Line = {
    original: Candidate; parallel: Candidate[]; style: Style; depth: number;
    prefix?: string; suffix?: string;
};
const absences: Record<string, string> = {
    rights: "Издание не разрешено к выдаче", omitted: "Текст не включён в пакет",
    external: "Текст Писания по внешнему адресу", unset: "Не задано настройкой",
    "not-collected": "Текст не найден в корпусе", unindexed: "Пакет не указывает, где взять текст",
    unavailable: "Провайдер не ответил", unsupported: "Провайдер не поддерживает этот адрес",
};
const label = (lang: string) => own(registry.languages, lang) ? registry.languages[lang] : lang;
const present = (row: Candidate) => !!row.text && !row.absent && !row.text.startsWith("‹текста нет:");
const run = (text: string, style: Style, language?: string): Run => ({ text, style, language });

function viewFor(requested: string | undefined, defaultView: unknown): string {
    function valid(value: unknown): value is string {
        if (typeof value !== "string") return false;
        if (value === UKAZANIYA || own(rules.views, value)) return true;
        if (!value.startsWith("role:")) return false;
        const role = value.slice(5);
        return own(rules.roleViews, own(rules.roleAliases, role) ? rules.roleAliases[role] : role);
    }
    if (requested !== undefined && !valid(requested)) throw new Error(`Неизвестная подача «${requested}»`);
    return requested ?? (valid(defaultView) ? defaultView : "full");
}

function readingOrder(steps: OrdoStep[], view: string, depth = 0): (Paragraph | Line)[] {
    const out: (Paragraph | Line)[] = [];
    const paragraph = (text: string, style: Style, depth: number) => out.push({ depth, runs: [run(text, style)] });
    for (const step of steps) {
        const display = step.display ?? displayOf(step, view, rules);
        if (display === "hidden") continue;
        const indent = depth + (typeof step.depth === "number" ? step.depth : 0);
        const style = display === "full" ? "body" : display;
        const notes = [
            step.voiced === "secret" ? "тайно" : "",
            step.repeat_count > 1 ? `×${step.repeat_count}` : "",
            step.poklon ? "с поклоном" : "", step.condition_text, step.count_hint,
        ].filter(Boolean).join(" · ");
        const heading = [step.label, step.psalm_ref].filter(Boolean).join(" · ");
        const items = step.items ?? [];
        for (const action of step.actions ?? []) {
            const edge = step.is_service_edge === "nachalo" ? "Прежде начала службы"
                : step.is_service_edge === "konets" ? "По окончании службы" : "";
            paragraph([edge, action.label, action.chapter && `Типикон, гл. ${action.chapter}`,
                action.by_cue && `по зачину «${action.by_cue}»`].filter(Boolean).join(" · "), "rubric", indent);
        }
        if (step.kind === "text" && !step.is_service_edge) {
            out.push({ original: { ...step, absent: step.body_absent }, parallel: [], style,
                depth: indent, prefix: step.speaker, suffix: notes });
        } else if (heading || notes) {
            paragraph([step.kind === "action" && step.speaker, heading, notes].filter(Boolean).join(" · "),
                step.kind === "include" ? "heading" : "rubric", indent);
        }
        const rule = step.rule?.citation || step.rule?.layer_label;
        if (rule) paragraph(rule, "source", indent);
        if (step.is_service_edge) continue;
        let canonLabel = "";
        for (const item of items) {
            if (item.is_ode_header) {
                canonLabel = "";
                paragraph([item.ode && `Песнь ${item.ode}`, item.biblical].filter(Boolean).join(" · "), "heading", indent + 1);
                continue;
            }
            if (item.canon_label && item.canon_label !== canonLabel) {
                canonLabel = item.canon_label;
                paragraph(canonLabel, "rubric", indent + 1);
            }
            if (item.is_canon_head) {
                const irmos = item.irmos_dvazhdy ? "ирмос поётся дважды"
                    : item.irmos_sung ? "ирмос поётся"
                    : item.bez_irmosov ? "без ирмосов" : "ирмос не поётся";
                paragraph([`Канон ${item.index ?? ""}`.trim(), item.book_label, item.tone && `глас ${item.tone}`,
                    irmos, !item.irmos_sung && item.irmos_ref && cue(item.irmos_ref),
                    item.katavasia_from && "с него катавасия"].filter(Boolean).join(" · "), "rubric", indent + 1);
                continue;
            }
            if (item.is_nested_step && item.step) {
                out.push(...readingOrder([item.step], view, indent + 1));
                continue;
            }
            const suffix = [item.repeat_count > 1 ? `×${item.repeat_count}` : "",
                item.poklon ? "с поклоном" : "", item.inline_rubric].filter(Boolean).join(" · ");
            const kind = item.is_irmos ? "Ирмос" : item.is_katavasia
                ? (item.is_pokryvayushchiy ? "Покрывающий ирмос" : "Катавасия")
                : item.is_pripev ? "Припев" : "";
            out.push({ original: item, parallel: item.parallel ?? [], style, depth: indent + 1,
                prefix: [item.performer?.label ?? (typeof item.performer === "string" ? item.performer : ""),
                    item.verse_label, kind, item.tone && `глас ${item.tone}`].filter(Boolean).join(" · "), suffix });
        }
        if (!items.length && ["position", "table", "otpust"].includes(step.kind)) {
            paragraph(step.needs?.length ? `Не задано: ${step.needs.join(", ")}` : "Пустое место",
                "missing", indent + 1);
        }
    }
    return out;
}

function requestFor(line: Line, row: Candidate, language?: string): ResolveQuery | undefined {
    if (present(row) || ["rights", "unset"].includes(row.absent ?? "")) return;
    if (!line.original.address) return;
    const biblical = line.original.address.startsWith("bible:");
    const query: ResolveQuery = {
        address: line.original.address,
        language: language || (biblical && row.language === "cu_gr" ? undefined : row.language || undefined),
        edition: biblical && row.edition === "scripture" ? undefined : row.edition || undefined,
        part: line.original.part || undefined,
        originalLanguage: line.original.language || undefined,
        originalEdition: line.original.edition || undefined,
    };
    return isResolveQuery(query) ? query : undefined;
}

async function hydrate(lines: Line[], languages: string[], opts: Options, diagnostics: string[]) {
    const pending = new Map<string, { query: ResolveQuery; rows: Candidate[] }>();
    for (const line of lines) {
        const rows = [line.original, ...line.parallel];
        const requested = languages.length ? languages : rows.map(row => row.language);
        for (const language of new Set(requested)) {
            const matches = rows.filter(row => row.language === language);
            if (matches.some(present)) continue;
            if (line.original.absent === "unset") continue;
            const row = matches[0] ?? { language, absent: "not-collected" };
            const query = requestFor(line, row, line.original.address?.startsWith("bible:")
                && !languages.length && row.language === "cu_gr" ? undefined : language);
            if (!query) continue;
            if (!matches.length) line.parallel.push(row);
            const key = JSON.stringify(query);
            if (!pending.has(key)) pending.set(key, { query, rows: [] });
            pending.get(key)!.rows.push(row);
        }
        if (languages.length && !languages.includes(line.original.language ?? "")) {
            const biblical = line.original.address?.startsWith("bible:");
            const query = requestFor(line, line.original, biblical && line.original.language === "cu_gr" ? "cu" : undefined);
            if (query) {
                const key = JSON.stringify(query);
                if (!pending.has(key)) pending.set(key, { query, rows: [] });
                pending.get(key)!.rows.push(line.original);
            }
        }
    }
    const entries = [...pending.values()];
    for (let offset = 0; offset < entries.length; offset += RESOLVE_BATCH_SIZE) {
        const batch = entries.slice(offset, offset + RESOLVE_BATCH_SIZE);
        let results: unknown[] = [];
        try {
            const response = await (opts.fetch ?? globalThis.fetch)("https://www.typikon.info/api/v2/ordo/resolve", {
                method: "POST", redirect: "error", signal: AbortSignal.timeout(25_000),
                headers: { "Content-Type": "application/json",
                    ...(opts.apiKey ? { Authorization: `Bearer ${opts.apiKey}` } : {}) },
                body: JSON.stringify({ queries: batch.map(entry => entry.query) }),
            });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const payload = await response.json();
            if (!Array.isArray(payload?.results)) throw new Error("неверный ответ");
            results = payload.results;
        } catch (error) {
            diagnostics.push(`Резолвер Typikon: ${error instanceof Error ? error.message : "запрос не выполнен"}.`);
        }
        for (const [i, entry] of batch.entries()) {
            const raw = results[i];
            const result: ResolveResult = isResolveResult(raw) ? raw : { status: "unavailable" };
            const matched = result.status === "ok"
                && (!entry.query.language || entry.query.language === result.language)
                && (!entry.query.edition || entry.query.edition === result.edition);
            for (const row of entry.rows) {
                if (matched && result.status === "ok") {
                    Object.assign(row, { text: result.text, absent: null, language: result.language,
                        edition: result.edition, basis: result.basis ?? row.basis,
                        cite: result.cite ?? row.cite, source_url: result.sourceUrl ?? row.source_url,
                        license: result.license });
                } else {
                    row.absent = result.status === "ok" ? "unavailable" : result.status;
                }
            }
        }
    }
}

function cue(text: string, language?: string): string {
    if (language === "ja" || language === "zh_wy") {
        const words = [...new Intl.Segmenter(language === "ja" ? "ja" : "zh", { granularity: "word" }).segment(text)];
        let count = 0;
        const next = words.find(word => word.isWordLike && ++count === 6);
        return next ? text.slice(0, next.index).trimEnd() + "…" : text;
    }
    const words = text.trim().split(/\s+/u);
    return words.slice(0, 5).join(" ") + (words.length > 5 ? "…" : "");
}

function formatLine(line: Line, languages: string[], counts: Map<string, number>, rights?: Record<string, { attribution?: string; license?: string }>): Paragraph[] {
    const { original, depth, style } = line;
    const rows = [original, ...line.parallel];
    const selected = languages.map(language => rows.find(row => row.language === language && present(row))
        ?? rows.find(row => row.language === language));
    const main = (languages.length ? selected.find(row => row && present(row)) : undefined) ?? original;
    const variants = languages.length ? selected.filter(row => row && row !== main) as Candidate[] : line.parallel;
    const render = (row: Candidate, primary: boolean): Paragraph => {
        const runs: Run[] = [];
        if (primary && line.prefix) runs.push(run(line.prefix + ": ", "speaker"));
        const missing = row.absent ?? (present(row) ? null : "unindexed");
        if (missing) {
            counts.set(missing, (counts.get(missing) ?? 0) + 1);
            const address = row.address ?? original.address;
            const message = absences[missing] ?? missing;
            if (missing === "unset" && row.text) runs.push(run(row.text + " ", "rubric", row.language));
            runs.push(run(`[${message}${address ? ` · ${address}` : ""}]`, "missing"));
        } else {
            const prefix = row.basis === "confirmed" || row.basis === "edition" ? "⇄ "
                : row.basis === "address" || row !== original ? "~ " : "";
            if (prefix) runs.push(run(prefix, "source"));
            const text = row.text!;
            const words = style === "cue" ? cue(text, row.language) : text.replaceAll("/", "\n");
            runs.push(run(words, style, row.language));
            if (row.basis === "address" || (row !== original && !row.basis)) {
                runs.push(run(" [совпадение адреса]", "source"));
            }
        }
        if (row.language) runs.push(run(` [${label(row.language)}]`, "source"));
        const editionRights = row.edition && rights && own(rights, row.edition) ? rights[row.edition] : undefined;
        const details = [row.cite || row.book_label, row.edition, row.source_url,
            editionRights?.attribution, row.license ?? editionRights?.license];
        const source = [...new Set(details.filter(Boolean))].join(" · ");
        if (source) runs.push(run(" · " + source, "source"));
        if (primary && line.suffix) runs.push(run(" · " + line.suffix, "rubric"));
        return { runs, depth: depth + (primary ? 0 : 1) };
    };
    const paragraphs = [render(main, true), ...variants.map(row => render(row, false))];
    for (const [i, language] of languages.entries()) {
        if (!selected[i] && (i === 0 || !present(main))) {
            counts.set("not-collected", (counts.get("not-collected") ?? 0) + 1);
        }
    }
    return paragraphs;
}

export async function convertOrdo(bytes: Uint8Array, opts: Options = {}) {
    if (bytes.length > 40 * 1024 * 1024) throw new Error("Файл Ordo превышает 40 МБ");
    const parsed = parsePackage(bytes, { bounded: true });
    const manifest = parsed.manifest;
    if (!manifest || manifest.format !== "posledovanie" || typeof manifest.spec_version !== "string") {
        throw new Error("Нет корректного манифеста Ordo");
    }
    if (!/^1\.\d+$/u.test(manifest.spec_version)) throw new Error(`Версия Ordo ${manifest.spec_version} не поддерживается`);
    if (!parsed.services.length) throw new Error("В пакете нет служб последования");
    const wanted = new Set(opts.services ?? []);
    for (const key of wanted) {
        if (!parsed.services.some(service => service.key === key)) throw new Error(`В пакете нет службы «${key}»`);
    }
    const view = viewFor(opts.view, manifest.default_view);
    const languages = [...new Set(opts.languages ?? [])];
    for (const lang of languages) {
        if (!/^[\w.-]{1,120}$/u.test(lang)) throw new Error(`Неверный код языка «${lang}»`);
    }
    const diagnostics = [...parsed.beda];
    const order: (Line | Paragraph)[] = [];
    if (manifest.gates === "none" || manifest.bodies_requested === "internal") {
        order.push({ runs: [run("Внутренний пакет. Для внутреннего использования.", "missing")] });
    }
    for (const service of parsed.services) {
        if (wanted.size && !wanted.has(service.key)) continue;
        const heading = [service.label ?? service.key, service.civil ?? manifest.scope?.date,
            service.partLabel, service.feastLabel].filter(Boolean).join(" · ");
        order.push({ runs: [run(heading, "heading")] });
        if (service.error || service.replacedBy || service.placementWhy) {
            const explanation = [service.error, service.replacedBy && `В составе: ${service.replacedBy}`,
                service.placementWhy].filter(Boolean).join(" · ");
            order.push({ runs: [run(explanation, "rubric")] });
        }
        if (view === UKAZANIYA) {
            if (!service.ukazaniya?.length) {
                const note = `${service.label ?? service.key}: богослужебных указаний в пакете нет.`;
                diagnostics.push(note);
                order.push({ runs: [run(note, "missing")] });
            }
            for (const p of service.ukazaniya ?? []) {
                if (p.kind === "head") order.push({ runs: [run(p.text, "heading")] });
                else order.push({ runs: p.runs.map(r => {
                    if (r.s === "rule") return run([r.label, r.note].filter(Boolean).join(" · "), "source");
                    const text = r.s === "cite" && r.href ? `${r.t} (${r.href})` : r.t;
                    return run(text, r.s === "b" ? "bold" : r.s === "miss" ? "missing"
                        : r.s === "cite" ? "source" : r.s === "sub" || p.plain ? "rubric" : "body");
                }) });
            }
        } else {
            order.push(...readingOrder(applyView(service.steps, view, rules), view));
        }
    }
    if (opts.online) await hydrate(order.filter(line => "original" in line), languages, opts, diagnostics);
    const counts = new Map<string, number>();
    const paragraphs = order.flatMap(item => "original" in item ? formatLine(item, languages, counts, parsed.rights) : [item]);
    if (counts.size) diagnostics.push("Пропуски: " + [...counts].map(([key, n]) => `${absences[key] ?? key} — ${n}`).join(", ") + ".");
    return { ...renderRtf(paragraphs), diagnostics };
}
