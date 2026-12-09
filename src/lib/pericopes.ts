import { Db, ObjectId } from "mongodb";
import { FALLBACK_BIBLE_LANGUAGE } from "@/utils/bibleLanguage";
import { expectedVerseCount } from "@/lib/bible/refs";
import { referenceChapterLengths } from "@/utils/bibleVersification";
import { booksForCanon, editionForLang, ResolvedVerse, versesForCanonRanges } from "@/lib/bible/query";
import { pericopeResolvesDirectly, pericopeVersification, versificationLabel } from "@/utils/versification";
import { absentInBook } from "@/lib/bible/absent";
import { applyLiturgicalEnding } from "@/lib/liturgicalEnding";
import { liturgicalText } from "@/lib/liturgicalText";
import { isVerseInRanges, verseOrder } from "@/utils/verses";
import type { IVerseRange } from "@/utils/verses";

// Зачало — это отрезок канона («Дан. 3:1–88»), а не отрезок конкретной книги
// конкретного издания. Поэтому резолвится оно так: издание выбирается по языку,
// а стихи берутся по КАНОНИЧЕСКОЙ нумерации — тогда неважно, что румынская Библия
// издала песнь трёх отроков отдельной книгой: в чтении она встанет посреди третьей
// главы Даниила, как ей и положено по уставу.
//
// Наружу отдаётся каноническая нумерация, а не родная нумерация издания: чтение
// подписано «Дан. 3:1–88», и стихи под этой подписью должны считаться так же.
// Родная остаётся рядом (nativeChapter/nativeVerse) — по ней стих ищут в книге.

/** Ниже этой доли ожидаемого чтение считается не покрытым и берётся из эталона. */
const COVERAGE_FLOOR = 0.5;

const toPericopeVerse = (verse: ResolvedVerse) => ({
    id: verse.id,
    chapter: verse.canonChapter,
    verse: verse.canonVerse,
    content: verse.content,
    // Как этот же стих напечатан в самом издании.
    nativeChapter: verse.chapter,
    nativeVerse: verse.verse,
    bookSlug: undefined as string | undefined,
    // Стоит только у стихов, которых издание не печатает (@/lib/bible/absent).
    ...(verse.absent ? { absent: verse.absent } : {}),
});

interface CanonPassage {bookSlug: string; ranges: IVerseRange[];}
interface ResolvedPericope {
    textId: string | null;
    textName: string;
    textAlias: string;
    editionCode: string | null;
    verses: ReturnType<typeof toPericopeVerse>[];
    liturgicalText?: NonNullable<ReturnType<typeof liturgicalText>>;
}

/**
 * Резолвит зачало в стихи одного языка. Возвращает null, если издания для языка
 * нет, книга в нём отсутствует или отрезок покрыт слишком скудно, чтобы это можно
 * было назвать чтением, — решение о запасном языке принимает вызывающий.
 */
