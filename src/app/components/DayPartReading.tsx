'use client';
import FootnoteScope, { FootnoteList } from "@/app/components/FootnoteScope";
import TextMarkup from "@/app/components/TextMarkup";
import Poems from "@/app/components/Poems";
import ContinuousReading from "@/app/components/ContinuousReading";
import {printTextReadiness, TextReadiness, TextType, valueTitle} from "@/utils/texts";
import {BookOpenIcon} from "@heroicons/react/24/outline";
import Link from "next/link";
import React from "react";
import ReadingAssignmentHeader, { ReadingAssignmentNote, ReadingMemoryLinks } from "./ReadingAssignmentHeader";
import { readingParts } from "@/lib/readingParts";
import reactStringReplace from "react-string-replace";
import {SAINT_MARK, PLACE_MARK, splitLinkMark} from "@/lib/markup/patterns";
import {bibleLanguageSubstitution} from "@/utils/bibleLanguage";

export interface IReadDayPart {
    value: any;
    valueName: TextType;
    paschal?: boolean;
    readingOnly?: boolean;
}

export const ReadinessButton = ({ value }: { value: TextReadiness }) => {
    switch (value) {
        case TextReadiness.READY:
            return (
                <span className="bg-green-600 text-white p-1 rounded-sm">
                    {printTextReadiness(value)}
                </span>
            );
        case TextReadiness.CORRECTION:
            return (
                <span className="bg-blue-600 text-white p-1 rounded-sm">
                    {printTextReadiness(value)}
                </span>
            );
        case TextReadiness.TEXTING:
            return (
                <span className="bg-yellow-600 text-white p-1 rounded-sm">
                    {printTextReadiness(value)}
                </span>
            );
        case TextReadiness.PRESENCE:
            return (
                <span className="bg-grey-600 text-white p-1 rounded-sm">
                    {printTextReadiness(value)}
                </span>
            );
        case TextReadiness.ABSENCE:
            return (
                <span className="bg-red-600 text-white p-1 rounded-sm">
                    {printTextReadiness(value)}
                </span>
            );
        default:
            return (
                <span className="bg-red-600 text-white p-1 rounded-sm">
                    {printTextReadiness(value)}
                </span>
            );
    }
};

const StartPart = ({ part, firstText }: { part: TextType, firstText?: any; }) => {
    const stubText = !firstText?.text?.startPhrase && !firstText?.continuousReading
        && `(Или иное название перваго чтения с испрошением благословения)`;

    switch (part) {
        case TextType.VIGIL:
            return (
                <span className="font-serif">
                    <span className="text-red-600">
                        На бдении по еже благословити иерею:
                    </span> Благословение Господне на вас, Того благодатию и человеколюбием всегда ныне и присно и во веки веков <br/>
                    <span className="text-red-600">Поет лик:</span> Аминь.<br/>
                    <span className="text-red-600">И глаголет учиненный чтец:</span> {firstText?.text?.startPhrase || (firstText?.continuousReading?.bookSlug === "iakova"
                        ? "Соборнаго послания святаго апостола Иакова благослови, владыко, прочести."
                        : "Деяний святых апостол благослови, владыко, прочести.")} <span className="text-red-600">{stubText}<br/>
                        И отвещает иерей:</span> {firstText?.text?.initialPriestExclamation || `Молитвами святых отец наших Господи, Иисусе Христе Боже наш, помилуй нас.`}<br/>
                    <span className="text-red-600">И чтец:</span> Аминь.
                </span>
            );
        case TextType.KATHISMA_1:
        case TextType.KATHISMA_2:
        case TextType.KATHISMA_3:
        case TextType.POLYELEOS:
        case TextType.SONG_3:
            return (
                <span className="font-serif">
                    <span className="text-red-600">
                        Чтутся седальны по обычаю.<br/>
                        Абие учиненный чтец:</span> {firstText?.text?.startPhrase || `Толкование Иоанна Златоуста благослови, владыко, прочести.`} <span className="text-red-600">{stubText}<br/>
                        Иерей:</span> {firstText?.text?.initialPriestExclamation || `Молитвами святых отец наших Господи, Иисусе Христе Боже наш, помилуй нас.`}<br/>
                    <span className="text-red-600">И чтец:</span> Аминь.
                </span>
            );
        case TextType.IPAKOI:
            return (
                <span className="font-serif">
                    <span className="text-red-600">
                        Поется ипакои.<br/>
                        Абие учиненный чтец:</span> {firstText?.text?.startPhrase || `Толкование Иоанна Златоуста благослови, владыко, прочести.`} <span className="text-red-600">{stubText}<br/>
                        Иерей:</span> {firstText?.text?.initialPriestExclamation || `Молитвами святых отец наших Господи, Иисусе Христе Боже наш, помилуй нас.`}<br/>
                    <span className="text-red-600">И чтец:</span> Аминь.
                </span>
            );
        case TextType.SONG_6:
            return (
                <span className="font-serif">
                    <span className="text-red-600">
                        И поется кондак и икос (или мученичен, аще несть).<br/>
                        Абие учиненный чтец: </span> {firstText?.text?.startPhrase || `Синаксарь в неделю пентикостную благослови, владыко, прочести.`} <span className="text-red-600">{stubText}<br/>
                        Иерей:</span>{firstText?.text?.initialPriestExclamation || `Молитвами святых отец наших Господи, Иисусе Христе Боже наш, помилуй нас.`}<br/>
                    <span className="text-red-600">И чтец:</span> Аминь.
                </span>
            );
        case TextType.BEFORE_50:
            return (
                <span className="font-serif">
                    <span className="text-red-600">
                        Чтется 7-е Евангелие святых страстей.
                        И абие учиненный чтец: </span> {firstText?.text?.startPhrase || `Слово святаго Ефрема о святых страстей благослови, владыко, прочести.`}<br/><span className="text-red-600">
                        Иерей:</span>{firstText?.text?.initialPriestExclamation || `Молитвами святых отец наших Господи, Иисусе Христе Боже наш, помилуй нас.`}<br/>
                    <span className="text-red-600">И чтец:</span> Аминь.
                </span>
            );
    }
  return null;
};

