import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import {
    beginText, endMarkedContent, endText, PageSizes, PDFArray, PDFDict, PDFDocument, PDFHexString,
    PDFName, PDFOperator, PDFOperatorNames, PDFStream, rgb, setFillingColor, setFontAndSize,
    setTextMatrix, showText, type PDFFont,
} from "pdf-lib";
import type { AdminNoteRow } from "@/lib/pomyannik/adminNotes";
import { adminNoteDate, NOTE_PHASE_LABELS } from "@/lib/pomyannik/adminNoteLabels";
import { NOTE_KIND_BY_KEY } from "@/lib/pomyannik/types";

const [width, height] = PageSizes.A4;
const margin = 44;
const ink = rgb(0.13, 0.12, 0.11);
const muted = rgb(0.34, 0.32, 0.30);

function wrap(text: string, font: PDFFont, size: number) {
    const lines: string[] = [];
    let line = "";
    const fits = (value: string) => font.widthOfTextAtSize(value, size) <= width - 2 * margin;
    for (const word of text.trim().split(/\s+/u)) {
        const candidate = line ? `${line} ${word}` : word;
        if (fits(candidate)) {
            line = candidate;
            continue;
        }
        if (line) lines.push(line);
        line = "";
        for (const char of word) {
            if (line && !fits(line + char)) {
                lines.push(line);
                line = "";
            }
            line += char;
        }
    }
    if (line) lines.push(line);
    return lines;
}

export async function renderAdminNotesPdf(notes: AdminNoteRow[], now = new Date()) {
    const pdf = await PDFDocument.create();
    pdf.setTitle("Поданные записки");
    pdf.registerFontkit(fontkit);
    const [regular, bold, slavonic] = await Promise.all([
        "src/lib/pdf/OldStandard-Regular.otf",
        "src/lib/pdf/OldStandard-Bold.otf",
        "public/resources/reading-fonts/ponomar-5f1ed08cbdb24b7f.otf",
    ].map(async file => {
        const bytes = await readFile(path.join(process.cwd(), file));
        return { pdfFont: await pdf.embedFont(bytes), face: fontkit.create(bytes) };
    }));
    const nameFont = (text: string) => [...text].some(c => !regular.face.hasGlyphForCodePoint(c.codePointAt(0)!))
        && [...text].every(c => slavonic.face.hasGlyphForCodePoint(c.codePointAt(0)!)) ? slavonic : regular;
    let page = pdf.addPage(PageSizes.A4);
    let y = height - margin;
    let nameKeys = new Map<PDFFont, PDFName>();

    const draw = (text: string, font: PDFFont, size: number, step: number, color = ink) => {
        page.drawText(text, { x: margin, y, font, size, color });
        y -= step;
    };
    const drawName = (text: string, {pdfFont, face}: typeof regular) => {
        let key = nameKeys.get(pdfFont);
        if (!key) {
            key = page.node.newFontDictionary(pdfFont.name, pdfFont.ref);
            nameKeys.set(pdfFont, key);
        }
        // drawText ignores fontkit's glyph offsets. The offsets position the
        // accents and titla over their letters in Church Slavonic names.
        const {glyphs, positions} = face.layout(text);
        const scale = 14 / face.unitsPerEm;
        let x = margin;
        const actualText = pdf.context.obj({ActualText: PDFHexString.fromText(text)});
        page.pushOperators(PDFOperator.of(PDFOperatorNames.BeginMarkedContentSequence, [PDFName.of("Span"), actualText.toString()]),
            beginText(), setFillingColor(ink), setFontAndSize(key, 14));
        for (const [index, glyph] of glyphs.entries()) {
            const position = positions[index];
            page.pushOperators(setTextMatrix(1, 0, 0, 1, x + position.xOffset * scale, y + position.yOffset * scale),
                showText(PDFHexString.of(glyph.id.toString(16).padStart(4, "0"))));
            x += position.xAdvance * scale;
        }
        page.pushOperators(endText(), endMarkedContent());
        y -= 17;
    };
    const heading = () => {
        draw("Поданные записки", bold.pdfFont, 21, 21);
        draw(`Выгрузка ${adminNoteDate.format(now)} (МСК)`, regular.pdfFont, 10, 25, muted);
    };
    const nextPage = () => {
        page = pdf.addPage(PageSizes.A4);
        y = height - margin;
        nameKeys = new Map();
        heading();
    };
    heading();

    for (const note of notes) {
        const groups = note.groups.filter(group => note.readAt || !group.readAt);
        if (!groups.length) continue;
        const title = NOTE_KIND_BY_KEY[note.kind]?.label ?? note.kind;
        const details = [
            `Подана ${adminNoteDate.format(new Date(note.createdAt))}`,
            note.readAt ? "Прочитана" : groups.length < note.groups.length ? "Оставшиеся имена" : null,
            note.recipient,
            note.startsAt ? `Служба ${adminNoteDate.format(new Date(note.startsAt))}` : null,
            note.span ? `Срок ${note.span.from} - ${note.span.to}` : null,
        ].filter(Boolean).join(" · ");
        const meta = wrap(details, regular.pdfFont, 10);
        const blocks = groups.map(group => ({
            label: NOTE_PHASE_LABELS[group.phase],
            names: group.names.flatMap(name => {
                const font = nameFont(name);
                return wrap(name, font.pdfFont, 14).map(text => ({text, font}));
            }),
        }));
        const blockHeight = 24 + meta.length * 14 + blocks.reduce((sum, block) => sum + 21 + block.names.length * 17, 0);
        if (y - blockHeight < margin + 16 && y < height - margin - 46) nextPage();
        draw(title, bold.pdfFont, 14, 18);
        for (const line of meta) draw(line, regular.pdfFont, 10, 14, muted);
        y -= 3;
        for (const block of blocks) {
            if (y < margin + 38) nextPage();
            draw(block.label, bold.pdfFont, 12, 17);
            for (const {text, font} of block.names) {
                if (y < margin + 16) {
                    nextPage();
                    draw(`${block.label} (продолжение)`, bold.pdfFont, 12, 17);
                }
                drawName(text, font);
            }
            y -= 4;
        }
        y -= 10;
    }

    const pages = pdf.getPages();
    pages.forEach((current, index) => {
        const number = `${index + 1} / ${pages.length}`;
        current.drawText(number, {
            x: width - margin - regular.pdfFont.widthOfTextAtSize(number, 10), y: 25,
            size: 10, font: regular.pdfFont, color: muted,
        });
    });
    await pdf.flush();
    for (const {pdfFont} of [regular, bold, slavonic]) {
        // pdf-lib classifies these OpenType/CFF fonts as TrueType.
        const font = pdf.context.lookup(pdfFont.ref, PDFDict);
        const cid = font.lookup(PDFName.of("DescendantFonts"), PDFArray).lookup(0, PDFDict);
        const descriptor = cid.lookup(PDFName.of("FontDescriptor"), PDFDict);
        const trueTypeKey = PDFName.of("FontFile2");
        const streamRef = descriptor.get(trueTypeKey);
        if (streamRef) {
            descriptor.delete(trueTypeKey);
            descriptor.set(PDFName.of("FontFile3"), streamRef);
            cid.set(PDFName.of("Subtype"), PDFName.of("CIDFontType0"));
            cid.delete(PDFName.of("CIDToGIDMap"));
        }
        descriptor.lookup(PDFName.of("FontFile3"), PDFStream).dict.set(PDFName.of("Subtype"), PDFName.of("OpenType"));
    }
    return pdf.save();
}
