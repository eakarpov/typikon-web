import { rulesDb } from "@/lib/rulesDb";
import { normalizeQuery } from "@/lib/search";

// Указатель канонов корпуса typikon-rules и сборка канона по песням.
//
// Это не поиск по песнопениям (@/lib/chants), и устроено иначе. Там единица
// выдачи — одна строка книги, найденная по слову внутри неё; здесь единица —
// ЦЕЛЫЙ КАНОН, и ищут его не по тексту, а по тому, кому он: «Николаю
// Чудотворцу», «Иоанна Дамаскина». Поэтому и запрос идёт не по FTS, а по
// метке памяти и имени творца.
//
// ПОЧЕМУ ОТБОР ПО ИМЕНИ ИДЁТ В JS, А НЕ В SQL. Метки памятей набраны с
// ударениями («Васи́лия Вели́каго»), и LIKE по ним не работает: «Василия» не
// совпадёт ни с чем. Снять ударения средствами SQLite нечем — FTS5 умеет это
// только внутри своего индекса, а индекса по memories нет и заводить его ради
// 1519 строк не стоит. Канонов всего 1646, весь список весит около двухсот
// килобайт и собирается за 20 мс, поэтому забираем его целиком и отбираем
// уже здесь, нормализуя обе стороны одинаково.
//
// Тем же normalizeQuery, которым НЕЛЬЗЯ было пользоваться в @/lib/chants, —
// и разница ровно в симметрии. Там нормализовалась только одна сторона
// (запрос), а вторая лежала в индексе как есть, и «й» после NFD превращалось
// в «и», ломая треть корпуса. Здесь через ту же нормализацию проходят и
// запрос, и метка, так что «Радуйся» и «Ра́дуйся» сходятся в «радуися» оба.

export interface CanonFilters {
    q?: string | null;
    book?: string | null;
    tone?: number | null;
    service?: string | null;
    role?: string | null;
    /** 'sluzhebny' | 'molebny' — службеный (при памяти) или молебный (по потребе). */
    kind?: string | null;
}

export interface CanonRow {
    id: string;
    /** Кому канон: метка памяти, под которой он напечатан. У молебного
     *  канона памяти нет — он поётся «по потребе» — и здесь null. */
    memory: string | null;
    memoryId: string | null;
    book: string | null;
    month: number | null;
    day: number | null;
    paschaOffset: number | null;
    weekday: string | null;
    /** Глас памяти (у Октоиха) — не то же, что глас самого канона. */
    memoryTone: number | null;
    tone: number | null;
    /** Надписание, КАК НАПЕЧАТАНО книгой: «Творе́ние Ио́сифово.] Гла́с 3.» */
    creator: string | null;
    /** Лицо, с которым это надписание отождествлено, — если отождествлено. */
    author: string | null;
    authorCentury: string | null;
    /** Каким свидетелем: надписание книги, греческий подлинник, документ... */
    authorMethod: string | null;
    acrostic: string | null;
    service: string;
    role: string | null;
    /**
     * 'sluzhebny' — служба памяти; 'molebny' — молебный канон молитвослова
     * (покаянный, молебный Богородице, Ангелу Хранителю, ко Причащению).
     * Молебный ни памяти, ни места в службе не имеет: адресуется canon_key
     * и читается по потребе.
     */
    kind: string;
    /** Ключ молебного канона ('kanon-pokayanny'); у служебного — null. */
    canonKey: string | null;
    /**
     * Язык издания, из которого канон взят. Корпус шестиязычен, и без этого
     * поля английский канон в перечне неотличим от славянского: метка памяти,
     * книга и служба у них подписаны одинаково, а текст внутри — на разных
     * языках.
     */
    language: string;
    odes: number;
    items: number;
}

export interface CanonSearchResult {
    items: CanonRow[];
    total: number;
}

// Слой авторства появился в корпусе позже самого корпуса, и выложен он не на
// всяком сервере: rules-db-release.sh везёт файл целиком, но выкладка могла
// отстать от сборки. Спрашивать вью, которого нет, — уронить раздел канонов
// ради подписи под ним, поэтому запрос собирается по факту.
let authorsAvailable: boolean | undefined;
const hasAuthors = (db: any): boolean => {
    if (authorsAvailable === undefined) {
        authorsAvailable = !!db.prepare(
            "SELECT 1 FROM sqlite_master WHERE type = 'view' AND name = 'work_authors'",
        ).get();
    }
    return authorsAvailable;
};

