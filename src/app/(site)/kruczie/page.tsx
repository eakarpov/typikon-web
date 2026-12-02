import { pageMetadata } from "@/lib/seo/metadata";
import { myFont } from "@/utils/font";
import Playground from "./Playground";
import { NoteDisplayProvider } from "./NoteDisplay";

export const metadata = {
    ...pageMetadata({
        title: "Крюки и ноты: перевод крюков в ноты онлайн",
        description: "Расшифровка крюков знаменного и демественного распевов. Переводите крюковую запись в ноты и обратно, сравнивайте варианты по двоезнаменникам и слушайте мелодию.",
        path: "/kruczie",
    }),
    keywords: [
        "расшифровка крюков",
        "перевод крюков в ноты",
        "перевод нот в крюки",
        "расшифровка знаменного распева",
        "демественный распев в нотах",
        "знаменная нотация",
        "крюковая нотация",
        "киевская квадратная нотация",
        "двоезнаменники",
    ],
};

export default function KrucziePage() {
    return (
        <div className={`${myFont.variable} font-serif max-w-4xl`}>
            <h1 className="font-bold mt-3">Крюки и ноты</h1>
            <p className="text-slate-600 mt-2 mb-5">
                Переводите запись знаменного и демественного распевов из крюков в ноты и обратно.
                Расшифровка опирается на известные соответствия из двоезнаменников. Можно сравнить варианты и их источники,
                увидеть мелодию на нотном стане в круглой или киевской квадратной нотации и прослушать её.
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
