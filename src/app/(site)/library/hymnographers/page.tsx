import { hymnographers, indexPath, isUncertain, matches, personPath, type Filters } from "@/lib/hymnographers";
import { myFont } from "@/utils/font";

export const dynamic = "force-dynamic";
export const metadata = {
    title: "Песнописцы · Библиотека",
    description:
        "Указатель имён из надписаний богослужебных книг. Каноны, стихиры и другие песнопения по авторам.",
};

function counts(works: { methods: string[] }[], disputed: number) {
    const direct = works.filter((w) => w.methods.includes("nadpisanie")).length;
    return [
        direct && "По книге " + direct,
        works.length > direct && "По другим изданиям " + (works.length - direct),
        disputed && (works.length ? "Спорных " + disputed : "Только спорные атрибуции"),
    ]
        .filter(Boolean)
        .join(" · ");
}

export default function Hymnographers({ searchParams }: { searchParams: Filters }) {
    const people = hymnographers();
    const q = typeof searchParams.q === "string" ? searchParams.q.trim() : "";
    const results = people.filter((p) => !q || matches(q, [p.name, ...p.names]));
    return (
        <div className={myFont.variable}>
            <section className="font-serif mx-auto max-w-3xl py-4">
                <a href="/library" className="text-red-900 hover:underline">
                    ← Библиотека
                </a>
                <h1 className="text-3xl mt-4 mb-2">Песнописцы</h1>
                <p className="max-w-2xl">
                    Кому приписывают каноны, стихиры и другие песнопения? Выберите имя, чтобы увидеть тексты и
                    надписания из разных изданий.
                </p>
                {!people.length ? (
                    <p className="my-4">Указатель пока недоступен для этого корпуса.</p>
                ) : (
                    <>
                        <form role="search" className="flex gap-2 my-5">
                            <input
                                aria-label="Имя песнописца"
                                type="search"
                                name="q"
                                defaultValue={q}
                                placeholder="Имя или надписание"
                                className="min-w-0 flex-1 border rounded px-3 py-2"
                            />
                            <button className="text-red-900 border border-red-900 px-4 rounded min-h-11">
                                Найти
                            </button>
                        </form>
                        <div className="flex flex-wrap gap-4 text-sm mb-2">
                            <span>Имён в указателе · {results.length}</span>
                            {q && (
                                <a className="text-red-900 underline" href={indexPath}>
                                    Все имена
                                </a>
                            )}
                        </div>
                        {!results.length && <p>Совпадений нет. Попробуйте часть имени без ударений.</p>}
                        <ul className="grid gap-x-8 sm:grid-cols-2">
                            {results.map((p) => (
                                <li id={p.id} key={p.id} className="border-t py-3 scroll-mt-24">
                                    <a
                                        href={personPath(p.id) + (q ? "?names=" + encodeURIComponent(q) : "")}
                                        className="block text-red-900 text-lg hover:underline"
                                    >
                                        {p.name}
                                    </a>
                                    <div className="text-sm text-slate-600">
                                        {isUncertain(p.id)
                                            ? "Личность не установлена · "
                                            : p.century && p.century + " в. · "}
                                        {counts(p.works, p.disputed.length)}
                                    </div>
                                </li>
                            ))}
                        </ul>
                        <p className="text-sm text-slate-600 mt-5">
                            Запись может обозначать отдельное песнопение, целый канон или группу под общим
                            надписанием. Век указан для песнописца.
                        </p>
                    </>
                )}
            </section>
        </div>
    );
}
