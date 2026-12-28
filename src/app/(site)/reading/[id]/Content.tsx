import {getItem as getBook} from "@/app/library/[id]/api";
import ContinueStudy from "@/app/components/ContinueStudy";
import {continuationFor} from "@/lib/study/continuations";
import clientPromise from "@/lib/mongodb";
import {canonicalPath} from "@/lib/contentAliases";
import FootnoteScope, { FootnoteList } from "@/app/components/FootnoteScope";
import Poems from "@/app/components/Poems";
import TextLinkList from "@/app/components/TextLinkList";
import AddToCollection from '@/app/reading-collections/AddToCollection';
import ReadingFocus, {ReadingFocusActions} from '@/app/components/ReadingFocus';
import {readingParts} from '@/lib/readingParts';
import ReadingPlanStep from '@/app/reading-plan/ReadingPlanStep';
import { ReadinessButton } from "@/app/components/DayPart";
import {ArrowTopRightOnSquareIcon, BookOpenIcon, MapPinIcon} from "@heroicons/react/24/outline";
import {textPlaces} from "@/lib/places/query";
import TextImages from "@/app/reading/TextImages";
import DneslovImages from "@/app/reading/DneslovImages";
import { saintImages } from "@/lib/saints";
import FootnoteLinkNew from "@/app/components/FootnoteLinkNew";
import Link from "next/link";
import TextLinks from "@/app/reading/[id]/TextLinks";
import TextSave from "@/app/components/save/TextSave";
import ReadingContent from "@/app/reading/[id]/ReadingContent";
import Redirector from "@/app/reading/[id]/Redirector";
import EditButton from "@/app/reading/[id]/EditButton";
import TextSaveLocal from "@/app/components/save/TextSaveLocal";
import OfflineSave from "@/app/components/save/OfflineSave";
import {myFont} from "@/utils/font";
import {isTextingPaused} from "@/utils/texting";
import {TextReadiness} from "@/utils/texts";

import AccentedSwitch from "@/app/reading/[id]/AccentedSwitch";
import {getAccentedView} from "@/app/reading/[id]/api";

type Chapter = { _id: unknown; alias?: string; name?: string };

function ChapterNavigation({ chapters, id, accents, bookHref }: {
    chapters: Chapter[];
    id: string;
    accents: boolean;
    bookHref: string;
}) {
    const index = chapters.findIndex(chapter => String(chapter._id) === id);
    if (index < 0) return null;

    const neighbor = (chapter: Chapter | undefined, direction: "prev" | "next") => {
        if (!chapter) return null;
        const previous = direction === "prev";
        const href = canonicalPath("reading", chapter) + (accents ? "?accents=1" : "");
        return (
            <Link rel={direction} href={href}
                className={`row-start-1 min-w-0 group ${previous ? "col-start-1" : "col-start-2 text-right sm:col-start-3"}`}>
                <span className="block py-2 underline underline-offset-4">
                    {previous && <span aria-hidden="true">← </span>}
                    <span className="sr-only sm:not-sr-only">{previous ? "Предыдущая глава" : "Следующая глава"}</span>
                    {!previous && <span aria-hidden="true"> →</span>}
                </span>
                <span className="block text-sm leading-snug [overflow-wrap:anywhere] group-hover:underline">
                    {chapter.name || `Глава ${previous ? index : index + 2}`}
                </span>
            </Link>
        );
    };

    return (
        <nav data-reading-nav aria-label="Главы книги"
            className="no-pdf grid grid-cols-2 items-start gap-x-4 py-2 font-serif text-amber-800 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
            {neighbor(chapters[index - 1], "prev")}
            <Link href={bookHref}
                className="z-10 col-span-2 col-start-1 row-start-1 justify-self-center py-2 underline underline-offset-4 sm:col-span-1 sm:col-start-2">
                Оглавление
            </Link>
            {neighbor(chapters[index + 1], "next")}
        </nav>
    );
}

