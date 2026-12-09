import { effectiveRank, effectiveRanks, statusRank, temporaryRank, effectiveMark, TEMPORARY_RANKS } from "@/lib/pomyannik/marks";
import { textLinks } from "@/lib/textLinks";
import {blocksOf,fingerprint} from '@/lib/study/core';
import { DEFAULT_BOOK_LANGUAGE } from "@/utils/bookLanguages";
import { continuousReadingView } from "@/lib/continuousReading";
import { liturgicalText } from "@/lib/liturgicalText";
import { jdnToGregorian, jdnToJulian, weekdayOf } from "@/utils/chronology";
import { baseYearLabel, kindLabel, memoryDaysOf, orderLabel } from "@/lib/saintFacts";
// Что именно уходит наружу.
//
// Здесь белые списки, а не чёрные, и это принципиально: в v1 наружу утекали
// редакторские заметки adminInfo и нормализованные копии текста для поиска — просто
// потому, что их забыли исключить. При белом списке новое внутреннее поле не утечёт
// по забывчивости: чтобы оно попало в ответ, его надо добавить сюда осознанно.
//
// Не отдаём никогда: adminInfo (заметки редактора), searchName/searchContent
// (служебные копии текста), textingPriority (очередь отекстовки), fileId.

import type { NewsPostDTO } from "@/types/dto/news";
import { pericopeVersification } from "@/utils/versification";
import { placeCoordinates } from "@/lib/places/legacy";

const id = (value: any): string | null =>
    value == null ? null : (typeof value === "string" ? value : value.toString());

const iso = (value: any): string | null => {
    if (!value) return null;
    const date = value instanceof Date ? value : new Date(value);
    return isNaN(date.getTime()) ? null : date.toISOString();
};

/**
 * Найденное песнопение. Белый список здесь не лишний, хотя @/lib/chants и так
 * складывает ответ по именованным полям: стоит однажды добавить туда что-то
 * для нужд страницы — и оно молча уйдёт наружу. Здесь этого не случится.
 */
export const chantSummary = (hit: any) => ({
    id: hit.id,
    // Фрагмент кусками: найденное отмечено флагом, а не разметкой внутри строки.
    snippet: (hit.snippet ?? []).map((part: any) => ({ text: part.text, hit: part.hit })),
    unit: hit.unit ?? null,
    // На каком языке найденное. Без этого поля славянскую стихиру не отличить
    // от румынской, а корпус четырёхъязычный.
    language: hit.language ?? null,
    ode: hit.ode ?? null,
    marker: hit.marker ?? null,
    placement: hit.placement ?? null,
    memoryId: hit.memoryId ?? null,
    memory: hit.memory ?? null,
    book: hit.book ?? null,
    month: hit.month ?? null,
    day: hit.day ?? null,
    service: hit.service ?? null,
    position: hit.position ?? null,
    tone: hit.tone ?? null,
    sign: hit.sign ?? null,
    // У строфы акафиста нет ни книги, ни дня: её адрес — имя произведения и
    // номер строфы. Без этих полей ответ про неё был бы почти пустым.
    akathist: hit.akathist ?? null,
    stanza: hit.stanza ?? null,
    stanzaKind: hit.stanzaKind ?? null,
    // Издание, откуда строка. Одно место службы печатают несколько изданий, и
    // без этого поля две строки одного места неразличимы снаружи. Просили ещё
    // при выносе поиска наружу — отдаём теперь.
    sourceBook: hit.sourceBook ?? null,
});

/**
 * Песнопение целиком — то, что обещал `sampleId` указателя зачинов.
 *
 * Обещание стояло в описании: «чтобы за ним можно было сходить в
 * /api/v2/chants». Сходить было некуда — та ручка принимает запрос, а не
 * идентификатор, и всякое вхождение зачина оставалось без текста.
 *
 * `borrowed` и `textItemId` отдаются вместе: книга печатает ирмос зачином, а
 * полный текст лежит в Ирмологии, и подставленный текст надо назвать
 * подставленным. `textItemId` при этом говорит, ЧЬЯ это строка, — по ней
 * посчитаны смещения цитат, и приложенные к чужой строке они уехали бы молча.
 */
export const chantDetail = (row: any) => ({
    id: row.id,
    text: row.text ?? "",
    borrowed: row.borrowed === true,
    textItemId: row.textItemId ?? null,
    language: row.language ?? null,
    unit: row.unit ?? null,
    marker: row.marker ?? null,
    markerAlt: row.markerAlt ?? null,
    placement: row.placement ?? null,
    /** Сколько раз строка поётся: указание книги, а не украшение. */
    repeat: row.repeat ?? 1,
    ode: row.ode ?? null,
    stanza: row.stanza ?? null,
    stanzaKind: row.stanzaKind ?? null,
    tone: row.tone ?? null,
    /** Подобен, как его напечатала книга: по нему напев выбирается прежде гласа. */
    podoben: row.podoben ?? null,
    service: row.service ?? null,
    position: row.position ?? null,
    groupLabel: row.groupLabel ?? null,
    memoryId: row.memoryId ?? null,
    memory: row.memory ?? null,
    book: row.book ?? null,
    month: row.month ?? null,
    day: row.day ?? null,
    paschaOffset: row.paschaOffset ?? null,
    weekday: row.weekday ?? null,
    memoryTone: row.memoryTone ?? null,
    sign: row.sign ?? null,
    akathist: row.akathist ?? null,
    canonId: row.canonId ?? null,
    /** Издание, откуда строка, — то же, что у находки поиска. */
    sourceBook: row.sourceBook ?? null,
});

/** Зачин в указателе: ключ, число вхождений и представительное из них. */
export const incipitSummary = (row: any) => ({
    incipit: row.incipit,
    language: row.language,
    uses: row.uses,
    // По какому именно вхождению показан текст — чтобы за ним можно было
    // сходить в /api/v2/chants и не гадать, которое из ста тридцати четырёх.
    sampleId: row.sampleId,
    text: row.text ?? "",
    unit: row.unit ?? null,
    book: row.book ?? null,
    memory: row.memory ?? null,
    akathist: row.akathist ?? null,
});

/** Одно вхождение зачина: где именно в книге оно стоит. */
const incipitWitness = (w: any) => ({
    id: w.id,
    language: w.language,
    unit: w.unit ?? null,
    ode: w.ode ?? null,
    stanza: w.stanza ?? null,
    stanzaKind: w.stanzaKind ?? null,
    marker: w.marker ?? null,
    placement: w.placement ?? null,
    tone: w.tone ?? null,
    service: w.service ?? null,
    position: w.position ?? null,
    memoryId: w.memoryId ?? null,
    memory: w.memory ?? null,
    book: w.book ?? null,
    month: w.month ?? null,
    day: w.day ?? null,
    paschaOffset: w.paschaOffset ?? null,
    weekday: w.weekday ?? null,
    akathist: w.akathist ?? null,
    canonId: w.canonId ?? null,
    sourceBook: w.sourceBook ?? null,
});

