import { serviceEchoes } from "@/lib/otzvuki/service";
import { NextResponse } from "next/server";
import { cached, CacheTag } from "@/lib/cache";
import { ordoDayDetailed, ordoOptions, ordoServices, parseTransfer } from "@/lib/ordo";
import { ordoDayPackage, ordoManualPackage, ordoViewRules } from "@/lib/ordoPackage";
import { DAY_KEYS, MANUAL_KEYS, TEXT_KEYS, type OrdoReference } from "@/lib/ordoWeb";

export const dynamic = "force-dynamic";

const getOptions = cached(async () => {
    const result = await ordoOptions();
    if (!result) throw new Error("Справочник уставов недоступен");
    return result;
}, ["ordo-web-options"], [CacheTag.ORDO]);

const getServices = cached(async () => {
    const result = await ordoServices();
    if (!result.length) throw new Error("Справочник служб недоступен");
    return result;
}, ["ordo-web-services"], [CacheTag.ORDO]);

const json = (body: unknown, status = 200, timing?: string) =>
    NextResponse.json(body, { status, headers: {
        "Cache-Control": "private, no-store",
        ...(timing ? { "Server-Timing": timing } : {}),
    } });
const fail = (error: string, status = 503) => json({ error }, status);

export async function GET(request: Request, { params }: { params: { kind: string } }) {
    const { kind } = params;
    const url = new URL(request.url);
    const query = url.searchParams;
    const get = (key: string) => query.get(key) || undefined;
    const signal = request.signal;

    try {
        if (kind === "reference") {
            const [options, services, rules] = await Promise.all([getOptions(), getServices(), ordoViewRules()]);
            if (!rules) return fail("Правила подачи служб недоступны");
            return json({ options, services, rules } satisfies OrdoReference);
        }

        const keys = kind === "day" ? DAY_KEYS : kind === "service" ? [...TEXT_KEYS, "service", "part"]
            : kind === "manual" ? MANUAL_KEYS : null;
        if (!keys) return fail("Запрос не найден", 404);
        const repeated = new Set(["perenos", "memories", "prestoly"]);
        if (url.search.length > 12000 || keys.some(key => {
            const values = query.getAll(key);
            return values.length > (repeated.has(key) ? 20 : 1)
                || values.some(value => value.length > (key === "prestoly" ? 500 : 220));
        })) return fail("Проверьте параметры последования", 400);

        const date = get("date");
        if ((date || kind !== "manual") && (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)
            || Number.isNaN(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date)) {
            return fail("Проверьте дату последования", 400);
        }

        if (kind === "manual") {
            const ordo = get("ordo");
            const service = date && ordo ? (await getServices()).find(item => item.ordoId === ordo)?.service : undefined;
            const result = await ordoManualPackage({
                ordo, date, service: service ?? undefined, month: get("month"), day: get("day"),
                sign: get("sign"), dayVariant: get("day_variant"), feast: get("feast"), oktoih: get("oktoih"),
                ustav: get("ustav"), lang: get("lang"), psalms: get("psalms"), bezDiakona: get("bez_diakona"),
                predstoyatel: get("predstoyatel"), prihod: get("prihod"), prestol: get("prestol"),
            }, signal);
            return packageResult(result);
        }

        const dayParams = {
            ustav: get("ustav"), serviceSign: get("service_sign"), memories: query.getAll("memories"),
            transfers: query.getAll("perenos").map(parseTransfer).filter(transfer => transfer !== null),
            prestoly: query.getAll("prestoly").map(value => {
                const [memoryId, kind, label] = value.split("|");
                return { memoryId, kind, label };
            }),
        };
        if (kind === "day") {
            const result = await ordoDayDetailed(date!, { ...dayParams, signal, interactiveDay: true });
            return result.day ? json({ day: result.day }, 200, result.timing) : fail(result.error || "День недоступен", result.status === 404 ? 404 : 503);
        }

        const service = get("service"), part = get("part");
        if (!service || !part) return fail("Укажите службу и стояние", 400);
        const result = await ordoDayPackage({
            ...dayParams, date: date!, service, part, variant: get("variant"), lang: get("lang"),
            rubricLang: get("rubric_lang"), parallel: get("parallel"), psalms: get("psalms"),
        }, signal);
        return packageResult(result, { service, part });
    } catch {
        return fail("Служба устава недоступна");
    }
}

function packageResult(result: Awaited<ReturnType<typeof ordoDayPackage>>, expected?: { service: string; part: string }) {
    if (!result.data) return fail(result.error, result.error.startsWith("404:") ? 404 : 503);
    const service = expected
        ? result.data.services.find(item => item.key === expected.service && item.stoyanie === expected.part)
        : result.data.services[0];
    if (!service) return fail("Служба отсутствует в запрошенном стоянии", 404);
    if (service.error) return fail(service.error);
    return json({ service, echoes: serviceEchoes(service.steps), ustav: result.data.manifest?.use?.ustav }, 200, result.data.timing);
}
