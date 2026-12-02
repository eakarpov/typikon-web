import Link from "next/link";
import { pageMetadata } from "@/lib/seo/metadata";
import { tuneLibrary } from "@/lib/tunes/registry";
import { NOTATION_LABELS } from "@/lib/tunes/types";
import { myFont } from "@/utils/font";

// Образцовые тексты позволяют сверить нотную запись и раскладку по слогам
// с печатным источником.

export const dynamic = "force-dynamic";

export const metadata = pageMetadata({
    title: "Напевы церковного обихода — гласы, подобны и ноты",
    description: "Церковные напевы по гласам, подобнам и певческим традициям. Линейные ноты и крюковая запись. Для напевов с образцом показана раскладка по слогам.",
    path: "/tunes",
});

const Tunes = () => {
    const { traditions, tunes, problems } = tuneLibrary();

    return (
        <div className={`${myFont.variable} pt-2`}>
            <h1 className="font-bold font-serif">Напевы</h1>
            <p className="text-sm text-slate-500 font-serif mt-1">
                Чем поётся песнопение. Напев выбирается гласом и родом песнопения
                либо подобном; запись у него бывает крюковая и линейная.
            </p>

            {problems.length > 0 && (
                // Расхождения в данных показываем здесь же: этот раздел для того,
                // кто напевы вводит, и молчать о них перед ним незачем.
                <ul className="text-xs text-amber-700 font-serif mt-3 list-disc pl-4">
                    {problems.map((p, i) => <li key={i}>{p}</li>)}
                </ul>
            )}

            {traditions.map(tradition => {
                const own = tunes.filter(t => t.traditionId === tradition.id);
                return (
                    <section key={tradition.id} className="mt-5">
                        <h2 className="font-serif text-slate-800">{tradition.title}</h2>
                        {tradition.note && (
                            <p className="text-xs text-slate-500 font-serif">{tradition.note}</p>
                        )}
                        {own.length === 0
                            ? <p className="text-sm text-slate-400 font-serif mt-1">Напевов пока нет.</p>
                            : (
                                <ul className="mt-2 flex flex-col gap-1">
                                    {own.map(tune => (
                                        <li key={tune.id} className="text-sm font-serif">
                                            <Link href={`/tunes/${tune.id}`} className="text-red-900">
                                                {tune.title}
                                            </Link>
                                            <span className="text-xs text-slate-400 ml-2">
                                                {[...new Set(tune.scores.map(s => NOTATION_LABELS[s.notation]))].join(", ")}
                                                {tune.sample ? "" : " · образца нет"}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                    </section>
                );
            })}
        </div>
    );
};

export default Tunes;
