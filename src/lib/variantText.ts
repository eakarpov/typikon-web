// Display always uses the source tokens. Matching keys are never rendered.
export type VariantKind = "marks" | "spelling" | "words";
export type Ignore = { punctuation: boolean; stress: boolean; spelling: boolean };
export const exact: Ignore = { punctuation: false, stress: false, spelling: false };
const word = /[\p{L}\p{N}]/u;
function split(text: string) {
    return text.match(/[\p{L}\p{M}\p{N}]+|\s+|[^\s\p{L}\p{N}\p{M}]/gu) ?? [];
}
export function uniqueKey(s: string) {
    return split(s.normalize("NFC"))
        .filter((t) => t.trim())
        .join("\0");
}
export function hasStress(language: string) {
    return slavonic(language) || language === "grc" || language === "ru";
}
function plain(s: string, language: string) {
    if (!hasStress(language)) return s.normalize("NFC");
    return s
        .normalize("NFD")
        .replace(/[\u0300\u0301\u0342]/g, "")
        .normalize("NFC");
}
export function slavonic(lang: string) {
    return lang === "cu_gr" || lang === "cu";
}
function spelling(s: string, language: string) {
    const v = s.toLowerCase();
    if (!slavonic(language)) return v;
    return v
        .replace(/[ѣє]/g, "е")
        .replace(/[іѵї]/g, "и")
        .replace(/[ѡѻ]/g, "о")
        .replace(/[ꙋѹ]/g, "у")
        .replace(/[ѧꙗ]/g, "я")
        .replace(/ъ$/u, "");
}
export function words(text: string, language: string) {
    const tokens = split(text).filter((s) => word.test(s));
    const bare = tokens.map((s) => plain(s, language));
    const folded = bare.map((s) => spelling(s, language));
    return { bare, folded };
}
type Words = ReturnType<typeof words>;
export function eligible(text: string) {
    return text.trim().length >= 40 && text.length <= 3000 && !/…|\.{3}/.test(text);
}
// Maximum three single-word edits, never a shared opening followed by a different ending.
function close(a: string[], b: string[]) {
    const limit = Math.min(3, Math.floor(Math.min(a.length, b.length) / 10));
    if (
        Math.min(a.length, b.length) < 16 ||
        Math.abs(a.length - b.length) > limit ||
        a.slice(-3).join(" ") !== b.slice(-3).join(" ") ||
        a.slice(0, 6).join(" ") !== b.slice(0, 6).join(" ")
    )
        return false;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
        const row = [i];
        for (let j = 1; j <= b.length; j++)
            row.push(Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + Number(a[i - 1] !== b[j - 1])));
        if (Math.min(...row) > limit) return false;
        prev = row;
    }
    return prev[b.length] <= limit;
}
export function classify(a: Words, b: Words, sameContext: boolean): VariantKind | null {
    if (Math.min(a.bare.length, b.bare.length) < 6) return null;
    if (a.bare.join(" ") === b.bare.join(" ")) return "marks";
    if (a.folded.join(" ") === b.folded.join(" ")) return "spelling";
    return sameContext && close(a.folded, b.folded) ? "words" : null;
}

export type Piece = { value: string; changed: boolean };
function tokens(text: string, language: string, ignore: Ignore) {
    const parts: Piece[] = [];
    const active: { key: string; piece: Piece }[] = [];
    for (const value of split(text)) {
        let key = value.normalize("NFC");
        if (ignore.stress) key = plain(key, language);
        if (ignore.spelling) key = spelling(key, language);
        const changed = !/^\s+$/u.test(value) && (!ignore.punctuation || word.test(value));
        const piece = { value, changed };
        parts.push(piece);
        if (changed) active.push({ key, piece });
    }
    return { parts, active };
}
// Longest common subsequence of words and punctuation; never align by array index.
export function differences(left: string, right: string, language: string, ignore: Ignore) {
    const a = tokens(left, language, ignore),
        b = tokens(right, language, ignore);
    const x = a.active,
        y = b.active;
    const grid = Array.from({ length: x.length + 1 }, () => new Uint16Array(y.length + 1));
    for (let i = x.length - 1; i >= 0; i--)
        for (let j = y.length - 1; j >= 0; j--)
            grid[i][j] = x[i].key === y[j].key ? grid[i + 1][j + 1] + 1 : Math.max(grid[i + 1][j], grid[i][j + 1]);
    let i = 0,
        j = 0;
    while (i < x.length && j < y.length) {
        if (x[i].key === y[j].key) {
            x[i++].piece.changed = false;
            y[j++].piece.changed = false;
        } else if (grid[i + 1][j] >= grid[i][j + 1]) i++;
        else j++;
    }
    return { left: a.parts, right: b.parts, changed: grid[0][0] !== x.length || x.length !== y.length };
}
