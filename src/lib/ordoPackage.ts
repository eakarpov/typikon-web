import {fetchOrdo} from "./ordoTransport";
// Серверное чтение пакета `.ordo` — формата обмена последованием
// (typikon-rules, spec/package.md). Просмотрщик /posledovanie читает службу
// отсюда, а не из JSON-ручки /sutki: пакет и есть внешний формат, и читая
// его, сайт ест свой же контракт, а не параллельный путь к той же службе.
//
// Сам разбор — в lib/ordoPackageReader.ts: он без серверных зависимостей,
// и тем же кодом пакет читается в браузере (загрузка файла в /posledovanie).
// Здесь — сеть к службе устава, кэш таблиц подач и журналирование.
import { cached, CacheTag } from "@/lib/cache";
import { reportError } from "@/lib/reportError";
import type { OrdoSutki, OrdoSutkiService, OrdoUkazParagraph, OrdoViewRules } from "@/lib/ordo";
import type { OrdoTransfer } from "@/lib/ordo";
import { parsePackage, type ParsedPackage, type ParsedService } from "@/lib/ordoPackageReader";

export { parsePackage };

export interface OrdoDayPackageQuery {
    date: string;
    service?: string;
    part?: string;
    ustav?: string;
    variant?: string;
    lang?: string;
    rubricLang?: string;
    parallel?: string;
    psalms?: string;
    transfers?: OrdoTransfer[];
    memories?:string[];
    serviceSign?:string;
    prestoly?:import("./ordo").OrdoPrestol[];
}

export interface OrdoDayPackage {
    manifest: any;
    day: any;
    services: ParsedService[];
    beda: string[];
    /** Версия движка (X-Ordo-Version ответа) — для диагностики. */
    version: string | null;
    timing?: string;
}

type Asked<T> = { data: T; error: null; version: string | null }
    | { data: null; error: string; version: string | null };

const base = () => process.env.ORDO_SERVICE_URL || "";

// A shared queue covers JSON and package requests, including body consumption.
const fetchOk = async (url: URL, timeoutMs: number, signal?: AbortSignal): Promise<Response> => {
    const response = await fetchOrdo(url, timeoutMs, "interactive", signal);
    if (!response.ok) {
        const said = await response.json().then(b => b?.error, () => null);
        throw new Error(`${response.status}${said ? `: ${said}` : ""}`);
    }
    return response;
};

const transferParam = (t: OrdoTransfer): [string, string] =>
    ["add_memory", t.primary ? `${t.memoryId}:primary` : t.memoryId];

const request = async (query: OrdoDayPackageQuery, signal?: AbortSignal, bodies: "internal" | "free" = "internal"): Promise<Asked<OrdoDayPackage>> => {
    const root = base();
    if (!root) return { data: null, error: "служба устава не настроена (ORDO_SERVICE_URL)", version: null };

    const url = new URL("/package", root);
    url.searchParams.set("date", query.date);
    url.searchParams.set("bodies", bodies);
    for (const [k, v] of Object.entries({
        ustav: query.ustav, variant: query.variant, lang: query.lang, service: query.service, part: query.part,
        rubric_lang: query.rubricLang, parallel: query.parallel, psalms: query.psalms, service_sign:query.serviceSign,
    })) {
        if (v) url.searchParams.set(k, v);
    }
    for(const p of query.prestoly??[])url.searchParams.append('prestoly',[p.memoryId,p.kind??'',p.label??''].join('|'));
    for(const id of query.memories??[])url.searchParams.append("memories",id);
    for (const t of query.transfers ?? []) {
        url.searchParams.append(...transferParam(t));
    }

    try {
        const response = await fetchOk(url, 30_000, signal);
        return await readResponse(response);
    } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        if (!signal?.aborted) reportError(e, { where: "lib/ordoPackage: служба устава недоступна", extra: { path: url.pathname } });
        return { data: null, error: message, version: null };
    }
};

async function readResponse(response: Response) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    const mark = performance.now();
    const result = finish(parsePackage(bytes), response);
    if (result.data) result.data.timing = [
        response.headers.get("server-timing"),
        `ordo_decode;dur=${(performance.now() - mark).toFixed(1)}`,
    ].filter(Boolean).join(", ");
    return result;
}

const finish = (parsed: ParsedPackage, response: Response): Asked<OrdoDayPackage> => {
    if (parsed.beda.length) {
        reportError(new Error("пакет последования сшит с расхождениями"), {
            where: "lib/ordoPackage: расхождения пакета",
            extra: { beda: parsed.beda },
        });
    }
    if (!parsed.services.length) {
        return { data: null, error: parsed.beda.join("; ") || "пустой пакет", version: null };
    }
    return {
        data: {
            manifest: parsed.manifest,
            day: parsed.day,
            services: parsed.services,
            beda: parsed.beda,
            version: response.headers.get("x-ordo-version"),
        },
        error: null,
        version: response.headers.get("x-ordo-version"),
    };
};

/** Параметры ручной сборки (конструктор /ustav) — те же имена, что у страницы. */
export interface OrdoManualQuery {
    ordo?: string;
    month?: string;
    day?: string;
    sign?: string;
    dayVariant?: string;
    feast?: string;
    oktoih?: string;
    ustav?: string;
    lang?: string;
    psalms?: string;
    bezDiakona?: string;
    predstoyatel?: string;
    prihod?: string;
    prestol?: string;
    service?: string;
    date?: string;
}