/**
 * Соответствие на другом языке — вместе с тем, на чём оно держится.
 *
 * `method` и `confidence` отдаём НАРУЖУ намеренно, а не прячем за одним флагом
 * «перевод». Клиент, которому связь нужна для сличения, обязан видеть разницу
 * между заявленным издателем (`edition`/`certain`: у AGES греческий и
 * английский слои стоят на одном ключе) и нашей догадкой по совпавшему месту
 * службы (`structure`/`candidate`), которая бывает ложной. Отдать их
 * вперемешку значило бы переложить нашу неуверенность на чужой продукт молча.
 */
const incipitCorrespondence = (t: any) => ({
    id: t.id,
    language: t.language,
    text: t.text ?? "",
    incipit: t.incipit ?? null,
    method: t.method,
    confidence: t.confidence,
    evidence: t.evidence ?? null,
});

/** Зачин целиком: все вхождения и все соответствия, разделённые по доверию. */
export const incipitDetail = (found: any) => ({
    incipit: found.incipit,
    language: found.language,
    uses: found.uses,
    text: found.text ?? "",
    borrowed: Boolean(found.borrowed),
    witnesses: (found.witnesses ?? []).map(incipitWitness),
    correspondences: {
        declared: (found.declared ?? []).map(incipitCorrespondence),
        supposed: (found.supposed ?? []).map(incipitCorrespondence),
    },
});

/** Текст в списке — без тела: именно оно раздувало ответы v1 до сотни килобайт. */
export const textSummary = (doc: any, roundelUrl: string | null = null) => ({
    id: id(doc._id ?? doc.id),
    alias: doc.alias || null,
    name: doc.name ?? "",
    description: doc.description || null,
    author: doc.author || null,
    translator: doc.translator || null,
    type: doc.type || null,
    contentType: doc.contentType || null,
    readiness: doc.readiness || null,
    bookId: id(doc.bookId),
    bookIndex: doc.bookIndex ?? null,
    dneslovId: doc.dneslovId || null,
    /**
     * Кругляш связанного святого. Чужой файл с CDN святцев; опускается, если
     * текст не привязан к святому или у записи кругляш не заведён.
     */
    ...(roundelUrl ? { roundelUrl } : {}),
    updatedAt: iso(doc.updatedAt),
});

/** Текст целиком — то, ради чего API и нужен. */
/**
 * Текст целиком.
 *
 * `coverage` — сколько слов ждут ударения и сколько уже несут его в самом
 * корпусе (`typikon-csl.accentCoverage`). Отдаётся затем, чтобы клиент знал
 * ЗАРАНЕЕ, предлагать ли показ с ударениями: `null` — текст размечен, и
 * переключателя быть не должно вовсе. Спросив об этом отдельной ручкой, клиент
 * узнавал бы ответ уже после того, как нарисовал кнопку.
 */
export const textDetail = (doc: any, coverage: { need: number; has: number } | null = null, roundelUrl: string | null = null) => ({
    ...textSummary(doc, roundelUrl),
    accents: coverage ? { need: coverage.need, has: coverage.has } : null,
    content: doc.content ?? "",
    fragments: {version:1,sourceHash:fingerprint(doc.content??""),blocks:blocksOf(doc.content??"").map(({id,hash,index})=>({id,hash,index}))},
    start: doc.start || null,
    startPhrase: doc.startPhrase || null,
    initialPriestExclamation: doc.initialPriestExclamation || null,
    poems: doc.poems || null,
    footnotes: doc.footnotes ?? [],
    quotes: doc.quotes ?? [],
    // Ссылки на скан и русский перевод — чужие материалы, поэтому именно ссылки.
    scanUrl: textLinks(doc.link)[0] || null,
    scanUrls: textLinks(doc.link),
    russianUrl: textLinks(doc.ruLink)[0] || null,
    russianUrls: textLinks(doc.ruLink),
    images: doc.images?.filter(Boolean) ?? [],
    note: doc.info || null,
    dneslovType: doc.dneslovType || null,
    dneslovEventId: doc.dneslovEventId || null,
    mentionIds: doc.mentionIds ?? [],
    csSource: Boolean(doc.csSource),
    newUi: Boolean(doc.newUi),
    bookAlias: doc.bookAlias || null,
    createdAt: iso(doc.createdAt),
});

export const verse = (doc: any) => ({
    id: id(doc._id ?? doc.id),
    chapter: doc.chapter,
    verse: doc.verse,
    content: doc.content ?? "",
    ...(doc.bookSlug ? {bookSlug: doc.bookSlug} : {}),
});

export const book = (doc: any) => ({
    id: id(doc._id ?? doc.id),
    alias: doc.alias || null,
    name: doc.name ?? "",
    author: doc.author || null,
    translator: doc.translator || null,
    description: doc.description || null,
    order: doc.order ?? null,
    // Язык, на котором книга набрана. Коды общие с корпусом typikon-rules,
    // см. @/utils/bookLanguages.
    language: doc.language || DEFAULT_BOOK_LANGUAGE,
    workKey: doc.workKey || null,
    editionTitle: doc.editionTitle || null,
    category: doc.category || null,
    textCount: Array.isArray(doc.texts) ? doc.texts.length : null,
    updatedAt: iso(doc.updatedAt),
});

export const month = (doc: any) => ({
    id: id(doc._id ?? doc.id),
    alias: doc.alias || null,
    value: doc.value ?? null,
    updatedAt: iso(doc.updatedAt),
});

export const week = (doc: any) => ({
    id: id(doc._id ?? doc.id),
    alias: doc.alias || null,
    label: doc.label ?? null,
    type: doc.type ?? null,
    value: doc.value ?? null,
    triodion: Boolean(doc.triodion),
    penticostarion: Boolean(doc.penticostration),
});

export const sign = (doc: any) => ({
    id: id(doc._id ?? doc.id),
    month: doc.month ?? null,
    date: doc.date ?? null,
    name: doc.name ?? "",
    sign: doc.sign ?? null,
    signConditional: Boolean(doc.signConditional),
    isDefault: Boolean(doc.isDefault),
    order: doc.order ?? null,
});

