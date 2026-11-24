import type { Metadata } from "next";
import { myFont } from "@/utils/font";
import Playground from "./Playground";
import { NoteDisplayProvider } from "./NoteDisplay";

export const metadata: Metadata = {
    title: "Крюки и ноты — Уставные чтения",
    description: "Перевод крюковой записи в ноты и обратно для знаменного и демественного распевов.",
    alternates: { canonical: "/kruczie" },
};

export default function KrucziePage() {
    return (
        <div className={`${myFont.variable} font-serif max-w-4xl`}>
            <h1 className="font-bold mt-3">Крюки и ноты</h1>
            <p className="text-slate-600 mt-2 mb-5">
                Перевод строковой записи знаменного и демественного распевов по базе известных соответствий.
                Одной мелодии могут отвечать несколько крюковых записей: варианты показаны с источниками.
            </p>
            <p className="text-sm text-slate-600 mb-5">
                Поиск ограничен загруженной базой. Для демественного распева пока нет формул с гласами.
            </p>
            <p className="text-sm text-slate-600 mb-5">
                Благодарность Сергею Казорину и Василию Гладышеву в реализации данного движка.
            </p>
            <NoteDisplayProvider><Playground /></NoteDisplayProvider>
        </div>
    );
}