export const resolvePericopeVerses = async (db: Db, pericope: any, lang: string): Promise<ResolvedPericope | null> => {
    if (pericope.liturgicalText !== undefined) {
        const text = liturgicalText(pericope.liturgicalText);
        if (!text || lang !== text.language) return null;
        // Текст из Триоди не выдаётся за стихи конкретного библейского издания.
        return { textId: null, textName: text.sourceTitle, textAlias: "", editionCode: null,
            verses: [], liturgicalText: text };
    }
    // В КАКОМ СЧЁТЕ ЗАПИСАНО ЗАЧАЛО. Наши 1067 — из Типикона Русской Церкви, и
    // «Дан. 3:1–88» у них значит номера Елизаветинской Библии, то есть эталон;
    // потому и резолвятся они прямо по canonRef. Зачало другого устава может
    // прийти в своём счёте, и тогда его сперва надо привести к эталону — правил
    // для этого нет. Отказываемся вслух: молча резолвить чужой счёт как свой
    // значит выдать читателю не тот отрывок, ничем этого не показав.
    if (!pericopeResolvesDirectly(pericope)) {
        console.warn(
            `зачало «${pericope.label ?? pericope._id}» записано в счёте ` +
            `«${versificationLabel(pericopeVersification(pericope))}», а не в эталонном — ` +
            "правил приведения для него нет, чтение не собрано",
        );
        return null;
    }

    if (pericope.passages?.length) {
        const passages: CanonPassage[] = pericope.passages;
        const parts = await Promise.all(passages.map(async passage => {
            const part = await resolvePericopeVerses(db, {...pericope, ...passage, passages: undefined}, lang);
            return part && {...part, verses: part.verses.map(verse => ({...verse, bookSlug: passage.bookSlug}))};
        }));
        const first = parts[0];
        if (!first || parts.some(part => !part)) return null;
        return {...first, verses: parts.flatMap(part => part?.verses ?? [])};
    }

    const edition = await editionForLang(db, lang);
    if (!edition) return null;

    const canonId: string = pericope.bookSlug;
    const ranges = pericope.ranges || [];

    const found = await versesForCanonRanges(db, edition._id, canonId, ranges);
    if (!found.length) return null;

    // Стихи, которых издание не печатает, но которые попали в отрезок чтения.
    // Ставятся на своё место по каноническому счёту и помечаются: иначе чтение
    // молча окажется короче того, что читают рядом на другом языке, и читатель
    // сочтёт это нашей недоработкой. Пустой список рангов означает книгу целиком.
    const supplied = absentInBook(edition.code, canonId)
        .filter((item) => !ranges.length || isVerseInRanges(item.chapter, item.verse, ranges))
        .filter((item) => !found.some((v) => v.canonChapter === item.chapter
            && v.canonVerse === item.verse))
        .map((item) => ({
            id: `absent:${edition.code}:${canonId}.${item.chapter}.${item.verse}`,
            bookId: found[0].bookId,
            chapter: item.chapter,
            verse: item.verse,
            canonChapter: item.chapter,
            canonVerse: item.verse,
            canonRef: `${canonId}.${item.chapter}.${item.verse}`,
            content: item.content,
            absent: { supplied: item.supplied, why: item.why },
        }));

    let verses = supplied.length
        ? [...found, ...supplied].sort((a, b) =>
            verseOrder(a.canonChapter, a.canonVerse) - verseOrder(b.canonChapter, b.canonVerse))
        : found;

    // Покрытие меряем против эталонной версификации: издание может знать книгу, но
    // не знать половины отрезка — так румынский Даниил отдавал 33 стиха вместо 88,
    // и чтение обрывалось молча. Порог, а не строгое равенство, потому что издания
    // разбивают текст на стихи по-своему: у румынской Псалтири в девятом псалме
    // на стих меньше, и это не повод отнимать у читателя румынский текст.
    // Меряем по НАЙДЕННЫМ, а не по показанным: восполненный стих издание не
    // печатает, и засчитывать его в покрытие значило бы утверждать обратное.
    const expected = expectedVerseCount(ranges, referenceChapterLengths(canonId));
    if (expected && found.length < expected * COVERAGE_FLOOR) return null;

    if (pericope.liturgicalEnding !== undefined) {
        const clipped = applyLiturgicalEnding(verses, pericope.liturgicalEnding, edition.code);
        if (!clipped) return null;
        verses = clipped;
    }

    // Книга издания — та, где чтение НАЧИНАЕТСЯ: одну книгу канона издание может
    // собирать из нескольких своих (румынский Даниил собран из четырёх).
    const books = await booksForCanon(db, edition._id, canonId);
    const startBook = books.find((book) => book._id.equals(found[0].bookId)) ?? books[0] ?? null;

    return {
        textId: startBook?._id.toString() ?? null,
        textName: startBook?.name ?? "",
        textAlias: startBook?.alias ?? "",
        editionCode: edition.code,
        verses: verses.map(toPericopeVerse),
    };
};