export const pericope = (doc: any) => ({
    id: id(doc._id ?? doc.id),
    source: doc.source ?? null,
    bookSlug: doc.bookSlug ?? null,
    number: doc.number ?? null,
    variant: doc.variant ?? null,
    label: doc.label ?? null,
    ranges: doc.ranges ?? [],
    ...(doc.passages ? {passages: doc.passages} : {}),
    ...(liturgicalText(doc.liturgicalText) ? { liturgicalText: liturgicalText(doc.liturgicalText) } : {}),
    ...(doc.liturgicalEnding ? { liturgicalEnding: doc.liturgicalEnding } : {}),
    ...(doc.liturgicalSourceUrl ? { liturgicalSourceUrl: doc.liturgicalSourceUrl } : {}),
    // В чьём счёте записаны эти ranges. Не проставлено — значит славянский:
    // зачала Типикона Русской Церкви (@/utils/versification). Отдаём наружу,
    // чтобы читающий API не гадал, номера какого издания перед ним.
    versification: pericopeVersification(doc),
    occasions: doc.occasions ?? [],
});

// --- День со слотами службы

/**
 * Один пункт слота: либо текст, либо зачало, иногда и то и другое.
 *
 * `withContent` добавляет тело текста. По умолчанию его нет, и это верно для
 * сайта: страница дня ведёт в текст ссылкой, а полсотни тел в ответе ей ни к
 * чему. Но клиент, который день ЧИТАЕТ, а не листает, иначе получает N+1
 * запросов на мобильной сети — ровно то, от чего первая версия API избавляла,
 * вкладывая тела внутрь.
 */
const slotItem = (item: any, withContent = false) => ({
    ...(item.readingAssignment ? {readingAssignment: item.readingAssignment} : {}),
    ...(continuousReadingView(item.continuousReading)
        ? { continuousReading: continuousReadingView(item.continuousReading) } : {}),
    cite: item.cite || null,
    description: item.description || null,
    statia: item.statia ?? null,
    paschal: Boolean(item.paschal),
    text: item.text?._id || item.text?.id
        ? {
            ...textSummary(item.text),
            ...(withContent
                ? {
                    content: item.text.content ?? "",
                    // Набран ли текст церковнославянской графикой: от этого
                    // зависит шрифт, и без пометы клиент выбирал бы его гаданием.
                    csSource: Boolean(item.text.csSource),
                }
                : {}),
        }
        : null,
    pericope: item.pericope
        ? {
            ...pericope(item.pericope),
            textId: id(item.pericope.textId),
            textName: item.pericope.textName ?? null,
            textAlias: item.pericope.textAlias ?? null,
            requestedLang: item.pericope.requestedLang ?? null,
            resolvedLang: item.pericope.resolvedLang ?? null,
            verses: (item.pericope.verses ?? []).map(verse),
        }
        : null,
});

/**
 * Слоты дня приходят полями по имени типа чтения (song6, polyeleos, gospelLiturgy…).
 * Наружу отдаём списком: клиенту не нужно знать имена полей заранее, а порядок
 * следования службы сохраняется.
 */
export const daySlots = (
    day: any,
    order: readonly string[],
    title: (slot: string) => string,
    withContent = false,
) =>
    order
        .filter((slot) => day?.[slot]?.items?.length)
        .map((slot) => ({
            slot,
            title: title(slot),
            items: day[slot].items.map((item: any) => slotItem(item, withContent)),
        }));

export const dayDetail = (
    day: any,
    order: readonly string[],
    title: (slot: string) => string,
    withContent = false,
) => ({
    id: id(day._id ?? day.id),
    alias: day.alias || null,
    name: day.name ?? "",
    paschal: Boolean(day.paschal),
    monthIndex: day.monthIndex ?? null,
    weekIndex: day.weekIndex ?? null,
    week: day.week ? week(day.week) : null,
    month: day.month ? month(day.month) : null,
    readings: daySlots(day, order, title, withContent),
    updatedAt: iso(day.updatedAt),
});

export const memory = (item: any) => ({
    id: item.id ?? null,
    name: item.name ?? "",
    sign: item.sign ?? null,
    signConditional: Boolean(item.signConditional),
});

/** Святой в списке дня: адрес, имя и — если заведён — кругляш. */
export const daySaint = (saint: any) => ({
    slug: saint.slug ?? null,
    name: saint.name ?? null,
    /**
     * Чужой файл с CDN святцев. Опускается, если у записи кругляш не заведён:
     * отличие «нет картинки» от «поля не существует» клиенту здесь ни к чему,
     * рисуют по наличию.
     */
    ...(saint.roundelUrl ? { roundelUrl: saint.roundelUrl } : {}),
});

/**
 * Новость наружу. Черновиков сюда не попадает — выборка их не отдаёт, — поэтому
 * состояние в ответе не нужно: всё, что видно снаружи, опубликовано.
 */
export const newsItem = (post: NewsPostDTO) => ({
    id: post.id,
    alias: post.alias,
    title: post.title,
    summary: post.summary,
    body: post.body,
    type: post.type,
    version: post.version,
    publishedAt: post.publishedAt,
    updatedAt: post.updatedAt,
});

// --- Библия ------------------------------------------------------------------
//
// Наружу отдаём обе нумерации: каноническую (по ней стих сходится с другими
// изданиями и по ней названо зачало) и родную (по ней стих ищут в самой книге).
// Клиенту, читающему одно издание, вторая не мешает; клиенту, сводящему издания,
// без первой не обойтись.

export const bibleEdition = (doc: any) => ({
    code: doc.code,
    title: doc.title,
    shortTitle: doc.shortTitle,
    language: doc.language,
    languageCode: doc.langCode,
    versification: doc.versification,
    year: doc.year ?? null,
    sourceUrl: doc.sourceLink || null,
});

export const bibleVerse = (doc: any) => ({
    id: id(doc._id ?? doc.id),
    canonRef: doc.canonRef,
    fragment: {kind:"bible",editionId:id(doc.editionId),canonId:doc.canonId??null,chapter:doc.canonChapter??doc.chapter,verse:doc.canonVerse??doc.verse,blockId:"v-"+(doc.canonVerse??doc.verse),textHash:fingerprint(doc.content??"")},
    chapter: doc.canonChapter ?? doc.chapter,
    verse: doc.canonVerse ?? doc.verse,
    // Как этот же стих пронумерован в самом издании.
    editionChapter: doc.chapter,
    editionVerse: doc.verse,
    content: doc.content ?? "",
});

// --- Именины -----------------------------------------------------------------

const imeninySaint = (saint: any) => ({
    slug: saint.slug,
    name: saint.name,
    /**
     * `guess` — имя вынуто из соборной памяти, где перечень идёт вперемешку, и
     * ошибиться там легко. Признак уходит наружу обязательно: догадка, выданная
     * за факт, здесь стоит дороже обычного — речь о том, когда человеку
     * праздновать.
     */
    confidence: saint.confidence ?? "sure",
});

const imeninyMemory = (memory: any) => ({
    date: memory.date,
    /** Подвижная память в другой год придётся на другое число. */
    movable: memory.movable,
    saint: imeninySaint(memory.item),
});

