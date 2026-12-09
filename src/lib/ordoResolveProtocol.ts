export const RESOLVE_BATCH_SIZE = 32;

export interface ResolveQuery {
    address: string;
    language?: string;
    edition?: string;
    part?: string;
    originalLanguage?: string;
    originalEdition?: string;
}

export type ResolveResult =
    | { status: "ok"; text: string; language: string; edition: string;
        basis?: "address" | "edition" | "confirmed" | null;
        cite?: string | null; sourceUrl?: string | null; license?: string | null }
    | { status: "not-collected" | "rights" | "unavailable" | "unsupported" };

export function isResolveQuery(value: unknown): value is ResolveQuery {
    if (!value || typeof value !== "object") return false;
    const q = value as ResolveQuery;
    return typeof q.address === "string" && q.address.length <= 800
        && /^(ordo|formula|bible):[^\s]+$/u.test(q.address)
        && [q.language, q.edition, q.originalLanguage, q.originalEdition].every(field =>
            field === undefined || (typeof field === "string" && /^[\w.-]{1,120}$/u.test(field)))
        && (q.part === undefined || ["first-half", "second-half", "sans-label"].includes(q.part));
}

export function isResolveResult(value: unknown): value is ResolveResult {
    if (!value || typeof value !== "object") return false;
    const r = value as ResolveResult;
    if (r.status !== "ok") return ["not-collected", "rights", "unavailable", "unsupported"].includes(r.status);
    return typeof r.text === "string" && r.text.trim().length > 0
        && typeof r.language === "string" && !!r.language
        && typeof r.edition === "string" && !!r.edition
        && [r.cite, r.sourceUrl, r.license].every(field => field == null || typeof field === "string");
}