/**
 * То же, но с запасным языком: не собралось чтение на выбранном — отдаём
 * церковнославянское и честно говорим об этом в resolvedLang.
 *
 * Откатывается ЧТЕНИЕ ЦЕЛИКОМ, а не недостающая часть: сшитый из двух изданий
 * отрывок выглядел бы цельным, не будучи им, и разнобой заметил бы только тот,
 * кто читает на обоих языках сразу.
 */
export const resolvePericopeVersesWithFallback = async (db: Db, pericope: any, lang: string) => {
    const resolved = await resolvePericopeVerses(db, pericope, lang);
    if (resolved) return { ...resolved, requestedLang: lang, resolvedLang: lang };

    if (lang === FALLBACK_BIBLE_LANGUAGE) return null;

    const fallback = await resolvePericopeVerses(db, pericope, FALLBACK_BIBLE_LANGUAGE);
    // Отдаём и то, ЧЕГО ПРОСИЛИ: одного resolvedLang мало, чтобы показ понял,
    // была ли подмена. Сравнивать его на странице не с чем — выбранный язык
    // лежит в cookie и до карточки чтения не доходит.
    return fallback
        ? { ...fallback, requestedLang: lang, resolvedLang: FALLBACK_BIBLE_LANGUAGE }
        : null;
};

// Резолвит зачала внутри одного слота чтений дня ({ items: [...] }) — для каждого
// item с pericopeId подтягивает сам документ зачала и стихи под нужный язык,
// прикладывая результат как item.pericope. Остальные items (обычные textId)
// не трогает.
export const resolveItemsPericopes = async (db: Db, withItems: any, lang: string) => {
    if (!withItems?.items?.length) return withItems;

    const items = await Promise.all(withItems.items.map(async (item: any) => {
        const pericopeId = item.pericopeId;
        const pericope = pericopeId && ObjectId.isValid(pericopeId)
            ? await db.collection("pericopes").findOne({ _id: new ObjectId(pericopeId) })
            : item.pericope;
        if (!pericope) return item;

        const resolved = await resolvePericopeVersesWithFallback(db, pericope, lang);
        return {
            ...item,
            pericope: {
                id: pericope._id?.toString() ?? pericope.id ?? null,
                source: pericope.source,
                bookSlug: pericope.bookSlug,
                number: pericope.number ?? null,
                variant: pericope.variant ?? null,
                label: pericope.label,
                ranges: pericope.ranges,
                ...(pericope.passages ? {passages: pericope.passages} : {}),
                ...(pericope.liturgicalEnding ? { liturgicalEnding: pericope.liturgicalEnding } : {}),
                ...(pericope.liturgicalSourceUrl ? { liturgicalSourceUrl: pericope.liturgicalSourceUrl } : {}),
                ...resolved,
            },
        };
    }));

    return { ...withItems, items };
};

// Резолвит зачала сразу по всем слотам чтений дня (day/week/triodion-документ,
// уже прошедший обычную $lookup-агрегацию по TextType-полям).
export const resolveDayPericopes = async (db: Db, day: any, lang: string) => {
    if (!day) return day;

    const fieldNames = [
        "vespersProkimenon", "vigil", "kathisma1", "kathisma2", "kathisma3",
        "ipakoi", "polyeleos", "song3", "song6", "before1h", "panagia",
        "h1", "h3", "h6", "h9", "apolutikaTroparia", "before50",
        "apostleLiturgy", "gospelLiturgy", "gospelMatins", "gospelVespers",
    ];

    const resolvedEntries = await Promise.all(
        fieldNames
            .filter(field => day[field])
            .map(async field => [field, await resolveItemsPericopes(db, day[field], lang)] as const)
    );

    return { ...day, ...Object.fromEntries(resolvedEntries) };
};
