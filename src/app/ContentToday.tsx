'use client';
import {useEffect, useState, type ReactNode} from "react";
import {ArrowLongRightIcon, ArrowLongLeftIcon} from "@heroicons/react/20/solid";
import {TextType, valueTitle} from "@/utils/texts";
import type {IPartItem} from "@/types/dto/common";
import Link from "next/link";
import {formatDateISO, getZeroedNumber} from "@/utils/dates";
import {bibleBook} from "@/utils/bibleBooks";
import {pericopeRangeHref, pericopeRangeLabel} from "@/utils/pericopeLinks";
import type {IVerseRange} from "@/utils/verses";
import {dayHref, withDayContext} from "@/utils/dayLinks";
import {civilAt, parseCivilDate} from "@/lib/menology";
import type { ReadingAssignment } from "@/lib/tipikonReadings";
import { ReadingMemoryLinks } from "@/app/components/ReadingAssignmentHeader";

// Виджет работает с "церковной" датой (today, уже сдвинута на -13 дней относительно
// реальной, см. getTodayDate). Триодь и /calculator/[date] считаются от реальной
// (григорианской) даты, поэтому для ссылок и запроса к /api/calc сдвиг возвращается обратно.
const toRealDate = (churchDate: Date) => new Date(+churchDate + 1000 * 60 * 60 * 24 * 13);

export interface IPartItemWithText extends IPartItem {
    readingAssignment?: ReadingAssignment;
    statia: number|null;
    text?: {
        _id: string;
        name: string;
        book?: {name?: string};
        importedFrom?: {readingNumber?: number; startZachalo?: string | number; endZachalo?: string | number};
    } | null;
    pericope?: {
        label: string;
        source: string;
        bookSlug: string;
        ranges?: IVerseRange[];
        passages?: {bookSlug: string; ranges: IVerseRange[]}[];
        editionCode?: string | null;
    };
}

export interface WithTextItems {
    items: IPartItemWithText[];
    joined?: boolean;
}

interface IContentMeta {
    item: Partial<Record<TextType, WithTextItems | null>> & {matinsApostol?: "displaced"};
    today: Date;
    dayContext?: DayContext;
}

type DayContext = { date: string; ustav: string };
const contextualHref = (href: string, context?: DayContext) =>
    context ? withDayContext(href, context.date, context.ustav) : href;

// Паремии вечерни записаны в поле прокимна, а великопостные паремии — также на часах.
const PAREMIA_SLOTS = [
    TextType.H1, TextType.H3, TextType.H6, TextType.H9,
    TextType.VESPERS_PROKIMENON, TextType.GOSPEL_VESPERS,
] as const;

const ReadingGroup = ({ title, children }: { title: string; children: ReactNode }) => (
    <div className="font-serif flex flex-col">
        <span className="text-red-700">{title}:</span>
        {children}
    </div>
);

const RenderItem = ({ data, type, context }: { data?: WithTextItems | null; type: TextType; context?: DayContext }) => {
    const items = data?.items?.filter(item => item.text?._id);
    if (!items?.length) return null;

    return (
        <ReadingGroup title={`${valueTitle(type) ?? type}${data?.joined ? " · две части" : ""}`}>
            {items.map((item, index) => {
                const text = item.text;
                const {readingNumber, startZachalo, endZachalo} = text?.importedFrom ?? {};
                const metadata = [
                    text?.book?.name,
                    readingNumber && `Чтение № ${readingNumber}`,
                    startZachalo && `Начало зачала ${startZachalo}`,
                    endZachalo && endZachalo !== startZachalo && (!data?.joined || index === items.length - 1)
                        && `Окончание зачала ${endZachalo}`,
                ].filter(Boolean);
                return (
                    <span key={`${text?._id}-${index}`}>
                        {text?.name ? <Link href={contextualHref(
                            `/reading/${text._id}${context && item.statia ? `?statia=${item.statia}` : ""}`,
                            context,
                        )}>
                            {text.name} {item.statia ? `[Статия ${item.statia}]` : ""}
                        </Link> : <span>Карточка чтения недоступна</span>}
                        {context && metadata.length > 0 && <span className="block text-xs text-slate-600">{metadata.join(" · ")}</span>}
                    </span>
                );
            })}
        </ReadingGroup>
    )
}

const ScriptureReading = ({ data, type, title, context }: {
    data?: WithTextItems | null;
    type: TextType;
    title?: string;
    context?: DayContext;
}) => {
    const readings = (data?.items ?? []).flatMap(({ pericope, readingAssignment }, index) => {
        const first = pericope?.ranges?.[0];
        const book = pericope && bibleBook(pericope.bookSlug);
        if (!pericope || !first || !book) return [];

        const passages = pericope.passages ?? [{bookSlug: pericope.bookSlug,
            ranges: pericope.source === "paremia" ? pericope.ranges ?? [] : [first]}];
        const ranges = passages.flatMap(passage => passage.ranges.map(range => ({bookSlug: passage.bookSlug, range})));
        return [<span key={index}>
            {readingAssignment && <span className="block text-xs text-slate-600">
                <ReadingMemoryLinks assignment={readingAssignment} />
            </span>}
            {pericope.passages && <span>{pericope.label} · </span>}
            {ranges.map(({bookSlug, range}, part) => (
                <span key={part}>
                    {part > 0 && ", "}
                    <Link href={contextualHref(pericopeRangeHref(bookSlug, range, pericope.editionCode), context)}>
                        {pericope.source === "paremia" || pericope.passages
                            ? `${bibleBook(bookSlug)?.abbr ?? bookSlug}. ${pericopeRangeLabel(range)}`
                            : pericope.label}
                    </Link>
                </span>
            ))}
        </span>];
    });
    if (!readings.length) return null;
    return <ReadingGroup title={title ?? valueTitle(type) ?? type}>{readings}</ReadingGroup>;
};

