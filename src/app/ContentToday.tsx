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

// Виджет работает с "церковной" датой (today, уже сдвинута на -13 дней относительно
// реальной, см. getTodayDate). Триодь и /calculator/[date] считаются от реальной
// (григорианской) даты, поэтому для ссылок и запроса к /api/calc сдвиг возвращается обратно.
const toRealDate = (churchDate: Date) => new Date(+churchDate + 1000 * 60 * 60 * 24 * 13);

export interface IPartItemWithText extends IPartItem {
    statia: number|null;
    text?: {
        _id: string;
        name: string;
    } | null;
    pericope?: {
        label: string;
        source: string;
        bookSlug: string;
        ranges?: IVerseRange[];
        editionCode?: string | null;
    };
}

export interface WithTextItems {
    items: IPartItemWithText[];
}

interface IContentMeta {
    item: Partial<Record<TextType, WithTextItems | null>>;
    today: Date;
}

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

const RenderItem = ({ data, type }: { data?: WithTextItems | null; type: TextType }) => {
    const items = data?.items?.filter(item => item.text?._id);
    if (!items?.length) return null;

    return (
        <ReadingGroup title={valueTitle(type) ?? type}>
            {items.map((item, index) => (
                <span key={`${item.text?._id}-${index}`}>
                    <Link href={`/reading/${item.text?._id}`}>
                        {item.text?.name} {item.statia ? `[Статия ${item.statia}]` : ""}
                    </Link>
                </span>
            ))}
        </ReadingGroup>
    )
}

const ScriptureReading = ({ data, type, title }: {
    data?: WithTextItems | null;
    type: TextType;
    title?: string;
}) => {
    const readings = (data?.items ?? []).flatMap(({ pericope }, index) => {
        const first = pericope?.ranges?.[0];
        const book = pericope && bibleBook(pericope.bookSlug);
        if (!pericope || !first || !book) return [];

        const ranges = pericope.source === "paremia" ? pericope.ranges ?? [] : [first];
        return [<span key={index}>
            {ranges.map((range, part) => (
                <span key={part}>
                    {part > 0 && ", "}
                    <Link href={pericopeRangeHref(pericope.bookSlug, range, pericope.editionCode)}>
                        {pericope.source === "paremia"
                            ? `${book.abbr}. ${pericopeRangeLabel(range)}`
                            : pericope.label}
                    </Link>
                </span>
            ))}
        </span>];
    });
    if (!readings.length) return null;
    return <ReadingGroup title={title ?? valueTitle(type) ?? type}>{readings}</ReadingGroup>;
};

const ContentTodayResult = ({ item: textsToday, today }: IContentMeta) => {

    const month = today.getMonth() + 1;

    const realToday = toRealDate(today);
    const realYesterday = new Date(+realToday - 1000 * 60 * 60 * 24);
    const realTomorrow = new Date(+realToday + 1000 * 60 * 60 * 24);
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
                    <Link href={`/calculator/${formatDateISO(realYesterday)}`}>
                        <span className="flex flex-row items-center">
                            <ArrowLongLeftIcon className="w-4 h-4" />&nbsp;<b>Вчера</b>
                        </span>
                    </Link>
                </div>
                <div className="flex flex-1">
                        <span className="flex flex-row flex-1 items-center justify-center">
                             <Link href={`/calculator/${formatDateISO(realToday)}`}>
                                <b>Сегодня, {getZeroedNumber(today.getDate())}.{getZeroedNumber(month)}</b>
                              </Link>
                        </span>
                </div>
                <div>
                    <Link href={`/calculator/${formatDateISO(realTomorrow)}`}>
                        <span className="flex flex-row items-center">
                            <b>Завтра</b>&nbsp;<ArrowLongRightIcon className="w-4 h-4" />
                        </span>
                    </Link>
                </div>
            </div>
            <div>
                <RenderItem data={textsToday.vigil} type={TextType.VIGIL} />
                <RenderItem data={textsToday.kathisma1} type={TextType.KATHISMA_1} />
                <RenderItem data={textsToday.kathisma2} type={TextType.KATHISMA_2} />
                <RenderItem data={textsToday.kathisma3} type={TextType.KATHISMA_3} />
                <RenderItem data={textsToday.ipakoi} type={TextType.IPAKOI} />
                <RenderItem data={textsToday.polyeleos} type={TextType.POLYELEOS} />
                <ScriptureReading data={textsToday.gospelMatins} type={TextType.GOSPEL_MATINS} />
                <RenderItem data={textsToday.song3} type={TextType.SONG_3} />
                <RenderItem data={textsToday.song6} type={TextType.SONG_6} />
                <RenderItem data={textsToday.before1h} type={TextType.BEFORE_1h} />
                <RenderItem data={textsToday.h3} type={TextType.H3} />
                <RenderItem data={textsToday.h6} type={TextType.H6} />
                <RenderItem data={textsToday.h9} type={TextType.H9} />
                <ScriptureReading data={textsToday.apostleLiturgy} type={TextType.APOSTLE_LITURGY} />
                <ScriptureReading data={textsToday.gospelLiturgy} type={TextType.GOSPEL_LITURGY} />
                <ScriptureReading data={{ items: paremias }} type={TextType.VESPERS_PROKIMENON} title="Паремии" />
            </div>
        </div>
    );
};

const ContentToday = ({ today }: { today: Date; }) => {
    const [item, setItem] = useState<IContentMeta["item"] | null>(null);

    useEffect(() => {
        const controller = new AbortController();
        fetch("/api/calc", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ date: formatDateISO(toRealDate(today)) }),
            signal: controller.signal,
        }).then(response => response.ok ? response.json() : null).then(result => {
            if (!controller.signal.aborted) setItem(result?.day ?? null);
        }).catch(() => {
            if (!controller.signal.aborted) setItem(null);
        });
        return () => controller.abort();
    }, [today]);

    return item ? <ContentTodayResult item={item} today={today} /> : null;
};

export default ContentToday;
