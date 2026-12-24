import Link from "next/link";

const booksForPrayer = [
    { name: "Молитвослов", alias: "prayer-book-cs" },
    { name: "Часослов", alias: "chasoslov-cs-gr" },
    { name: "Псалтирь", alias: "psalter-cs" },
    { name: "Служебник", alias: "sluzhebnik-cs" },
];

const booksForServiceCycles = [
    { name: "Октоих", alias: "octoechos-cs-gr" },
    { name: "Постная Триодь", alias: "lenten-triodion-cs" },
    { name: "Цветная Триодь", alias: "pentecostarion-cs" },
];

const typika = [
    { name: "Типикон св. Саввы", alias: "typikon-cs" },
    { name: "Типикон Виолакиса", alias: "typikon-violakis-grc" },
];

const months = [
    ["I", "Январь"], ["II", "Февраль"], ["III", "Март"], ["IV", "Апрель"],
    ["V", "Май"], ["VI", "Июнь"], ["VII", "Июль"], ["VIII", "Август"],
    ["IX", "Сентябрь"], ["X", "Октябрь"], ["XI", "Ноябрь"], ["XII", "Декабрь"],
];

const linkClass = "underline underline-offset-4";

export function BookLinks({ books }: { books: { name: string; alias: string }[] }) {
    return (
        <ul className="space-y-1">
            {books.map(({ name, alias }) => (
                <li key={alias}>
                    <Link prefetch={false} href={`/library/${alias}`} className={linkClass}>{name}</Link>
                </li>
            ))}
        </ul>
    );
}

export default function LiturgicalBooks() {
    return (
        <section aria-labelledby="liturgical-books" className="rounded border border-slate-300 p-1 font-serif">
            <h2 id="liturgical-books" className="border-b border-slate-300 text-center font-bold">
                Богослужебные книги
            </h2>
            <div className="grid gap-x-4 gap-y-3 px-2 py-2 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                    <h3 className="mb-1 font-bold">Молитва и богослужение</h3>
                    <BookLinks books={booksForPrayer} />
                </div>
                <div>
                    <h3 className="mb-1 font-bold">Круги богослужения</h3>
                    <BookLinks books={booksForServiceCycles} />
                    <h4 className="mt-2 font-bold">Минеи</h4>
                    <MonthLinks label="Минея" alias={i => `menaion-${String(i + 1).padStart(2, "0")}-cs`} />
                    <Link href="/library/supplementary-menaion-cs-2018" className={linkClass}>
                        Дополнительная Минея
                    </Link>
                </div>
                <div>
                    <h3 className="mb-1 font-bold">Типиконы</h3>
                    <BookLinks books={typika} />
                </div>
            </div>
        </section>
    );
}

export function MonthLinks({ label, alias }: { label: string; alias: (index: number) => string | null }) {
    return (
        <ul aria-label={label} className="grid max-w-[16rem] grid-cols-6 gap-x-1 text-center text-sm">
            {months.map(([roman, month], index) => {
                const target = alias(index);
                return (
                    <li key={roman}>
                        {target ? (
                            <Link prefetch={false} href={`/library/${target}`} aria-label={`${label}, ${month}`}
                                title={month} className={`block py-1 ${linkClass}`}>
                                {roman}
                            </Link>
                        ) : (
                            <span className="block py-1 text-slate-400" title={`${month} пока не опубликован`}
                                aria-label={`${month} пока не опубликован`}>{roman}</span>
                        )}
                    </li>
                );
            })}
        </ul>
    );
}
