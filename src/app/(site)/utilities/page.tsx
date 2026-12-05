import Link from "next/link";
import { pageMetadata } from "@/lib/seo/metadata";
import { myFont } from "@/utils/font";

export const metadata = pageMetadata({
    title: "Полезные утилиты",
    description: "Формат последований Ordo, адреса святых и богослужебных текстов, npm-пакеты kruczie и ordo-export.",
    path: "/utilities",
});

const linkClass = "underline underline-offset-4";
const codeClass = "overflow-x-auto rounded border border-slate-300 bg-slate-50 p-3 text-sm";
const sectionClass = "space-y-3 border-t border-slate-300 pt-5";
const registryUrl = "https://codeberg.org/api/packages/znamenica/npm/";
const packagesUrl = "https://codeberg.org/znamenica/-/packages/npm/";

const addresses = [
    {
        prefix: "ordo:",
        example: "ordo:jerusalem/octoechos/t1-sunday/-/vespers/small/stichera/resurrectional/1/2",
        description: "Место в службе или строка на этом месте. Один адрес может встречаться в нескольких изданиях и языках. Совпадение адреса указывает на одно место в службе.",
    },
    {
        prefix: "formula:",
        example: "formula:sluzhebnik/vechernya/благословен-бог-наш",
        description: "Неизменяемый текст, например возглас или молитва. Адрес включает книгу, раздел и зачин.",
    },
    {
        prefix: "bible:",
        example: "bible:psaltir.117.1-22",
        description: "Стих или диапазон стихов Писания по канонической нумерации. Составное зачало может включать несколько диапазонов.",
    },
];

export default function Utilities() {
    return (
        <article className={`${myFont.variable} mx-auto max-w-3xl space-y-6 px-2 py-4 font-serif`}>
            <header>
                <h1 className="text-2xl font-bold">Полезные утилиты</h1>
            </header>

            <section id="ordo" className={sectionClass}>
                <h2 className="text-xl font-bold">Формат последований Ordo</h2>
                <p>
                    Файл <code>.ordo</code> — ZIP-пакет для обмена одной службой или целым суточным кругом.
                    В нём хранятся порядок службы, рубрики, богослужебные указания и адреса текстов.
                    Доступные тексты могут быть вложены в пакет. Для остальных указывается причина отсутствия.
                    Из одного файла можно вывести полное последование, схему или тетрадь отдельной роли.
                </p>
                <p>
                    Открыть или скачать пакет можно на странице <Link className={linkClass} href="/posledovanie">«Последование»</Link>.
                    Доступные адреса разрешает <Link className={linkClass} href="/api">API Typikon</Link> через
                    {" "}<code>POST /api/v2/ordo/resolve</code>.
                </p>
            </section>

            <section id="identifiers" className={sectionClass}>
                <h2 className="text-xl font-bold">Идентификаторы святых и текстов</h2>
                <div className="space-y-2">
                    <h3 className="font-bold">Адрес святого</h3>
                    <pre className={codeClass}><code>saint:nicholas/-/myra/343/hierarch</code></pre>
                    <p>
                        Пять частей адреса обозначают имя, прозвище, место, год или век преставления и чин.
                        Дефис обозначает незаполненную часть. Адрес относится к записи о святом и связывает её
                        с его памятями, службами и текстами. Для обращения к досье через API закодируйте весь
                        адрес как один сегмент пути <code className="break-all">/api/v2/saints/dossier/&#123;address&#125;</code>.
                    </p>
                </div>
                <div className="space-y-2 pt-2">
                    <h3 className="font-bold">Адреса богослужебных текстов</h3>
                    <dl className="space-y-3">
                        {addresses.map(({ prefix, example, description }) => (
                            <div key={prefix} className="space-y-1">
                                <dt><code className="font-bold">{prefix}</code></dt>
                                <dd>
                                    <p>{description}</p>
                                    <pre className={codeClass}><code>{example}</code></pre>
                                </dd>
                            </div>
                        ))}
                    </dl>
                    <p>
                        Для отдельной записи в общем каталоге текстов API принимает её <code>id</code> или
                        короткий адрес <code>alias</code> по пути <code className="break-all">/api/v2/texts/&#123;id|alias&#125;</code>.
                    </p>
                </div>
            </section>

            <section id="npm" className={sectionClass}>
                <h2 className="text-xl font-bold">Пакеты npm</h2>
                <p>Пакеты устанавливаются из реестра Codeberg. Настройте реестр для области <code>@znamenica</code>.</p>
                <pre className={codeClass}><code>{`npm config set @znamenica:registry ${registryUrl}`}</code></pre>
                <div className="space-y-2">
                    <h3 className="font-bold"><code>@znamenica/kruczie</code></h3>
                    <p>
                        TypeScript-библиотека для работы с крюковой записью. Разбирает и сохраняет файлы
                        znamen.ru, подбирает нотные соответствия по каталогу и анализирует мелодии и формулы.
                    </p>
                    <pre className={codeClass}><code>npm install @znamenica/kruczie</code></pre>
                    <p className="flex flex-wrap gap-x-4 gap-y-1">
                        <Link className={linkClass} href="/kruczie">Редактор крюковой записи</Link>
                        <a className={linkClass} href="https://codeberg.org/znamenica/kruczie-npm">Исходники и документация kruczie</a>
                        <a className={linkClass} href={`${packagesUrl}@znamenica%2Fkruczie/1.0.0`}>Пакет kruczie на Codeberg</a>
                    </p>
                </div>
                <div className="space-y-2 pt-2">
                    <h3 className="font-bold"><code>@znamenica/ordo-export</code></h3>
                    <p>
                        Команда и библиотека для Node.js 22 и новее. Превращает <code>.ordo</code> в
                        редактируемый RTF с выбором службы, подачи и языков. Офлайн берёт тексты из файла.
                        С <code>--online</code> запрашивает доступные тексты через API Typikon. Ключ
                        передаётся в переменной окружения <code>TYPIKON_API_KEY</code>.
                    </p>
                    <pre className={codeClass}><code>{`npm install -g @znamenica/ordo-export
ordo-export service.ordo --view role:sung --lang cu -o choir.rtf`}</code></pre>
                    <p className="flex flex-wrap gap-x-4 gap-y-1">
                        <a className={linkClass} href="https://codeberg.org/znamenica/ordo-export">Исходники и документация ordo-export</a>
                        <a className={linkClass} href={`${packagesUrl}@znamenica%2Fordo-export/1.0.0`}>Пакет ordo-export на Codeberg</a>
                    </p>
                </div>
            </section>
        </article>
    );
}