/** Служба по координатам запроса — ручной пакет (internal: все тексты). */
export const ordoManualPackage = async (query: OrdoManualQuery, signal?: AbortSignal): Promise<Asked<OrdoDayPackage>> => {
    const root = base();
    if (!root) return { data: null, error: "служба устава не настроена (ORDO_SERVICE_URL)", version: null };

    const url = new URL("/package", root);
    url.searchParams.set("bodies", "internal");
    for (const [k, v] of Object.entries({
        ordo: query.ordo, month: query.month, day: query.day, sign: query.sign,
        day_variant: query.dayVariant, feast: query.feast, oktoih: query.oktoih,
        ustav: query.ustav, lang: query.lang, psalms: query.psalms,
        bez_diakona: query.bezDiakona, predstoyatel: query.predstoyatel,
        prihod: query.prihod, prestol: query.prestol, service: query.service,
        date: query.date,
    })) {
        if (v) url.searchParams.set(k, v);
    }

    try {
        const response = await fetchOk(url, 30_000, signal);
        return await readResponse(response);
    } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        if (!signal?.aborted) reportError(e, { where: "lib/ordoPackage: ручная сборка недоступна", extra: { path: url.pathname } });
        return { data: null, error: message, version: null };
    }
};

/** Суточный круг дня одним пакетом: службы с телами и указаниями, без подачи. */
export const ordoDayPackage = (query: OrdoDayPackageQuery, signal?: AbortSignal, bodies?: "internal" | "free"): Promise<Asked<OrdoDayPackage>> =>
    request(query, signal, bodies);

/** Публичный контракт /api/v2/ordo/services — из разобранного пакета.
 *  Форма ответа прежняя (OrdoSutki), источник теперь один с просмотрщиком:
 *  пакет. Части службы в пакете — тот же вывод, что JSON-выдача /sutki,
 *  потому маппер почти тождественный. */
export const ordoSutkiFromPackage = (
    parsed: ParsedPackage,
    viewRules: OrdoViewRules,
    version: string | null,
): OrdoSutki => ({
    ustav: parsed.manifest?.use ?? null,
    date: parsed.manifest?.scope?.date ?? "",
    variant: parsed.manifest?.scope?.variant ?? "",
    version,
    services: parsed.services.map((s): OrdoSutkiService => ({
        key: s.key,
        label: s.label ?? s.key,
        stoyanie: s.stoyanie ?? "",
        civil: s.civil ?? "",
        part: (s.part ?? "utro") as OrdoSutkiService["part"],
        partLabel: s.partLabel ?? "",
        replacedBy: s.replacedBy,
        placementWhy: s.placementWhy,
        error: s.error,
        ordo: s.ordo,
        feastLabel: s.feastLabel,
        layers: s.layers,
        rules: s.rules,
        steps: s.steps,
        ukazaniya: s.ukazaniya ?? [],
    })),
    viewRules,
});

const viewRulesRequest = async (): Promise<OrdoViewRules> => {
    const root = base();
    if (!root) throw new Error("служба устава не настроена (ORDO_SERVICE_URL)");
    const response = await fetchOk(new URL("/view-rules", root), 8_000);
    return await response.json() as OrdoViewRules;
};

// Таблицы подач статичны на жизнь выкладки движка: кэш час с тем же тегом ordo,
// что и прочие ответы службы, — сброс выкладкой, верхняя граница час.
const viewRulesCached = cached(viewRulesRequest, ["ordo-view-rules"], [CacheTag.ORDO]);

/** Таблицы подач из реестра движка (spec/registry/views.yaml). */
export const ordoViewRules = async (): Promise<OrdoViewRules | null> => {
    try {
        return await viewRulesCached();
    } catch (e) {
        reportError(e, { where: "lib/ordoPackage: view-rules недоступны" });
        return null;
    }
};

export interface OrdoUkazaniyaQuery {
    date: string;
    service: string;
    ustav?: string;
    variant?: string;
}

const ukazaniyaRequest = async (query: OrdoUkazaniyaQuery): Promise<OrdoUkazParagraph[]> => {
    const root = base();
    if (!root) throw new Error("служба устава не настроена (ORDO_SERVICE_URL)");
    const url = new URL("/ukazaniya", root);
    url.searchParams.set("date", query.date);
    url.searchParams.set("service", query.service);
    if (query.ustav) url.searchParams.set("ustav", query.ustav);
    if (query.variant) url.searchParams.set("variant", query.variant);
    const response = await fetchOk(url, 25_000);
    return await response.json() as OrdoUkazParagraph[];
};

/** Абзацы «Богослужебных указаний» — в пакет они не входят (это рассказ о
 *  службе, а не канва), и живут отдельной ручкой. */
export const ordoUkazaniya = async (query: OrdoUkazaniyaQuery): Promise<Asked<OrdoUkazParagraph[]>> => {
    try {
        return { data: await ukazaniyaRequest(query), error: null, version: null };
    } catch (e) {
        return { data: null, error: e instanceof Error ? e.message : String(e), version: null };
    }
};