const Content = async ({ itemPromise, showAccents = false, statia }: { itemPromise: Promise<any>, showAccents?: boolean; statia?: number }) => {

    const [source, err, shouldRedirect] = await itemPromise;
    const parts=readingParts(source?.content);
    const item=source&&statia?{...source,content:parts[statia-1],readingFragment:true,name:`${source.name} · статия ${statia} из ${parts.length}`} : source;

    if (!item) {
        return (
          <div>
              Ничего не нашлось
          </div>
        );
    }

    // Ссылки на изображения памяти — из своего снимка. Раньше их запрашивал сам
    // браузер читателя у dneslov.org на каждое открытие чтения.
    const dneslovImages = item.dneslovId ? await saintImages(String(item.dneslovId)) : null;

    // Статья энциклопедии о месте — ссылка на страницу места прямо в шапке: внизу, в
    // «Связях», её не видно, пока не дочитаешь, а за картой к статье и приходят.
    const subjectPlaces = item.alias?.startsWith("nikifor-")
        ? (await textPlaces(String(item.id), item.content || "", item.alias)).filter((place) => place.subject)
        : [];

    if (shouldRedirect) {
        return (
            <Redirector alias={item.alias || item.id} />
        );
    }

    const [book] = item.bookId && item.bookPublic !== false && item.public !== false
        ? await getBook(String(item.bookId)) : [];
    const navigation = book?.texts && (
        <ChapterNavigation chapters={book.texts} id={String(item.id)} accents={showAccents}
            bookHref={canonicalPath("library", book)} />
    );

    return (
        <FootnoteScope content={item.content} poems={item.poems} footnotes={item.footnotes}>
        <div className="flex flex-col md:flex-row">
        <div id="text-reading-container" className={`reading-column ${myFont.variable} flex flex-col pt-2 flex-1`}>
            <Link className="underline block py-3" href={"/study?target="+encodeURIComponent(JSON.stringify({kind:"text",id:item.id}))}>Читать с выписками, вопросами и связанными материалами</Link>
            <ReadingFocus title={item.name||"Чтение"} header={<>
            <div className="text-1xl font-bold font-serif">
                <div className="flex flex-wrap items-center gap-y-1 no-pdf">
                    <EditButton
                        id={item.id}
                        showButton={process.env.SHOW_ADMIN === Boolean(true).toString()}
                        isDevelopment={process.env.NODE_ENV === "development"}
                    />
                    <TextLinkList value={item.ruLink} label="Русский текст" />
                    <TextLinkList value={item.link} label="ЦС текст / скан" />
                    {item.bookId && (
                        <span className="pr-4 text-amber-800 cursor-pointer flex flex-row items-center">
                            <Link href={`/library/${item.bookAlias || item.bookId}`}>
                                Книга&nbsp;
                            </Link>
                            <BookOpenIcon className="w-4 h-4" />
                        </span>
                    )}
                    {subjectPlaces.map((place) => (
                        <span key={place.id} className="pr-4 text-amber-800 cursor-pointer flex flex-row items-center whitespace-nowrap">
                            <Link href={place.href}>
                                {subjectPlaces.length > 1 ? `Место: ${place.name}` : "Место на карте"}&nbsp;
                            </Link>
                            <MapPinIcon className="w-4 h-4" />
                        </span>
                    ))}
                    <TextSave text={item} canDownloadPdf={process.env.CAN_DOWNLOAD_PDF} />
                    <TextSaveLocal name={item.name} />
                    <OfflineSave label={item.name?.replaceAll("\u0301", "") || "Чтение"} />
                    <AddToCollection textId={String(item.id)} statia={statia} compact />
                    <ReadingFocusActions />
                </div>
                <div className="flex flex-row items-center no-pdf">
                    <span className="w-fit text-xs pr-2">
                        <ReadinessButton value={item.readiness} />
                    </span>
                    <span className="font-normal">
                        Дата последнего обновления: {item.updatedAt
                        ? new Date(item.updatedAt).toLocaleDateString("ru-RU")
                        : "Не задано"}
                    </span>
                    {item.readiness === TextReadiness.PRESENCE && !isTextingPaused(item.bookId) && (
                        <Link href={`/texting/${item.id}`} className="pl-2 text-amber-800 no-pdf">
                            Помочь с отекстовкой
                        </Link>
                    )}
                </div>
                <div className="flex flex-row items-center">
                    <h1 className="pr-2 font-serif">
                        {item.name}
                    </h1>
                </div>
            </div>
            {navigation}
            <Poems value={item.poems} footnotes={item.footnotes} markdown={item.newUi} />

            </>}>
            {!statia&&parts.length>1&&<details className="py-2"><summary className="min-h-11 cursor-pointer py-2">Читать отдельную статию</summary><ol>{parts.map((part,n)=>part.trim()&&<li key={n}><Link className="underline block min-h-11 py-2" href={`/reading/${item.alias||item.id}?statia=${n+1}`}>Статия {n+1}</Link></li>)}</ol></details>}
            {statia && <nav data-reading-nav aria-label="Статии произведения" className="flex gap-3 flex-wrap py-3">
                {statia>1&&<Link className="underline min-h-11 p-2" href={`/reading/${item.alias||item.id}?statia=${statia-1}`}>← Предыдущая статия</Link>}
                <Link className="underline min-h-11 p-2" href={`/reading/${item.alias||item.id}`}>Всё произведение</Link>
                {statia<parts.length&&<Link className="underline min-h-11 p-2" href={`/reading/${item.alias||item.id}?statia=${statia+1}`}>Следующая статия →</Link>}
            </nav>}
            <AccentedReading item={item} showAccents={showAccents} />
            {navigation}
            <ReadingPlanStep textId={String(item.id)} statia={statia} />
            </ReadingFocus>
            {item.info && (
                <div className="font-serif">
                    <p>
                        <strong>P.S.:</strong>
                    </p>
                    <p>
                        {item.info}
                    </p>
                </div>
            )}
            <FootnoteList footnotes={item.footnotes} />
            {!statia && item.content && <ContinueStudy value={await continuationFor(
                async () => (await clientPromise).db("typikon"),
                {kind: "text", id: String(item.id), edition: String(item.bookId)},
                {content: item.content},
            )} />}
            <TextLinks item={item} />
        </div>
        {!!item.images?.length && (
            <TextImages images={item.images} />
        )}
        {item.dneslovId && (
            <DneslovImages
                dneslovId={item.dneslovId}
                dneslovEventId={item.dneslovEventId}
                images={dneslovImages ?? undefined}
            />
        )}
        </div>
        </FootnoteScope>
    );
};

// Текст и, если он размечен не полностью, переключатель показа с машинными
// ударениями. Сам корпус при этом не трогается — подменяется только то, что видно.
const AccentedReading = async ({ item, showAccents }: { item: any, showAccents: boolean }) => {
    const view = item.readingFragment ? null : await getAccentedView(item, showAccents);

    if (!view) return <ReadingContent item={item} />;

    const shown = showAccents && view.content ? { ...item, content: view.content } : item;

    return (
        <>
            <AccentedSwitch
                alias={item.alias}
                showAccents={showAccents}
                marked={view.marked}
                expected={view.expected}
            />
            <ReadingContent item={shown} />
            {showAccents && (
                <p className="font-serif text-sm text-slate-600 mt-2 no-pdf">
                    Ударения расставлены машинно по словарю собрания: {view.marked} из {view.expected} слов,
                    которым знак положен. Спорные места оставлены без знака. В самом тексте ударений нет —
                    это подсказка для чтения вслух, а не книга.
                </p>
            )}
        </>
    );
};

export default (Content);