const EndPart = ({ part }: { part: TextType }) => {
    switch (part) {
        case TextType.KATHISMA_1:
        case TextType.KATHISMA_2:
        case TextType.KATHISMA_3:
        case TextType.SONG_3:
        case TextType.SONG_6:
            return (
                <span className="font-serif">
                    <span className="text-red-600">
                        По скончании же всего чтения, возглашает иерей:
                    </span> Богу нашему слава, всегда ныне и присно и во веки веков. <br/>
                    <span className="text-red-600">
                        И чтец:
                    </span> Аминь. <br/>
                    <span className="text-red-600">
                        И далее по обычаю службы.
                    </span>
                </span>
            );
        case TextType.VIGIL:
            return (
                <span className="font-serif">
                    <span className="text-red-600">
                        По скончании же всего чтения, возглашает иерей:
                    </span> Богу нашему слава, всегда ныне и присно и во веки веков. <span className="text-red-600">
                        И чтец:
                    </span> Аминь. <span className="text-red-600">
                        [Аще Пасха, поется </span>Христос воскресе:<span className="text-red-600">] И чтется шестопсалмие утрени.
                    </span>
                </span>
            );
    }
    return null;
};

const DayPartReading = ({
    value,
    valueName,
    readingOnly = false,
    paschal,
}: IReadDayPart) => {
    const getContent = (item: any) => {
        const statia = (item.statia - 1) || 0;
        const parts = readingParts(item.text.content);
        return parts[statia] || "";
    };

    const renderVerseMarkup = (text: string) => reactStringReplace(
        reactStringReplace(
            text,
            SAINT_MARK,
            (results, i, offset) => <Link key={`saint-${i}-${offset}`} href={`/saints/${splitLinkMark(results).id}`} className="text-blue-800">{splitLinkMark(results).label}</Link>,
        ),
        PLACE_MARK,
        (results, i, offset) => <Link key={`place-${i}-${offset}`} href={`/places/${splitLinkMark(results).id}`} className="text-blue-800">{splitLinkMark(results).label}</Link>,
    );

    const renderPericopeItem = (item: any, index: number) => {
        const substitution = bibleLanguageSubstitution(
            item.pericope.requestedLang, item.pericope.resolvedLang);
        const versesByChapter: {bookSlug: string; chapter: number; verses: any[]}[] = [];
        (item.pericope.verses || []).forEach((v: any) => {
            const last = versesByChapter[versesByChapter.length - 1];
            const bookSlug = v.bookSlug ?? item.pericope.bookSlug;
            if (last?.bookSlug === bookSlug && last?.chapter === v.chapter) last.verses.push(v);
            else versesByChapter.push({bookSlug, chapter: v.chapter, verses: [v]});
        });

        return (
            <div key={`${item.pericope.id ?? item.pericope.label}:${index}`}>
                <div className="flex flex-row items-center">
                    {/* В книгу — сразу на ту главу, с которой чтение начинается:
                        адрес канонический, поэтому ведёт в нужное место в любом
                        издании, а не только в том, откуда стихи взяты сейчас. */}
                    {item.pericope.bookSlug && (
                        <Link href={`/bible/${item.pericope.bookSlug}/${item.pericope.ranges?.[0]?.chapterFrom ?? 1}`}
                            aria-label={`Открыть ${item.pericope.label} в Библии`}
                            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-800">
                            <BookOpenIcon aria-hidden="true" className="w-6 h-6" />
                        </Link>
                    )}
                    <span className="font-serif text-red-600 pl-1">{item.pericope.label}</span>
                </div>
                {item.readingAssignment && <p className="font-serif text-sm text-slate-600">
                    <ReadingMemoryLinks assignment={item.readingAssignment} />
                    {item.readingAssignment.sourceUrl && <> · <a className="underline" href={item.readingAssignment.sourceUrl}>Источник назначения</a></>}
                </p>}
                <ReadingAssignmentNote cite={item.cite} title={item.pericope.label} />
                {item.description && (
                    <p className="font-serif text-red-600">{item.description}</p>
                )}
                {/* Чтение отдано не тем языком, что выбран, — говорим об этом.
                    Молчать нельзя: с частичным переводом (одно Четвероевангелие)
                    подмена пойдёт на каждой второй службе, и читатель решил бы,
                    что его выбор просто не работает. */}
                {substitution && (
                    <p className="font-serif text-sm text-amber-700">{substitution}</p>
                )}
                {item.pericope.liturgicalEnding && (
                    <p className="font-serif text-sm text-stone-600">
                        Последний стих читается частично, до окончания, указанного в Цветной Триоди.
                        {substitution && " Точное окончание проверено для церковнославянского издания."}
                    </p>
                )}
                {item.pericope.liturgicalSourceUrl && (
                    <p className="font-serif text-sm"><a href={item.pericope.liturgicalSourceUrl}
                        target="_blank" rel="noreferrer" className="text-stone-500 underline">
                        Чтение в Цветной Триоди
                    </a></p>
                )}
                {item.pericope.liturgicalText ? (
                    <div className="font-serif space-y-2">
                        <p className="text-sm text-stone-600">
                            Богослужебная редакция Цветной Триоди. Состав и порядок фрагментов сохранены по источнику.
                        </p>
                        <p className="whitespace-pre-wrap text-justify text-lg">{item.pericope.liturgicalText.content}</p>
                    </div>
                ) : !item.pericope.verses ? (
                    <p className="font-serif text-slate-400">
                        Не удалось собрать стихи (книга ещё не размечена ни для одного языка)
                    </p>
                ) : (
                    versesByChapter.map(({bookSlug, chapter, verses}, i) => (
                        <p key={`${bookSlug}:${chapter}:${i}`} className="whitespace-pre-wrap text-justify text-lg font-serif">
                            {verses.map((v: any) => (
                                <span key={v.id}>
                                    <sup className="text-red-600 font-bold">{v.verse}</sup>{" "}
                                    {/* Стих, которого нет в самом издании: показан
                                        приглушённо и с крестиком, а под чтением
                                        сказано, откуда он и почему его нет. Молча
                                        пропустить нельзя — чтение вышло бы короче
                                        того, что читают рядом на другом языке. */}
                                    {v.absent ? (
                                        <span className="text-slate-500">
                                            {renderVerseMarkup(v.content)}
                                            <sup className="text-slate-500">†</sup>
                                        </span>
                                    ) : renderVerseMarkup(v.content)}{" "}
                                </span>
                            ))}
                        </p>
                    ))
                )}
                {(item.pericope.verses || [])
                    .filter((v: any) => v.absent)
                    .map((v: any) => (
                        <p key={`absent-${v.id}`} className="font-serif text-sm text-slate-500">
                            † {v.chapter}:{v.verse} — этого стиха в издании нет:{" "}
                            {v.absent.why} Здесь он показан по традиции, {v.absent.supplied}.
                        </p>
                    ))}
            </div>
        );
    };

    return value?.items && (
            <section className="min-w-0 space-y-2" id={valueName}>
                {!readingOnly && <h2 className="text-1xl font-bold font-serif text-red-600">
                    {valueTitle(valueName)}:
                </h2>}
                {!readingOnly && <StartPart part={valueName} firstText={value.items[0]} />}
                {value.items?.map((item: any, index: number) => item.pericope ? renderPericopeItem(item, index) : item.continuousReading ? (
                    <ContinuousReading key={`continuous-${index}`} value={item.continuousReading} />
                ) : item.text ? (
                    <FootnoteScope key={`${item.text._id}-${index}`} content={getContent(item)} poems={item.text.poems} footnotes={item.text.footnotes}>
                    <div className="min-w-0 space-y-2">
                        <ReadingAssignmentHeader text={item.text} statia={item.statia} cite={item.cite} />
                        {item.description && (
                            <p className="font-serif text-red-600">
                                {item.description}
                            </p>
                        )}
                        {index > 0 && (item.text?.startPhrase || item.text?.name) && (
                            <p className="font-serif text-red-600">
                                {item.text?.startPhrase || item.text?.name}
                            </p>
                        )}
                        <Poems value={item.text.poems} footnotes={item.text.footnotes} markdown={item.text.newUi} />
                        <div className="space-y-1 mt-2">
                            {getContent(item)?.split("\n\n").map((paragraph: string, j: number) => {
                                const Container = item.text.newUi ? "div" : "p";
                                return <Container key={j} className={`whitespace-pre-wrap text-justify text-lg ${item.text.csSource ? "font-sans-serif" : "font-serif"} first-letter:text-red-600`}>
                                    <TextMarkup text={paragraph} footnotes={item.text.footnotes} markdown={item.text.newUi} />
                                </Container>;
                            })}
                        </div>
                        <FootnoteList footnotes={item.text.footnotes} />
                    </div>
                    </FootnoteScope>
                ) : paschal && !item.paschal && (
                    <div>
                        <strong>{valueTitle(valueName)} календарное чтение (Пролог, похвальное слово святому)</strong> - смотри соответствующий день в календарных чтениях
                    </div>
                ))}
                {!readingOnly && <EndPart part={valueName} />}
            </section>
    );
};

export default DayPartReading;
