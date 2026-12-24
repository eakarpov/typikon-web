import {BookLinks, MonthLinks} from "./LiturgicalBooks";

const civilMonths = ["yanvar", "fevral", "mart", "aprel", "may", "iyun",
    "iyul", "avgust", "sentyabr", "oktyabr", "noyabr", "dekabr"];

export default function PatristicBooks() {
    return (
        <section aria-labelledby="patristic-books" className="rounded border border-slate-300 p-1 font-serif">
            <h2 id="patristic-books" className="border-b border-slate-300 text-center font-bold">
                Святоотеческие и толковательные книги
            </h2>
            <div className="grid gap-x-4 gap-y-3 px-2 py-2 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                    <h3 className="mb-1 font-bold">Пролог и жития</h3>
                    <h4>Пролог · ЦС</h4>
                    <MonthLinks label="Пролог, ЦС" alias={i => i === 8 ? "prolog-dlya-chteniya-cs-shrift" : null} />
                    <h4>Пролог · гражданка</h4>
                    <MonthLinks label="Пролог, гражданка" alias={i => `prolog-${civilMonths[i]}`} />
                    <BookLinks books={[
                        { name: "Четьи-Минеи · сентябрь", alias: "velikie-cheti-minei-sentyabr" },
                        { name: "Житийник", alias: "zhitiya-svyatyh" },
                        { name: "Менологий Симеона Метафраста", alias: "metaphrast-menologion" },
                        { name: "Синаксари Постной Триоди", alias: "sinaksari-postnoy-triodi" },
                        { name: "Синаксари Цветной Триоди", alias: "sinaksari-cvetnoy-triodi" },
                    ]} />
                </div>
                <div>
                    <h3 className="mb-1 font-bold">Толкования и беседы</h3>
                    <BookLinks books={[
                        { name: "Толковый Апостол", alias: "tolkovyy-apostol" },
                        { name: "Толковое Евангелие от Марка", alias: "tolkovoe-evangelie-ot-marka" },
                        { name: "Толковое Евангелие от Луки", alias: "tolkovoe-evangelie-ot-luki" },
                        { name: "Беседы на Евангелие от Матфея", alias: "besedy-na-evangelie-ot-matfeya" },
                        { name: "Беседы на Евангелие от Иоанна", alias: "besedy-na-evangelie-ot-ioanna" },
                        { name: "Беседы на Бытие", alias: "besedy-na-bytie" },
                        { name: "Толкование на Апокалипсис", alias: "tolkovanie-na-apokalipsis" },
                        { name: "Евангелие учительное", alias: "evangelie-uchitelnoe" },
                    ]} />
                    <h3 className="mb-1 mt-2 font-bold">Торжественники</h3>
                    <BookLinks books={[
                        { name: "Постный", alias: "torzhestvennik-triodnyy-postnyy" },
                        { name: "Триодный", alias: "torzhestvennik-triodnyy" },
                        { name: "Минейный", alias: "torzhestvennik-mineynyy" },
                    ]} />
                </div>
                <div>
                    <h3 className="mb-1 font-bold">Святоотеческие чтения</h3>
                    <BookLinks books={[
                        { name: "Маргарит", alias: "margarit" },
                        { name: "Лавсаик", alias: "lavsaik" },
                        { name: "Паренесис", alias: "parenesis" },
                        { name: "Лествица", alias: "lestvica" },
                        { name: "Златоустник", alias: "zlatoustnik" },
                        { name: "Оглашения Феодора Студита", alias: "oglasheniya-feodora-studita" },
                        { name: "Слова Григория Богослова", alias: "sbornik-slov-grigoriya-bogoslova" },
                    ]} />
                    <h3 className="mb-1 mt-2 font-bold">Вне уставного чтения · ЦС</h3>
                    <BookLinks books={[
                        { name: "Крины сельныя", alias: "kriny-selnyya" },
                        { name: "Добротолюбие", alias: "dobrotolyubie" },
                    ]} />
                    <h4 className="mt-2 font-bold">Свт. Димитрий Ростовский</h4>
                    <BookLinks books={[
                        { name: "Алфавит духовный", alias: "alfavit-duhovnyy" },
                        { name: "Келейный летописец · том 4", alias: "keleynyy-letopisets-tom-4" },
                    ]} />
                </div>
            </div>
        </section>
    );
}
