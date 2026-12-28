import type { OrdoDay, OrdoOptions, OrdoService, OrdoViewRules } from "./ordo";
import type { ParsedService } from "./ordoPackageReader";

export type OrdoReference = { options: OrdoOptions; services: OrdoService[]; rules: OrdoViewRules };
export type OrdoDayResult = { day: OrdoDay };
export type ServiceEcho = { step: number; quote: string; href: string; label: string };
export type OrdoTextResult = { service: ParsedService; echoes?: ServiceEcho[]; ustav?: string };

export const DAY_KEYS = ["date", "ustav", "perenos", "memories", "prestoly", "service_sign"];
export const TEXT_KEYS = [...DAY_KEYS, "variant", "lang", "rubric_lang", "parallel", "psalms"];
export const MANUAL_KEYS = [
    "ordo", "month", "day", "sign", "day_variant", "feast", "oktoih", "ustav",
    "lang", "psalms", "bez_diakona", "predstoyatel", "prihod", "prestol", "date",
];

export function pickQuery(params: Pick<URLSearchParams, "getAll">, keys: string[]) {
    const query = new URLSearchParams();
    for (const key of keys) for (const value of params.getAll(key)) if (value) query.append(key, value);
    return query;
}