export const imeninyEntry = (entry: any, year: number, memories: any[], chosen: any) => ({
    key: entry.key,
    name: entry.name,
    /** Год, в котором разложены даты: подвижные памяти от него и зависят. */
    year,
    saints: (entry.saints ?? []).map(imeninySaint),
    memories: memories
        .slice()
        .sort((a: any, b: any) => String(a.date).localeCompare(String(b.date)))
        .map(imeninyMemory),
    /** Именины по дню рождения — только если день рождения назван. */
    nameDay: chosen ? imeninyMemory(chosen) : null,
    /**
     * Оговорка уходит вместе с ответом, а не остаётся на нашей странице: всякий,
     * кто возьмёт эту дату, обязан знать, чем она является.
     */
    caveat: "Правило «ближайшая память после дня рождения» — народный обычай, а не "
        + "устав. Церковь единого порядка не устанавливает: где-то именины назначают "
        + "по дню крещения, где-то по восьмому дню от рождения, где-то по святому, "
        + "чьё имя дали.",
});

// --- Хронология --------------------------------------------------------------

const chronologyDay = (jdn: number | null) =>
    jdn === null
        ? null
        : {
              jdn,
              /** Как записано в источнике — юлианским счётом. */
              julian: chronologyYmd(jdnToJulian(jdn)),
              /** И то же число нынешним календарём. */
              civil: chronologyYmd(jdnToGregorian(jdn)),
              weekday: weekdayOf(jdn),
          };

const chronologyYmd = (date: { year: number; month: number; day: number }) =>
    `${date.year}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`;

const chronologyCandidate = (candidate: any) => ({
    label: candidate.label,
    leto: candidate.leto,
    /** Счета эры, давшие один и тот же ответ и потому сведённые в одну строку. */
    styles: candidate.styles,
    note: candidate.note ?? null,
    /** Все семь чисел лета. */
    marks: {
        indikt: candidate.marks.indikt,
        krugSolntsu: candidate.marks.krugSolntsu,
        krugLune: candidate.marks.krugLune,
        vrutseleto: candidate.marks.vrutseleto,
        vrutseletoLetter: candidate.marks.vrutseletoLetter,
        osnovanie: candidate.marks.osnovanie,
        epakta: candidate.marks.epakta,
        klyuchGranits: candidate.marks.klyuchGranits,
        vysokosniy: candidate.marks.vysokosniy,
        pascha: chronologyDay(candidate.marks.paschaJdn),
    },
    day: chronologyDay(candidate.jdn),
    fits: candidate.fits,
    /**
     * На чём не сошлось. Голого «не подошёл» мало: перебор читают, чтобы
     * увидеть причину, а не приговор.
     */
    failedOn: candidate.failedOn ?? null,
    checks: candidate.checks,
});

export const chronologyAnswer = (
    record: any,
    span: { from: number; to: number },
    result: any,
    verdict: any,
    fixes: any[],
    ignored: string[],
) => ({
    record,
    searched: span,
    /**
     * Условия, которые назвали, но прочесть не удалось, — и потому в переборе
     * они не участвовали. Молчать об этом нельзя: ответ выглядел бы
     * подтверждённым тем, чего в нём нет.
     */
    ignored,
    verdict: { kind: verdict.kind, text: verdict.text },
    considered: result.considered,
    applied: result.applied,
    /** Условие -> скольких кандидатов оно отсеяло. */
    killed: result.killed,
    killedByDate: result.killedByDate,
    survivors: result.survivors.map(chronologyCandidate),
    /**
     * Поправки, а не «без индикта что-то есть»: какое чтение потребовалось бы на
     * месте выброшенного условия. «Читать индикт не 6, а 7, и всё сходится на
     * 1204» — довод, с которым можно идти к рукописи.
     *
     * Считаются только когда не уцелел никто: у сошедшейся записи разбирать
     * нечего.
     */
    fixes: fixes.map((fix: any) => ({
        field: fix.field,
        label: fix.label,
        stated: fix.stated ?? null,
        needed: fix.needed ?? null,
        size: fix.size ?? null,
        note: fix.note ?? null,
        candidate: chronologyCandidate(fix.candidate),
    })),
});

// --- Словарь -----------------------------------------------------------------

export const lexemeSummary = (found: any) => ({
    id: found.id,
    name: found.name,
    /** Пометы словаря как есть — «S,m,anim». Разбирать их за клиента не беремся. */
    properties: found.properties ?? "",
    pos: found.pos ?? "other",
    /** Схема склонения по книге; по ней и порождается парадигма. */
    scheme: found.scheme ?? "",
});

/**
 * Ячейка парадигмы. `stored` — выписана ли форма в словаре или порождена по
 * таблице: факт и вывод, и разница между ними стоит того, чтобы её видеть.
 */
const lexemeSlot = (slot: string, forms: any[]) => ({
    slot,
    forms: (forms ?? []).map((form: any) => ({
        value: form.value,
        stored: form.stored === true,
    })),
});

const lexemeParadigm = (kind: string, table: any, title: string | null = null, base: string | null = null) => ({
    kind,
    title,
    base,
    // Порядок ячеек — наш и осмысленный: идущему подряд его достаточно, чтобы
    // разложить таблицу, не зная наших схем.
    slots: Object.keys(table ?? {}).map(slot => lexemeSlot(slot, table[slot])),
});

export const lexemeDetail = (view: any) => {
    const paradigms: any[] = [];

    if (view.noun) paradigms.push(lexemeParadigm("noun", view.noun));
    if (view.adjective) {
        paradigms.push(lexemeParadigm("adjective-brev", view.adjective.brev));
        paradigms.push(lexemeParadigm("adjective-plen", view.adjective.plen));
    }
    if (view.verb) paradigms.push(lexemeParadigm("verb", view.verb));
    for (const participle of view.participles ?? []) {
        paradigms.push(lexemeParadigm(
            "participle-brev", participle.table.brev, participle.title, participle.base,
        ));
        paradigms.push(lexemeParadigm(
            "participle-plen", participle.table.plen, participle.title, participle.base,
        ));
    }

    return {
        id: view.id,
        name: view.name,
        scheme: view.scheme,
        pos: view.pos,
        properties: view.properties ?? [],
        /**
         * Есть ли для схемы таблица. Нет — парадигмы не будет вовсе, и остаются
         * одни выписанные формы. Сказать об этом надо: пустая таблица иначе
         * читается как «слово не склоняется».
         */
        known: view.known === true,
        paradigms,
        /** Формы словаря, не легшие ни в одну ячейку: сокращения под титлом и прочее. */
        extra: (view.extra ?? []).map((form: any) => ({
            value: form.value,
            properties: form.properties ?? "",
        })),
    };
};

// --- Досье святого -----------------------------------------------------------

