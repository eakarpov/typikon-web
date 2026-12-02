import { memo } from "react";
import Link from "next/link";
import { pageMetadata } from "@/lib/seo/metadata";
import { myFont } from "@/utils/font";

// Разделы, которые ещё делаются.
//
// Здесь про каждый раздел сказано, чего ждать и чего пока не ждать.

export const metadata = pageMetadata({
    title: "Опыты",
    description: "Пилотный корпус церковнославянских текстов со словарём и сведениями об источниках. Родословное древо русских князей и царей.",
    path: "/opyty",
});

interface Opyt {
    href: string;
    title: string;
    what: string;
    // Чего именно не хватает. Пишем прямо: раздел, о недоделанности которого
    // сказано общими словами, читатель считает сломанным, а не начатым.
    caveat: string;
}

const OPYTY: Opyt[] = [
    {href:"/opyty/cs-reader",title:"Корпус ЦС — пилот",what:"Канон, акафист Николаю, глава Маргарита, ссылочный ирмос и тропарь: чтение, словарь и паспорт происхождения.",caveat:"Пять материалов подключены к существующим текстам. Вычитка и источниковые атрибуции ещё требуют проверки; родной канон ирмоса не установлен."},
    {
        href: "/nobles",
        title: "Древо князей и царей",
        what: "Родословная русских правителей: связи, годы, места.",
        caveat: "Собрано ввозом из Викиданных и сверено не целиком: связи и даты " +
            "ещё вычитываются, дубликаты сводятся.",
    },
];

const Opyty = () => (
    <div className={myFont.variable}>
        <div className="flex flex-col font-serif max-w-3xl">
            <h1 className="font-bold">Опыты</h1>
            <p className="text-slate-600 mt-1 mb-4">
                Разделы, которые ещё делаются. Они работают, но не закончены, и полагаться
                на них как на книгу пока нельзя — о каждом сказано, чего ждать.
            </p>

            <ul className="flex flex-col gap-4">
                {OPYTY.map(item => (
                    <li key={item.href}>
                        <Link href={item.href} className="underline underline-offset-4 font-bold">
                            {item.title}
                        </Link>
                        <p className="text-slate-700">{item.what}</p>
                        <p className="text-slate-500 text-sm">{item.caveat}</p>
                    </li>
                ))}
            </ul>
        </div>
    </div>
);

export default memo(Opyty);
