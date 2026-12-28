import { createHash } from "node:crypto";
import index from "@/data/service-echoes.json";
import { parseKnownCanonRef } from "../bible/refs";
import { verseHref } from "../citations";
import type { OrdoStep } from "../ordo";
import type { ServiceEcho } from "../ordoWeb";
import { reportError } from "../reportError";
import { rulesDb } from "../rulesDb";
import { canonBookName } from "@/utils/bibleCanon";
import { isReading } from "./core";

const lookup: Record<string, number> = index;

export function echoKey(item: { address: string; edition: string; language: string; text: string }) {
    return createHash("sha256").update([item.address, item.edition, item.language, item.text].join("\0")).digest("hex");
}

interface Row {
    content_unit: string;
    canon_ref: string;
    span_start: number;
    span_end: number;
}

// The index is only a hint. Recheck the live row and its citations even when
// the package matches the index, since SQLite ids can change after a rebuild.
export function serviceEchoes(steps: OrdoStep[], db = rulesDb(), ids = lookup): ServiceEcho[] {
    if (!db) return [];
    try {
        if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='scripture_citations'").get()) return [];
        const find = db.prepare(`
            SELECT i.content_unit, s.canon_ref, s.span_start, s.span_end
              FROM content_items i JOIN scripture_citations s USING(item_id)
             WHERE i.item_id=? AND i.language=? AND i.text=?
               AND s.confidence='certain' AND s.words>=5
             ORDER BY s.span_start, s.words DESC, s.canon_ref`);
        const result: ServiceEcho[] = [];
        steps.forEach((step, stepIndex) => {
            if (step.is_service_edge || !["position", "table", "otpust"].includes(step.kind)) return;
            step.items?.forEach(item => {
                if (!item.address?.startsWith("ordo:") || !item.edition || !item.language || !item.text
                    || item.absent || item.is_biblical_verse || item.is_nested_step || item.is_ode_header
                    || item.is_canon_head || isReading(item.content_unit)) return;
                const id = ids[echoKey(item)];
                if (!id) return;
                const rows = find.all(id, item.language, item.text) as Row[];
                if (!rows.length || isReading(rows[0].content_unit)) return;
                // The assembler's offsets count Unicode code points.
                const chars = Array.from<string>(item.text);
                for (const { canon_ref, span_start: start, span_end: end } of rows) {
                    const ref = parseKnownCanonRef(canon_ref);
                    if (!ref || !Number.isInteger(start) || !Number.isInteger(end)
                        || start < 0 || end <= start || end > chars.length) continue;
                    const quote = chars.slice(start, end).join("").replace(/\s*\/+\s*/g, " ").trim();
                    // Suppress fragments like «и ввел еси его в» even when the
                    // corpus classifies five consecutive tokens as certain.
                    const words = quote.normalize("NFD").replace(/\p{M}/gu, "").match(/\p{L}+/gu) ?? [];
                    if (words.length < 5 || words.filter(w => w.length >= 4).length < 3) continue;
                    result.push({ step: stepIndex, quote, href: verseHref(ref),
                        label: `${canonBookName(ref.canonId)} ${ref.chapter}:${ref.verse}` });
                }
            });
        });
        return result;
    } catch (error) {
        reportError(error, { where: "otzvuki/service" });
        return [];
    }
}
