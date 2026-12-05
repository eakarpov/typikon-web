export type Style = "heading" | "rubric" | "speaker" | "body" | "loud" | "quiet" | "cue" | "source" | "missing" | "bold";
export interface Run { text: string; style: Style; language?: string }
export interface Paragraph { runs: Run[]; depth?: number }

const styles: Record<Style, string> = {
    heading: "\\b\\fs32\\cf1", rubric: "\\i\\fs22\\cf1", speaker: "\\b\\fs22\\cf1",
    body: "\\fs24", loud: "\\fs28", quiet: "\\fs22", cue: "\\i\\fs21",
    source: "\\fs19\\cf2", missing: "\\i\\fs20\\cf1", bold: "\\b\\fs24",
};

const fonts = {
    standard: "Old Standard TT", slavonic: "Monomakh", khutsuri: "DejaVu Sans",
    georgian: "Noto Serif Georgian", japanese: "Noto Serif JP",
    chinese: "Noto Serif CJK SC", arabic: "Noto Naskh Arabic",
};
type Font = keyof typeof fonts;
const khutsuri = /[\u10a0-\u10cf\u2d00-\u2d2f]/u;
const georgian = /[\u10d0-\u10ff\u1c90-\u1cbf]/u;

function languageFont(language?: string): Font {
    switch (language) {
        case "cu": case "ro_cyr": return "slavonic";
        case "ka": return "georgian";
        case "ja": return "japanese";
        case "zh_wy": return "chinese";
        case "ar": return "arabic";
        default: return "standard";
    }
}

function fontRuns(run: Run): { font: Font; text: string }[] {
    const result: { font: Font; text: string }[] = [];
    let font = languageFont(run.language);
    for (const char of run.text) {
        if (khutsuri.test(char)) font = "khutsuri";
        else if (georgian.test(char)) font = "georgian";
        else if (/[\p{L}\p{N}]/u.test(char)) font = languageFont(run.language);
        const previous = result.at(-1);
        if (previous?.font === font) previous.text += char;
        else result.push({ font, text: char });
    }
    return result;
}

export function escapeRtf(text: string): string {
    return text.replace(/\r\n|\r|\n|\t|[{}\\]|[^\x20-\x7e]/g, character => {
        if (character === "\t") return "\\tab ";
        if (/^[\r\n]/.test(character)) return "\\line ";
        if ("{}\\".includes(character)) return "\\" + character;
        const code = character.charCodeAt(0);
        return "\\u" + (code > 32767 ? code - 65536 : code) + "?";
    });
}

const fontControls: Partial<Record<Font, string>> = {
    japanese: "\\fcharset128", chinese: "\\fcharset134", arabic: "\\fcharset178",
};
const runControls: Partial<Record<Font, string>> = {
    japanese: "\\dbch\\langfe1041", chinese: "\\dbch\\langfe2052", arabic: "\\rtlch\\lang1025",
};

export function renderRtf(paragraphs: Paragraph[]): { rtf: string; fonts: string[] } {
    const used: Font[] = ["standard"];
    const document = paragraphs.map(paragraph => {
        const content = paragraph.runs.map(run => fontRuns(run).map(({ font, text }) => {
            if (!used.includes(font)) used.push(font);
            return `{\\f${used.indexOf(font)}${runControls[font] ?? ""}${styles[run.style]} ${escapeRtf(text)}}`;
        }).join("")).join("");
        const indent = Math.min(20, Math.max(0, Math.trunc(paragraph.depth ?? 0))) * 220;
        const keep = paragraph.runs[0]?.style === "heading" ? "\\keepn" : "";
        return `\\pard\\sa100\\li${indent}${keep} ${content}\\par\n`;
    }).join("");
    const table = used.map((font, i) => `{\\f${i}\\fnil${fontControls[font] ?? "\\fcharset0"} ${fonts[font]};}`).join("");
    return {
        rtf: `{\\rtf1\\ansi\\ansicpg1252\\uc1\\deff0{\\fonttbl${table}}{\\colortbl;\\red125\\green28\\blue25;\\red90\\green90\\blue90;}\n${document}}\n`,
        fonts: used.map(font => fonts[font]),
    };
}