const saintMemoryRow = (row: any) => ({
    memoryId: row.memoryId,
    label: row.label,
    /** Адрес памяти в месяцеслове — «16.12». */
    address: row.address ?? null,
    /** Знак службы по Типикону: им память и отличается от прочих в тот же день. */
    sign: row.sign ?? null,
});

const saintDedicationRow = (row: any) => ({
    slug: row.slug,
    short: row.short ?? null,
    label: row.label ?? null,
    /** Сколько храмов с этим посвящением в каталоге. */
    count: row.count ?? 0,
});

const saintAkathist = (row: any) => ({
    id: row.akathist_id ?? row.id ?? null,
    title: row.title ?? null,
    memory: row.memory ?? null,
    stanzas: row.stanzas ?? null,
});

export const saintDossier = (saint: any, parts: any) => ({
    slug: saint.slug ?? null,
    name: saint.name ?? saint.title ?? null,
    /** Прочие именования: варианты, прозвания, мирское имя при монашеском. */
    altNames: saint.altNames ?? [],
    kind: saint.type ?? null,
    kindLabel: kindLabel(saint.type),
    orders: (saint.orders ?? []).map((code: string) => ({ code, label: orderLabel(code) })),
    baseYear: saint.baseYear ?? null,
    baseYearLabel: baseYearLabel(saint.baseYear),
    /**
     * Дни памяти, разложенные в гражданский календарь. Переходящие у святцев
     * записаны смещением, и без разбора клиенту их не поставить.
     */
    memoryDates: memoryDaysOf(saint.memoryDates, new Date()),
    roundelUrl: saint.roundelUrl ?? null,
    images: (saint.images ?? []).map((image: any) => ({
        url: image.url,
        thumbUrl: image.thumbUrl ?? null,
        title: image.title ?? null,
    })),
    /**
     * Внешние ключи. Номеров святцев у записи бывает несколько: одно лицо,
     * разведённое календарём на две памяти.
     */
    externals: (saint.externals ?? []).map((e: any) => ({ source: e.source, id: String(e.id) })),

    memories: (parts.memories ?? []).map(saintMemoryRow),
    texts: (parts.texts ?? []).map((doc: any) => textSummary(doc)),
    mentions: (parts.mentions ?? []).map((doc: any) => textSummary(doc)),
    works: parts.works ?? null,
    /**
     * `null` — корпус певческих текстов на этом сервере не выложен, и акафисты
     * мы не смотрели вовсе. `[]` — смотрели и не нашли. Разница та же, что между
     * `corpus_unavailable` и пустой выдачей поиска.
     */
    akathists: parts.akathists === null ? null : parts.akathists.map(saintAkathist),
    dedications: (parts.dedications ?? []).map(saintDedicationRow),
    /** Только ссылка: правления князей не показываются пока и на сайте. */
    noble: parts.noble ? { id: String(parts.noble.id), name: parts.noble.name ?? null } : null,

    /**
     * Оговорка едет в ответе, потому что без неё пустой раздел читается как
     * утверждение. Связи выверены меньше чем наполовину, и «храмов нет» здесь
     * почти всегда значит «связь не проставлена».
     */
    caveat: "Пустой раздел чаще значит, что связь ещё не проставлена, чем что её нет: "
        + "памяти, посвящения и акафисты сверяются вручную, и выверена пока меньшая часть.",
});

// --- Житие святого -----------------------------------------------------------
//
// Со святцев dneslov.org — снимком из нашей базы или, если снимка нет, живым
// запросом. Житие у них одно на память, и идёт оно под первым номером записи.

const saintLifeMemo = (memo: any) => ({
    title: memo.title ?? null,
    /** Когда случилось событие, как пишут сами святцы («ок. 300», «27.11.1731»). */
    happenedAt: memo.happened_at ?? null,
    /** Текст жития в markdown — именно то, что клиент показывает как чтение. */
    description: typeof memo.description === "string" ? memo.description : "",
});

const saintLifeLink = (link: any) => ({
    id: link.id ?? null,
    url: link.url ?? null,
});

/**
 * Житие из подробностей памяти святцев (их `{slug}.json`, снятый или живой).
 *
 * Мемуары без описания опускаются: заголовок без текста жития не несёт, а первый
 * мемуар клиент печатает как чтение — пустым он быть не должен. Если описания
 * нет ни у одного, жития в каталоге нет, и это null, а не пустой ответ: ручка
 * честно ответит 404.
 */
export const saintLife = (details: any) => {
    const events = Array.isArray(details?.events) ? details.events : [];
    const candidates = [
        ...(Array.isArray(details?.memoes) ? details.memoes : []),
        ...events.flatMap((event: any) => [
            ...(Array.isArray(event.memoes) ? event.memoes : []),
            { ...event, title: event.title ?? event.titles?.[0]?.text ?? details.short_name ?? null },
        ]),
    ];
    const seen = new Set<string>();
    const memoes = candidates.map(saintLifeMemo).filter(memo => {
        const text = memo.description.trim();
        if (!text || seen.has(text)) return false;
        seen.add(text); return true;
    });
    if (!memoes.length) return null;

    return {
        slug: details?.slug ?? null,
        source: "dneslov",
        memoes,
        links: (details?.links ?? [])
            .filter((link: any) => link?.url)
            .map(saintLifeLink),
    };
};

// --- Помянник ----------------------------------------------------------------
//
// Здесь белый список нужнее, чем где-либо ещё в этом файле: наружу идут не тексты
// корпуса, а имена родни и даты смерти. `userId` и `fromUserId` не выходят
// никогда — ни в лице, ни в записке.

/**
 * Лицо помянника.
 *
 * `relation` («мама», «крёстный») ВЫХОДИТ, хотя в записку не идёт: он для того и
 * заведён, чтобы хозяин не спутал двух Николаев, и без него список лиц — это
 * список одинаковых строк. В записку его не пустит `snapshot()`, а не отбор здесь.
 */
export const pomyannikPerson = (doc: any) => ({
    id: id(doc._id ?? doc.id),
    name: doc.name ?? "",
    churchName: doc.churchName ?? null,
    kind: doc.kind ?? "living",
    sex: doc.sex ?? null,
    rank: doc.rank ?? null,
    statusRank: statusRank(doc), mark: temporaryRank(doc), activeMark: effectiveMark(doc), activeRanks: effectiveRanks(doc),
    activeRank: effectiveRank(doc),
    rankUntil: doc.rankUntil ?? null,
    relation: doc.relation ?? null,
    signature: doc.signature ?? null,
    commemorationSuffix: doc.commemorationSuffix ?? null,
    manualGenitive: doc.manualGenitive ?? null,
    manualDative: doc.manualDative ?? null,
    born: doc.born ?? null,
    baptized: doc.baptized ?? null,
    died: doc.died ?? null,
    nameDay: doc.nameDay
        ? {
            source: doc.nameDay.source ?? "auto",
            style: doc.nameDay.style ?? null,
            month: doc.nameDay.month ?? null,
            day: doc.nameDay.day ?? null,
            // Подвижная память записана смещением от Пасхи, и числа у неё нет
            // вовсе: в другой год она придётся на другое число.
            offset: doc.nameDay.offset ?? null,
            saint: doc.nameDay.saint ?? null,
        }
        : null,
    sorokoust: doc.sorokoust
        ? { from: doc.sorokoust.from, where: doc.sorokoust.where ?? null }
        : null,
    groups: doc.groups ?? [],
    groupNames: doc.groupNames ?? [],
    order: doc.order ?? 0,
});

