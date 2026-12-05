import { parseScriptureRef } from "./bible/scriptureRef";
import type { ScriptureRef } from "./bible/scriptureRef";
import { bibleBook } from "@/utils/bibleBooks";

export function parseOrdoScripture(address: string): ScriptureRef[] | null {
    const segments = address.slice(6).split(",");
    const book = segments[0].split(".")[0];
    const refs = segments.map(segment => parseScriptureRef("bible:"
        + (/^\d+\./.test(segment) ? book + "." : "") + segment));
    if (refs.length > 32 || !refs.every(ref => ref && bibleBook(ref.canonId))) {
        return null;
    }
    return refs.filter(ref => ref !== null);
}

interface Verse { canonVerse: number; content: string; absent?: unknown }

export async function scriptureText(
    refs: ScriptureRef[],
    chapter: (ref: ScriptureRef) => Promise<Verse[]>,
): Promise<string | null> {
    const text: string[] = [];
    for (const ref of refs) {
        const { from, to } = ref;
        const rows = (await chapter(ref)).filter(v => !v.absent && v.content.trim()
            && (from == null || (v.canonVerse >= from && v.canonVerse <= (to ?? from))));
        if (!rows.length) return null;
        if (from != null && new Set(rows.map(v => v.canonVerse)).size !== (to ?? from) - from + 1) return null;
        text.push(rows.map(v => v.content).join("\n"));
    }
    return text.join(" … ");
}