// Автор берётся из work_authors, а не из canons.creator: в creator лежит
// надписание, как его напечатала книга, — с гласом, скобками и в двадцати
// написаниях на пять лиц («Творе́ние Ио́сифово», «ки́р ио́сифа»). Вью же
// отдаёт разрешённое лицо: старшего из свидетелей, какие о каноне есть.
const AUTHOR_JOIN = `
    LEFT JOIN works w ON w.canon_id = c.canon_id
    LEFT JOIN work_authors wa ON wa.work_id = w.work_id`;
const AUTHOR_COLUMNS = `, wa.person_label AS author, wa.method AS author_method,
           (SELECT century FROM persons WHERE person_id = wa.person_id) AS author_century`;

const listSql = (withAuthors: boolean) => `
    SELECT c.canon_id, m.label AS memory, m.memory_id, m.book, m.month, m.day,
           m.pascha_offset, m.weekday, m.tone AS memory_tone,
           c.tone, c.creator, c.acrostic, c.service, c.role, c.language,
           c.kind, c.canon_key,
           count(DISTINCT ci.ode) AS odes, count(ci.item_id) AS items
           ${withAuthors ? AUTHOR_COLUMNS : ""}
    FROM canons c
    LEFT JOIN memories m ON m.memory_id = c.memory_id
    LEFT JOIN content_items ci ON ci.canon_id = c.canon_id
    ${withAuthors ? AUTHOR_JOIN : ""}
    GROUP BY c.canon_id
    ORDER BY (m.memory_id IS NULL), m.book, m.month, m.day, m.pascha_offset, m.tone, c.rowid`;

const rowOf = (r: any): CanonRow => ({
    id: r.canon_id,
    memory: r.memory ?? null,
    memoryId: r.memory_id ?? null,
    book: r.book ?? null,
    month: r.month ?? null,
    day: r.day ?? null,
    paschaOffset: r.pascha_offset ?? null,
    weekday: r.weekday ?? null,
    memoryTone: r.memory_tone ?? null,
    tone: r.tone ?? null,
    creator: r.creator ?? null,
    author: r.author || null,
    authorCentury: r.author_century ?? null,
    authorMethod: r.author_method ?? null,
    acrostic: r.acrostic ?? null,
    service: r.service,
    role: r.role ?? null,
    kind: r.kind ?? "sluzhebny",
    canonKey: r.canon_key ?? null,
    language: r.language ?? "cu_gr",
    odes: r.odes ?? 0,
    items: r.items ?? 0,
});

/** По чему ищем имя: кому канон, чьё творение, какое краегранесие.
 *  Имя лица — рядом с напечатанным надписанием, а не вместо него: «Иосиф
 *  Песнописец» и «Ио́сифово» должны находить один и тот же канон. */
const haystack = (row: CanonRow) =>
    normalizeQuery([row.memory, row.creator, row.author, row.acrostic]
        .filter(Boolean).join(" "));

export const listCanons = (
    filters: CanonFilters = {},
    limit = 25,
    offset = 0,
): CanonSearchResult | null => {
    const db = rulesDb();
    if (!db) return null;

    let rows = (db.prepare(listSql(hasAuthors(db))).all() as any[]).map(rowOf);

    if (filters.book) rows = rows.filter(r => r.book === filters.book);
    if (filters.tone) rows = rows.filter(r => r.tone === filters.tone);
    if (filters.service) rows = rows.filter(r => r.service === filters.service);
    if (filters.role) rows = rows.filter(r => r.role === filters.role);
    if (filters.kind) rows = rows.filter(r => r.kind === filters.kind);

    const q = normalizeQuery(filters.q || "");
    if (q) {
        // Все слова запроса, а не фраза: «дамаскина николаю» должно находить
        // канон Николаю творения Дамаскина, хотя рядом эти слова нигде не стоят.
        const words = q.split(" ").filter(Boolean);
        rows = rows.filter(r => {
            const hay = haystack(r);
            return words.every(w => hay.includes(w));
        });
    }

    return { total: rows.length, items: rows.slice(offset, offset + limit) };
};

export interface CanonFacets {
    books: string[];
    tones: number[];
    services: string[];
    roles: string[];
}