export const upcomingEvent = (event: any) => ({
    date: event.date,
    kind: event.kind,
    personId: event.personId ?? null,
    name: event.name ?? null,
    years: event.years ?? null,
    title: event.title,
    /** День не уставный — сказать об этом обязана и выдача, а не только страница. */
    custom: event.custom ?? false,
    note: event.note ?? null,
});

export const memorialDay = (day: any) => ({
    date: day.date,
    name: day.name,
    custom: day.custom ?? false,
    note: day.note ?? null,
});

/**
 * Чин с его начертаниями.
 *
 * `cs: null` — не «нет формы», а «книгой не подтверждено»: пять помет
 * («болящий», «путешествующий», «заключённый», «непраздная», «убиенный») в
 * словаре лексем не нашлись, и придумывать за книгу церковнославянское написание
 * мы не станем. Клиент обязан донести этот `null` до записки как есть.
 */
export const rankInfo = (rank: any) => ({
    key: rank.key,
    category: TEMPORARY_RANKS.includes(rank.key) ? "temporary" : "status",
    onlySex:rank.onlySex??null,
    label: rank.label,
    genitive: rank.genitive,
    cs: rank.cs ?? null,
    feminine: rank.feminine
        ? {
            label: rank.feminine.label,
            genitive: rank.feminine.genitive,
            cs: rank.feminine.cs ?? null,
        }
        : null,
    only: rank.only ?? null,
});

export const noteKindInfo = (kind: any) => ({
    key: kind.key,
    label: kind.label,
    /** Кого можно вписать: панихида о живых не служится, молебен об усопших — тоже. */
    about: kind.about,
    /** Сколько дней длится поминовение. 0 — разовое. */
    days: kind.days,
    note: kind.note ?? "",
});

/**
 * Имя в записке.
 *
 * `slavonicSource` выходит обязательно. Без него читающий примет наш именительный
 * падеж за проверенный родительный и отдаст записку с ошибкой, которой сам бы не
 * сделал, — это худшее, что здесь возможно (см. lib/pomyannik/slavonic).
 */
export const noteName = (name: any) => ({
    name: name.name,
    churchName: name.churchName ?? null,
    slavonic: name.slavonic ?? null,
    slavonicSource: name.slavonicSource ?? null,
    kind: name.kind,
    rank: name.rank ?? null,
    marks: name.marks ?? (name.rank ? [name.rank] : []),
    sex: name.sex ?? null,
});

/**
 * Поданная записка — в том виде, в каком её читает священник.
 *
 * `fromUserId` не выходит: кто подал, читающему не нужно, а это личность третьего
 * лица. Стёртая по сроку записка приходит с пустыми именами и непустым
 * `namesCount` — «было столько-то» переживает чистку нарочно.
 */
export const zapiska = (note: any) => ({
    ...(note.part ? {part:note.part} : {}),
    ...(Array.isArray(note.partStatuses) ? {partStatuses:note.partStatuses.map((p:any)=>({part:p.part,namesCount:p.namesCount,readAt:iso(p.readAt),queueStatus:p.queueStatus,
        assignment:p.assignment?{...p.assignment,startsAt:iso(p.assignment.startsAt)}:null}))}:{}),
    id: id(note._id ?? note.id),
    kind: note.kind,
    names: (note.names ?? []).map(noteName),
    namesCount: note.namesCount ?? 0,
    span: note.span ? { from: note.span.from, to: note.span.to } : null,
    createdAt: iso(note.createdAt),
    readAt: iso(note.readAt),
    finishedAt: iso(note.finishedAt),
    sweptAt: iso(note.sweptAt),
    queueStatus: note.queueStatus ?? null,
    assignment: note.assignment ? { serviceId: note.assignment.serviceId,
        startsAt: iso(note.assignment.startsAt), timeZone: note.assignment.timeZone,
        title: note.assignment.title, place: note.assignment.place,
        donationDetails: note.assignment.donationDetails } : null,
});

// --- Каноны, акафисты, молитвы ------------------------------------------------
//
// Три раздела певческого корпуса, до сих пор жившие только страницами сайта.
// Белый список здесь тот же, что и везде, и нужен он не меньше: строки корпуса
// несут служебные поля разбора (`parsing_confidence`, `slot_key`), которым
// наружу незачем.

/** Канон в перечне. */
export const canonSummary = (row: any) => ({
    id: row.id,
    /** Кому канон: метка памяти, под которой он напечатан. */
    memory: row.memory ?? null,
    memoryId: row.memoryId ?? null,
    book: row.book ?? null,
    month: row.month ?? null,
    day: row.day ?? null,
    paschaOffset: row.paschaOffset ?? null,
    weekday: row.weekday ?? null,
    /** Глас памяти (у Октоиха) — не то же, что глас самого канона. */
    memoryTone: row.memoryTone ?? null,
    tone: row.tone ?? null,
    /**
     * Надписание, КАК НАПЕЧАТАНО книгой, и лицо, с которым оно отождествлено, —
     * порознь. Напечатанное есть свидетельство, отождествление — вывод из него,
     * и вывод бывает неверен. Где отождествления нет, остаётся надписание:
     * гадать за книгу мы не станем.
     */
    creator: row.creator ?? null,
    author: row.author ?? null,
    authorCentury: row.authorCentury ?? null,
    /** Каким свидетелем отождествлено: надписание, греческий подлинник, документ. */
    authorMethod: row.authorMethod ?? null,
    acrostic: row.acrostic ?? null,
    service: row.service ?? null,
    role: row.role ?? null,
    /**
     * Служебный (при памяти) или молебный (молитвослова, по потребе). У
     * молебного нет ни памяти, ни роли: адресуется canonKey.
     */
    kind: row.kind ?? null,
    canonKey: row.canonKey ?? null,
    /**
     * Язык издания. Без него английский канон в перечне неотличим от
     * славянского: подписи у них одни и те же, а текст — на разных языках.
     */
    language: row.language ?? null,
    /** Сколько песней и сколько строк — чтобы перечень был осязаем без открытия. */
    odes: row.odes ?? 0,
    items: row.items ?? 0,
});

