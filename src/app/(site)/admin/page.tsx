import Link from "next/link";
import { viewer } from "@/lib/rights-server";
import type { Capability } from "@/lib/rights";

// ОГЛАВЛЕНИЕ ПО ВОЗМОЖНОСТЯМ, А НЕ ПО ЗВАНИЮ.
//
// Страница была закрыта правом «править содержимое», и модератор приходов не
// видел её вовсе — то есть роль у него была, а входа в неё не было: адрес
// разбора заявок он мог узнать только от нас.
//
// Теперь открыта всякому, у кого есть хоть одна возможность, и показывает
// ровно то, что ему можно. Не имеющий ни одной по-прежнему не видит ничего.

interface Section { cap: Capability; title: string; links: [string, string, Capability?][] }

const SECTIONS: Section[] = [
    { cap: "dictionary.review", title: "Словарь", links: [["/admin/cs-dictionary", "Редакторская очередь"]] },
    { cap: "dictionary.release", title: "Публикации словаря", links: [["/admin/cs-dictionary", "Принятые правки"]] },
    { cap: "commemoration.claims", title: "Поминовения", links: [
        ["/admin/commemoration-notes", "Поданные записки", "commemoration.notes"],
        ["/admin/commemorators", "Священники и заявки на приём записок"],
        ["/admin/note-limits", "Лимит подачи имён"],
    ] },
    {
        cap: "parish.claims",
        title: "Приходы",
        links: [["/admin/parish-claims", "Заявки на ведение расписания"]],
    },
    {
        cap: "content",
        title: "Редактирование по коллекциям",
        links: [
            ["/admin/books", "Редактирование книг"],
            ["/admin/bible", "Издания Библии"],
            ["/admin/weeks", "Редактирование недель"],
            ["/admin/months", "Редактирование месяцев"],
            ["/admin/signs", "Редактирование знаков Типикона"],
        ],
    },
    {
        cap: "content",
        title: "Редактирование по id",
        links: [
            ["/admin/texts", "Редактирование текстов"],
            ["/admin/days", "Редактирование дней"],
            ["/admin/places", "Редактирование мест"],
            ["/admin/pericopes", "Зачала"],
        ],
    },
    {
        cap: "content",
        title: "SQLITE БД",
        links: [
            ["/admin/nobles", "База по князьям (sqlite)"],
            ["/admin/nobles/families", "База по князьям — рода"],
            ["/admin/nobles/states", "База по князьям — державности"],
            ["/admin/nobles/nationalities", "База по князьям — национальности"],
            ["/admin/nobles/import", "База по князьям — импорт из Wikidata"],
        ],
    },
    {
        cap: "content",
        title: "Состояние собрания",
        links: [["/admin/topics", "Тематический указатель"], ["/admin/library-coverage", "Покрытие книг и языков"], ["/admin/health", "Здоровье собрания: что не доделано"]],
    },
    {
        cap: "content",
        title: "Разбор и публикации",
        links: [
            ["/admin/corrections", "Исправление ошибок"],
            ["/admin/texting", "Предложения по отекстовке"],
            ["/admin/channel-posts", "Посты в Telegram/VK"],
            ["/admin/mentions", "Упоминания святых в чтениях"],
            ["/admin/places/mentions", "Упоминания мест в чтениях"],
            ["/admin/places/nikifor", "Статьи Никифора и места"],
            ["/admin/relics", "Реестр святынь"],
            ["/admin/prestoly", "Разбор престолов храмов"],
            ["/admin/saints/proposals", "Святые из памятей Минеи: на разбор"],
            ["/admin/news", "Новости"],
            ["/admin/api-tokens", "Ключи API"],
        ],
    },
    {
        cap: "roles.grant",
        title: "Права",
        links: [["/admin/roles", "Пользователи и роли"]],
    },
];

export const dynamic = "force-dynamic";

const Admin = async () => {
    if (!process.env.SHOW_ADMIN) return null;

    const { userId, caps } = await viewer();
    const dev = process.env.NODE_ENV === "development";
    const mine = SECTIONS.map(s => ({
        ...s, links: s.links.filter(([, , cap]) => dev || caps.has(cap ?? s.cap)),
    })).filter(s => s.links.length);

    if (!dev && !userId) return <div className="p-4">Войдите</div>;
    if (!mine.length) return <div className="p-4">Нет доступа</div>;

    return (
        <div className="flex flex-row flex-wrap gap-8 p-4">
            {mine.map(s => (
                <div className="flex flex-col" key={s.title}>
                    <p><strong>{s.title}</strong></p>
                    {s.links.map(([href, label]) => (
                        <Link href={href} key={href}>{label}</Link>
                    ))}
                </div>
            ))}
        </div>
    );
};

export default Admin;