/** Чем можно сузить. Как и у песнопений — из самого корпуса, не списком в коде. */
export const canonFacets = (): CanonFacets | null => {
    const db = rulesDb();
    if (!db) return null;
    const column = <T>(sql: string): T[] =>
        (db.prepare(sql).all() as any[]).map(r => Object.values(r)[0]).filter(v => v !== null) as T[];
    return {
        books: column<string>("SELECT DISTINCT book FROM memories ORDER BY book"),
        tones: column<number>("SELECT DISTINCT tone FROM canons WHERE tone IS NOT NULL ORDER BY tone"),
        services: column<string>("SELECT DISTINCT service FROM canons ORDER BY service"),
        roles: column<string>("SELECT DISTINCT role FROM canons WHERE role IS NOT NULL ORDER BY role"),
    };
};

export interface CanonLine {
    itemId: number;
    unit: string;
    text: string;
    /** Текста своего нет — он взят по ссылке (Ирмологий или соседний канон). */
    borrowed: boolean;
    /**
     * Ссылка, которую разрешить не удалось. Греческий слой ссылается на
     * Ирмологий, которого в корпусе нет: 2697 строк из 2718 неразрешённых —
     * оттуда. Опознаватель — не песнопение, и клиент вправе сказать об этом
     * словами вместо того, чтобы печатать его читателю.
     */
    reference: string | null;
    marker: string | null;
    repeat: number;
}

export interface CanonOde {
    ode: number;
    irmos: CanonLine[];
    troparia: CanonLine[];
}

export interface CanonDetail extends CanonRow {
    odesList: CanonOde[];
}

export const getCanon = (id: string): CanonDetail | null => {
    const db = rulesDb();
    if (!db) return null;

    const withAuthors = hasAuthors(db);
    const head = db.prepare(`
        SELECT c.canon_id, m.label AS memory, m.memory_id, m.book, m.month, m.day,
               m.pascha_offset, m.weekday, m.tone AS memory_tone,
               c.tone, c.creator, c.acrostic, c.service, c.role, c.language,
               c.kind, c.canon_key,
               (SELECT count(DISTINCT ode) FROM content_items WHERE canon_id = c.canon_id) AS odes,
               (SELECT count(*) FROM content_items WHERE canon_id = c.canon_id) AS items
               ${withAuthors ? AUTHOR_COLUMNS : ""}
        FROM canons c LEFT JOIN memories m ON m.memory_id = c.memory_id
        ${withAuthors ? AUTHOR_JOIN : ""}
        WHERE c.canon_id = ?`).get(id) as any;
    if (!head) return null;

    // Ссылки разрешаем здесь же, как это делает сборка устава
    // (typikon-rules/src/assemble.py): книги печатают ирмос зачином
    // («Ирмо́с: Христо́с ражда́ется:»), а полный текст лежит в Ирмологии или в
    // соседнем каноне. Показать зачин вместо ирмоса значило бы показать
    // отсылку вместо песнопения.
    const lines = db.prepare(`
        SELECT ci.item_id, ci.ode, ci.content_unit, ci.marker, ci.repeat_count,
               ci.text, f.text AS from_dictionary, o.text AS from_item, ci.ref_id
        FROM content_items ci
        LEFT JOIN fixed_texts f ON f.text_id = ci.ref_text_id
        LEFT JOIN content_items o ON o.item_id = ci.ref_item_id
        WHERE ci.canon_id = ? ORDER BY ci.ode, ci.item_index, ci.item_id`).all(id) as any[];

    const odes = new Map<number, CanonOde>();
    for (const l of lines) {
        const ode = odes.get(l.ode) ?? { ode: l.ode, irmos: [], troparia: [] };
        odes.set(l.ode, ode);
        const resolved = l.from_dictionary ?? l.from_item ?? null;
        const line: CanonLine = {
            itemId: l.item_id,
            unit: l.content_unit,
            // Ничего не нашлось ни своим текстом, ни по ссылке — показываем
            // саму ссылку. Пустая строка читалась бы как «песнопения нет»,
            // тогда как оно есть, просто мы его пока не разрешили.
            text: l.text ?? resolved ?? (l.ref_id ? `→ ${l.ref_id}` : ""),
            borrowed: l.text === null && resolved !== null,
            reference: l.text === null && resolved === null ? (l.ref_id ?? null) : null,
            marker: l.marker ?? null,
            repeat: l.repeat_count ?? 1,
        };
        (l.content_unit === "irmos" ? ode.irmos : ode.troparia).push(line);
    }

    return {
        ...rowOf(head),
        odesList: [...odes.values()].sort((a, b) => a.ode - b.ode),
    };
};