const canonLine = (line: any) => ({
    unit: line.unit ?? null,
    /**
     * Пусто, когда ссылку разрешить не удалось: `lib/canons` подставляет туда
     * саму ссылку, чтобы страница не показала пустоту, но опознаватель
     * `he.h.m2.heHE.DefteLaoi`, напечатанный уставным кеглем, — не песнопение.
     * Клиенту честнее сказать словами, что текста в корпусе нет.
     */
    text: line.reference ? "" : (line.text ?? ""),
    /**
     * Текста своего нет — он взят по ссылке. Книги печатают ирмос зачином
     * («Ирмо́с: Христо́с ражда́ется:»), а полный текст лежит в Ирмологии или в
     * соседнем каноне; неподписанный, он выдавался бы за напечатанный здесь.
     */
    borrowed: line.borrowed === true,
    /**
     * Ссылка, которую разрешить не удалось. Отдаётся, чтобы клиент мог
     * показать её мелко и как отсылку, а не как строку песнопения.
     */
    reference: line.reference ?? null,
    marker: line.marker ?? null,
    /** Сколько раз поётся: «Ирмо́с по два́жды» — указание книги, а не украшение. */
    repeat: line.repeat ?? 1,
});

/**
 * Канон целиком.
 *
 * **Номер песни — тот, что стоит в книге, а не порядковый.** Второй песни нет
 * ни у кого, кроме Великого канона, а трипеснцы Триоди несут три и меньше:
 * «Песнь 3» после «Песни 1» — это как напечатано, а не пропуск разбора.
 * Перенумеровав их подряд, клиент «починит» пропуск, которого нет.
 */
export const canonDetail = (row: any) => ({
    ...canonSummary(row),
    odesList: (row.odesList ?? []).map((ode: any) => ({
        ode: ode.ode,
        irmos: (ode.irmos ?? []).map(canonLine),
        troparia: (ode.troparia ?? []).map(canonLine),
    })),
});

/** Акафист в перечне. */
export const akathistSummary = (row: any) => ({
    id: row.id,
    title: row.title ?? "",
    /**
     * Кому акафист. Не памяти и не святому одно вместо другого: акафист
     * Богородице пред иконой обращён к иконе, а не к лицу святцев. `inoe` —
     * не отговорка, а то, что стоит в источнике: Кресту, Ангелам, ко
     * Причащению, о упокоении и покаянный.
     */
    subjectKind: row.subjectKind ?? null,
    /**
     * `ustavny` — положен уставом; таких один. Прочие собраны ради корпуса и в
     * сборку служб не идут, и раздел, умолчавший об этом, читался бы как устав.
     */
    status: row.status ?? null,
    dneslovId: row.dneslovId ?? null,
    memoryId: row.memoryId ?? null,
    memory: row.memory ?? null,
    stanzas: row.stanzas ?? 0,
    /** Проимиев бывает несколько, и счёт у них свой, сквозной по ним. */
    prooimia: row.prooimia ?? 0,
});

const akathistStanza = (line: any) => ({
    /** Порядок чтения; он же порядок показа. */
    index: line.index,
    /**
     * Проимий или строфа акростиха. Различает именно это поле, а не номер:
     * акростишный «кондак 2» и второй проимий — разные строки с одним числом.
     */
    kind: line.kind ?? null,
    unit: line.unit ?? null,
    stanza: line.stanza ?? null,
    /**
     * Буква краегранесия. У Великого акафиста двадцать четыре строфы идут по
     * греческому алфавиту, и это не украшение: недостающая буква значит
     * потерянную строфу.
     */
    letter: line.letter ?? null,
    text: line.text ?? "",
});

/** Акафист целиком, вместе с молитвами, что печатаются при нём. */
export const akathistDetail = (row: any, prayers: any[] = []) => ({
    ...akathistSummary(row),
    /** Рефрен: им кончается каждая строфа своего рода, по нему акафист и опознают. */
    refrainIkos: row.refrainIkos ?? null,
    refrainKontakion: row.refrainKontakion ?? null,
    sourceBook: row.sourceBook ?? null,
    sourceUrl: row.sourceUrl ?? null,
    stanzasList: (row.lines ?? []).map(akathistStanza),
    /**
     * Молитва при акафисте — не строфа: у неё нет ни номера, ни места в
     * акростихе, и живёт она своей сущностью. Но печатается здесь же, и
     * читателю нужна здесь же.
     */
    prayers: prayers.map(prayerSummary),
});

/**
 * Место: то, что помечено в тексте географическим именем.
 *
 * Белым списком, как и всё прочее здесь: коллекция `places` ведётся руками, и
 * поле, заведённое для редактора, ушло бы наружу само собой.
 *
 * Долгота и широта могут отсутствовать, и это не изъян записи: у «пустыни
 * Иорданской» точки нет, а у Иерусалима есть.
 */
export const placeDetail = (row: any) => ({
    id: row.id ?? null,
    name: row.name ?? null,
    alias: row.alias ?? null,
    description: row.description ?? null,
    /** Как ещё называется: по ним место и находят в тексте. */
    synonyms: row.synonyms ?? [],
    /** Куда посмотреть ещё: внешние ссылки, заведённые редактором. */
    links: (row.links ?? []).map((link: any) => ({
        text: link.text ?? null,
        url: link.url ?? null,
    })),
    // Точка берётся из `location` (GeoJSON), а у записей до миграции — из
    // строковых полей. Не разобралось — `null`: точка, которой нет, честнее
    // точки посреди Атлантики.
    ...(placeCoordinates(row) ?? { latitude: null, longitude: null }),
    /** Адрес страницы на сайте: /places/{slug}. */
    slug: row.slug ?? null,
    /** Род: settlement, region, mountain, river… */
    kind: row.kind ?? null,
    /** Состояние: extant, ruins, lost, uncertain. */
    status: row.status ?? null,
    /** Имена по эпохам: язык, роль, годы (до Р. Х. — отрицательные) и источник. */
    names: (row.names ?? []).map((n: any) => ({
        name: n.name,
        transliteration: n.transliteration ?? null,
        lang: n.lang,
        role: n.role,
        from: n.from ?? null,
        to: n.to ?? null,
        source: n.source,
    })),
    periods: (row.periods ?? []).map((p: any) => ({ label: p.label, from: p.from ?? null, to: p.to ?? null, source: p.source })),
    /** Ключи во внешних базах: wikidata, pleiades, openbible, nikifor (алиас статьи в корпусе). */
    externals: (row.externals ?? []).map((e: any) => ({ source: e.source, id: e.id })),
});

/**
 * Место в перечне.
 *
 * Принимает и запись из базы, и строку указателя (`IndexPlace`), у которой точка
 * лежит парой `point` в порядке GeoJSON — долгота раньше широты. Перепутать их
 * молча легче всего именно здесь, поэтому распаковка одна и на виду.
 */