const MatinsReadingGroups = ({item, context}: {item: IContentMeta["item"]; context?: DayContext}) => <>
    <RenderItem context={context} data={item.kathisma1} type={TextType.KATHISMA_1} />
    <RenderItem context={context} data={item.kathisma2} type={TextType.KATHISMA_2} />
    <RenderItem context={context} data={item.kathisma3} type={TextType.KATHISMA_3} />
    <RenderItem context={context} data={item.ipakoi} type={TextType.IPAKOI} />
    <RenderItem context={context} data={item.polyeleos} type={TextType.POLYELEOS} />
    <ScriptureReading context={context} data={item.gospelMatins} type={TextType.GOSPEL_MATINS} />
    <RenderItem context={context} data={item.song3} type={TextType.SONG_3} />
    {item.matinsApostol === "displaced" && (
        <ReadingGroup title={valueTitle(TextType.SONG_3) ?? "После третьей песни"}>
            <span>Место занимает праздничное чтение. Текст пока недоступен.</span>
        </ReadingGroup>
    )}
    <RenderItem context={context} data={item.song6} type={TextType.SONG_6} />
</>;

const ContentTodayResult = ({ item: textsToday, today, dayContext }: IContentMeta) => {

    const month = today.getMonth() + 1;

    const realToday = toRealDate(today);
    const realYesterday = new Date(+realToday - 1000 * 60 * 60 * 24);
    const realTomorrow = new Date(+realToday + 1000 * 60 * 60 * 24);
    const adjacentDay = (date: Date, offset: number) => {
        const selected = parseCivilDate(dayContext?.date);
        return dayContext && selected != null
            ? dayHref("/segodnya", civilAt(selected + offset), dayContext.ustav)
            : `/calculator/${formatDateISO(date)}`;
    };
    const paremias = PAREMIA_SLOTS.flatMap(type =>
        (textsToday[type]?.items ?? []).filter(item => item.pericope?.source === "paremia"));

    return (
        <div
            className="flex flex-col border border-slate-300 rounded p-1"
        >
            <div
                className="flex flex-row font-serif border-b border-slate-300"
            >
                <div>
                    <Link href={adjacentDay(realYesterday, -1)}>
                        <span className="flex flex-row items-center">
                            <ArrowLongLeftIcon className="w-4 h-4" />&nbsp;<b>{dayContext ? "Предыдущий" : "Вчера"}</b>
                        </span>
                    </Link>
                </div>
                <div className="flex flex-1">
                        <span className="flex flex-row flex-1 items-center justify-center">
                             <Link href={`/calculator/${dayContext?.date ?? formatDateISO(realToday)}`}>
                                <b>{dayContext ? "Калькулятор" : `Сегодня, ${getZeroedNumber(today.getDate())}.${getZeroedNumber(month)}`}</b>
                              </Link>
                        </span>
                </div>
                <div>
                    <Link href={adjacentDay(realTomorrow, 1)}>
                        <span className="flex flex-row items-center">
                            <b>{dayContext ? "Следующий" : "Завтра"}</b>&nbsp;<ArrowLongRightIcon className="w-4 h-4" />
                        </span>
                    </Link>
                </div>
            </div>
            <div>
                <RenderItem context={dayContext} data={textsToday.vigil} type={TextType.VIGIL} />
                <MatinsReadingGroups item={textsToday} context={dayContext} />
                <RenderItem context={dayContext} data={textsToday.before1h} type={TextType.BEFORE_1h} />
                <RenderItem context={dayContext} data={textsToday.h3} type={TextType.H3} />
                <RenderItem context={dayContext} data={textsToday.h6} type={TextType.H6} />
                <RenderItem context={dayContext} data={textsToday.h9} type={TextType.H9} />
                <ScriptureReading context={dayContext} data={textsToday.apostleLiturgy} type={TextType.APOSTLE_LITURGY} />
                <ScriptureReading context={dayContext} data={textsToday.gospelLiturgy} type={TextType.GOSPEL_LITURGY} />
                <ScriptureReading context={dayContext} data={{ items: paremias }} type={TextType.VESPERS_PROKIMENON} title="Паремии" />
            </div>
        </div>
    );
};

type ContentProps = { today: Date; dayContext?: DayContext; matinsOnly?: false }
    | { dayContext: DayContext; matinsOnly: true };

const ContentToday = (props: ContentProps) => {
    const {dayContext, matinsOnly} = props;
    const [item, setItem] = useState<IContentMeta["item"] | null>(null);
    const [finished, setFinished] = useState(false);
    const date = props.matinsOnly ? props.dayContext.date : dayContext?.date ?? formatDateISO(toRealDate(props.today));

    useEffect(() => {
        const controller = new AbortController();
        fetch("/api/calc", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ date }),
            signal: controller.signal,
        }).then(response => response.ok ? response.json() : null).then(result => {
            if (!controller.signal.aborted) setItem(result?.day ?? null);
        }).catch(() => {
            if (!controller.signal.aborted) setItem(null);
        }).finally(() => {
            if (!controller.signal.aborted) setFinished(true);
        });
        return () => controller.abort();
    }, [date]);

    if (item) {
        return props.matinsOnly ? <MatinsReadingGroups item={item} context={dayContext} />
            : <ContentTodayResult item={item} today={props.today} dayContext={dayContext} />;
    }
    return dayContext ? <p role="status" className="text-sm">
        {finished ? "Чтения на эту дату недоступны." : "Загрузка чтений…"}
    </p> : null;
};

export default ContentToday;
