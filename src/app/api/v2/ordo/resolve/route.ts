import { authorize } from "@/lib/api/v2/access";
import { fail, respond } from "@/lib/api/v2/http";
import { publicEditions, versesForCanonChapter } from "@/lib/bible/query";
import { parseOrdoScripture, scriptureText } from "@/lib/ordoScripture";
import clientPromise from "@/lib/mongodb";
import { isResolveQuery, isResolveResult, RESOLVE_BATCH_SIZE } from "@/lib/ordoResolveProtocol";
import type { ResolveQuery, ResolveResult } from "@/lib/ordoResolveProtocol";

export const dynamic = "force-dynamic";
const cors = { "Access-Control-Allow-Methods": "POST, OPTIONS" };
const unavailable: ResolveResult = { status: "unavailable" };

export async function OPTIONS() {
    return new Response(null, { status: 204, headers: {
        ...cors, "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Api-Key",
    } });
}

async function corpus(queries: ResolveQuery[]): Promise<ResolveResult[]> {
    try {
        const response = await fetch(new URL("/resolve", process.env.ORDO_SERVICE_URL!), {
            method: "POST", cache: "no-store", signal: AbortSignal.timeout(20_000),
            headers: { "Content-Type": "application/json" }, body: JSON.stringify(queries),
        });
        if (!response.ok) throw new Error("Corpus unavailable");
        const { results } = await response.json();
        if (!Array.isArray(results)) throw new Error("Invalid corpus response");
        return queries.map((_, i) => isResolveResult(results[i]) ? results[i] : unavailable);
    } catch {
        return queries.map(() => unavailable);
    }
}

async function scripture(queries: ResolveQuery[]): Promise<ResolveResult[]> {
    try {
        const db = (await clientPromise).db("typikon");
        const editions = await publicEditions(db);
        const chapters = new Map<string, ReturnType<typeof versesForCanonChapter>>();
        const resolve = async (q: ResolveQuery): Promise<ResolveResult> => {
            const refs = parseOrdoScripture(q.address);
            if (!refs || q.part) return { status: "unsupported" };
            const preferred = editions.filter(e => (q.edition ? e.code === q.edition : true)
                && (q.language ? e.language === q.language : q.edition || e.language === "cu"));
            const edition = preferred.find(e => e.isDefaultForLang) ?? preferred[0];
            if (!edition) return { status: "not-collected" };
            const text = await scriptureText(refs, ref => {
                const key = JSON.stringify([edition.code, ref.canonId, ref.chapter]);
                let pending = chapters.get(key);
                if (!pending) {
                    pending = versesForCanonChapter(db, edition._id, ref.canonId, ref.chapter);
                    chapters.set(key, pending);
                }
                return pending;
            });
            if (!text) return { status: "not-collected" };
            return { status: "ok", text, language: edition.language,
                edition: edition.code, cite: edition.title, sourceUrl: edition.sourceLink };
        };
        return await Promise.all(queries.map(q => resolve(q).catch(() => unavailable)));
    } catch {
        return queries.map(() => unavailable);
    }
}

export async function POST(request: Request) {
    const access = await authorize(request, "ordo");
    if (access.denied) return access.denied;
    let queries: unknown;
    try {
        const reader = request.body?.getReader();
        if (!reader) throw new Error("Missing body");
        const decoder = new TextDecoder("utf-8", { fatal: true });
        let length = 0;
        let json = "";
        for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            length += value.length;
            if (length > 100_000) {
                await reader.cancel();
                throw new Error("Body exceeds limit");
            }
            json += decoder.decode(value, { stream: true });
        }
        queries = JSON.parse(json + decoder.decode())?.queries;
    } catch {
        return fail("bad_request", "Неверный пакет адресов", cors);
    }
    if (!Array.isArray(queries) || !queries.length || queries.length > RESOLVE_BATCH_SIZE
        || !queries.every(isResolveQuery)) {
        return fail("bad_request", "Нужны от 1 до 32 корректных адресов", cors);
    }
    const biblical = (q: ResolveQuery) => q.address.startsWith("bible:");
    const localQueries = queries.filter(q => !biblical(q));
    const scriptureQueries = queries.filter(biblical);
    const [local, bible] = await Promise.all([
        localQueries.length ? corpus(localQueries) : [], scriptureQueries.length ? scripture(scriptureQueries) : [],
    ]);
    let localIndex = 0;
    let bibleIndex = 0;
    return respond({ results: queries.map(q => biblical(q) ? bible[bibleIndex++] : local[localIndex++]) },
        { access, headers: { ...cors, "Cache-Control": "private, no-store" } });
}