export const placeSummary = (row: any) => ({
    id: row.id ?? null,
    slug: row.slug ?? null,
    name: row.name ?? null,
    kind: row.kind ?? null,
    status: row.status ?? null,
    ...(placeCoordinates(row)
        ?? (Array.isArray(row.point)
            ? { latitude: row.point[1], longitude: row.point[0] }
            : { latitude: null, longitude: null })),
    /** Подтверждённых упоминаний в Писании; по нему же идёт отбор `scripture=1`. */
    scripture: row.scripture ?? 0,
});

// --- Упоминания места: что о нём знает корпус
//
// БЕЛЫЙ СПИСОК ЗДЕСЬ ВАЖНЕЕ ОБЫЧНОГО. В `place_mentions` рядом с самим
// упоминанием лежат `method`, `osis`, `match`, `reviewedAt` и `status`; утёкший
// наружу `status` выдал бы несверенные машинные догадки за факт. Наружу идёт
// только принятое, и только то, что читателю показывают.

/** Сосед по отождествлению или преемству. */
export const placeRelationRef = (row: any) => ({
    direction: row.direction,
    type: row.type,
    confidence: row.confidence,
    score: row.score ?? null,
    source: row.source ?? null,
    other: {
        id: row.other?.id ?? null,
        /** `null` — страница соседа скрыта: показывать его именем, но без перехода. */
        slug: slugFromHref(row.other?.href),
        name: row.other?.name ?? null,
        kind: row.other?.kind ?? null,
        status: row.other?.status ?? null,
        ...(Array.isArray(row.other?.location?.coordinates)
            ? { latitude: row.other.location.coordinates[1], longitude: row.other.location.coordinates[0] }
            : { latitude: null, longitude: null }),
    },
});

/** Адрес места из ссылки вида `/places/<адрес>`; `null`, если ссылки нет. */
const slugFromHref = (href: unknown): string | null =>
    typeof href === "string" ? href.replace(/^\/places\//, "") : null;

/** Текст корпуса, где место названо. */
export const placeTextRef = (row: any) => ({
    id: row.id ?? null,
    alias: row.alias ?? null,
    name: row.name ?? null,
    book: row.book ?? null,
});

/** Книга Писания со счётом стихов: сами стихи — отдельной ручкой. */
export const placeScriptureBook = (book: any, abbr: string | null) => ({
    canonId: book.canonId,
    name: book.name,
    abbr,
    verses: book.verses.length,
});

/** Стих Писания, где место названо. */
export const placeVerse = (row: any) => ({
    canonId: row.canonId,
    abbr: row.abbr ?? null,
    canonRef: row.canonRef,
    chapter: row.chapter,
    verse: row.verse,
    context: row.context ?? "",
});

/** Песнопение, где место названо. */
export const placeChantRef = (row: any) => ({
    id: row.id ?? null,
    unit: row.unit ?? null,
    memory: row.memory ?? null,
    context: row.context ?? "",
});

/** Святой, в чтениях к памяти которого место названо. */
export const placeSaintRef = (row: any) => ({
    dneslovId: row.dneslovId ?? null,
    slug: typeof row.href === "string" ? row.href.replace(/^\/saints\//, "") : null,
    name: row.name ?? null,
    texts: row.texts ?? 0,
});

/**
 * Оговорка к разделу святых. Приходит с сервера, а не пишется клиентом: связь
 * выведена, а не размечена, и назвать её родиной или кафедрой было бы неправдой.
 */
export const PLACE_SAINTS_CAVEAT =
    "Место названо в чтениях к памяти этих святых — в житии, в похвальном слове. "
    + "Это не обязательно родина, кафедра или место кончины: в житии называют и те "
    + "места, где святой не бывал.";

/**
 * Обязательная ссылка на источники сведений о местах.
 *
 * Не вежливость, а условие лицензий (см. LICENSE-CORPUS.md): OpenBible — CC BY
 * 4.0, Pleiades — CC BY 3.0, Wikidata — CC0. Отдаётся строкой, чтобы всякий, кто
 * показывает эти сведения, показал и её, — и чтобы формулировка была одна.
 */
export const PLACES_ATTRIBUTION =
    "Места: OpenBible.info Bible Geocoding (CC BY 4.0), Pleiades (CC BY 3.0), "
    + "Wikidata (CC0); сведение, сверка со славянским текстом и правка — проект «Уставные чтения».";

/** Молитва в перечне. */
export const prayerSummary = (row: any) => ({
    id: row.id,
    /** Двести тридцать пять из тысячи подписаны просто «Моли́тва». */
    title: row.title ?? null,
    /** При ком она: при памяти, при акафисте, при каноне. */
    kind: row.kind ?? null,
    owner: row.owner ?? null,
    ownerId: row.ownerId ?? null,
    seq: row.seq ?? 1,
    incipit: row.incipit ?? null,
});

/** Молитва целиком. */
export const prayerDetail = (row: any, siblings: any[] = []) => ({
    ...prayerSummary(row),
    text: row.text ?? "",
    language: row.language ?? null,
    sourceBook: row.sourceBook ?? null,
    sourceUrl: row.sourceUrl ?? null,
    /**
     * Что напечатано здесь же — при том же акафисте или той же памяти. Только
     * подпись и порядок: род и владелец у них те же, что у этой, и повторять их
     * по разу на соседа незачем.
     */
    siblings: siblings.map((row: any) => ({
        id: row.id,
        title: row.title ?? null,
        seq: row.seq ?? 1,
    })),
});

// --- Молитвослов: поимённые молитвы и келейные последования -----------------
//
// Тексты — из fixed_texts корпуса typikon-rules (книга molitvoslov), и белый
// список здесь нужен ровно настолько, чтобы ответ не нёс служебных полей
// вхождения: подстановка имён происходит ДО сериализатора, и наружу идёт
// уже готовый текст.

/**
 * Одна поимённая молитва. `id` — адрес строки в корпусе (text_id): по нему
 * приложение отличит «та же молитва, другой язык» от новой. Подпись есть не
 * у всякой: у всего помянника одна общая («О живых»), и повторять её на
 * каждой строке смысла нет.
 */
export const namedPrayer = (row: any) => ({
    id: row.id ?? null,
    title: row.title ?? null,
    text: row.text ?? "",
});

/**
 * Строка келейного последования. `note` — указание книги («Прочесть
 * трижды»), а не текст: читать его как молитву — значит поклониться словам
 * составителя. Строка несёт либо text, либо note, либо и то и другое.
 */
export const posledovanieRow = (row: any) => ({
    label: row.label ?? null,
    lead: row.lead ?? null,
    repeatCount: row.repeatCount ?? null,
    poklon: row.poklon ?? null,
    note: row.note ?? null,
    text: row.text ?? null,
});
