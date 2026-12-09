"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import QueryStatus from "@/app/components/QueryStatus";
import { MONTH_OF } from "@/utils/chantLabels";
import { DAY_KEYS, TEXT_KEYS, pickQuery, type OrdoDayResult, type OrdoReference } from "@/lib/ordoWeb";
import { UKAZANIYA, viewChoices } from "@/lib/ordoView";
import { useWebQuery } from "@/lib/webQuery";
import { dayReturnHref } from "@/utils/dayLinks";
import { civilLabel, dateOf } from "./params";
import Calendar from "./Calendar";
import Controls from "./Controls";
import MemoryChoice from "./MemoryChoice";
import PackageMode from "./PackageMode";
import ServicesBlock from "./ServicesBlock";

export default function DayReader({ initialDate }: { initialDate: string }) {
    const params = useSearchParams() ?? new URLSearchParams();
    const requestedDate = params.get("date");
    const date = requestedDate ? dateOf({ date: requestedDate }) : initialDate;
    const dayQuery = pickQuery(params, DAY_KEYS);
    dayQuery.set("date", date);
    const reference = useWebQuery<OrdoReference>("/api/ordo/web/reference");
    const result = useWebQuery<OrdoDayResult>(`/api/ordo/web/day?${dayQuery}`, undefined, 7);
    const day = result.data?.day;
    const options = reference.data?.options;
    const ustav = params.get("ustav") || options?.ustavy[0]?.ustav || "";
    const back = params.has("day") ? dayReturnHref(date, ustav) : null;
    const lang = params.get("lang") || options?.languages[0]?.key || "";
    const inferredRubric = options?.rubricLangByText[params.get("lang") ?? ""] ?? options?.rubricLangDefault;
    const rubricLang = options?.rubricLanguages.find(item => item.key === params.get("rubric_lang"))?.key
        ?? options?.rubricLanguages.find(item => item.key === inferredRubric)?.key
        ?? options?.rubricLanguages[0]?.key;
    const defaultView = options?.ustavy.find(item => item.ustav === ustav)?.tradition === "constantinopolitan"
        ? "full" : UKAZANIYA;
    const variant = day?.variants.find(item => item.key === params.get("variant")) ?? day?.variants[0];
    const hasVigil = variant?.services.some(item => item.key === "vsenoshchnoe") ?? false;
    const razdelno = hasVigil && params.get("bdenie") === "0";

    const textQuery = pickQuery(params, TEXT_KEYS);
    textQuery.set("date", date);
    if (variant) textQuery.set("variant", variant.key);
    if (rubricLang) textQuery.set("rubric_lang", rubricLang);
    const download = new URLSearchParams(textQuery);
    if (razdelno) download.set("bdenie", "0");

    return <div className="flex flex-col gap-6 md:flex-row">
        <aside className="flex shrink-0 flex-col gap-4 md:w-64">
            <Calendar key={date.slice(0, 7)} date={date} />
            <QueryStatus {...reference} label="Загрузка настроек служб…" />
            {options && <Controls options={options} choices={viewChoices(options)}
                ustav={ustav} lang={lang} rubricLang={rubricLang} defaultView={defaultView}
                hasVigil={hasVigil} razdelno={razdelno} />}
        </aside>

        <div className="min-w-0 flex-1">
            {back && <Link className="font-serif text-sm underline" href={back}>К выбранному дню</Link>}
            <PackageMode>
                <div className="mb-4 rounded border border-amber-200 bg-amber-50 p-3 text-sm text-slate-700" role="note">
                    Сборка последования ещё проверяется. Сверяйте порядок и тексты с богослужебными книгами.
                    <Link href="/ustav" className="mt-2 block underline">Конструктор службы</Link>
                </div>
                <h1 className="font-serif text-2xl">{civilLabel(date)}</h1>
                <QueryStatus {...result} label="Загрузка списка служб…" />
                {day && <>
                    <p className="mb-4 font-serif text-sm text-slate-600">
                        {[
                            `по церковному счёту ${day.churchDate.day} ${MONTH_OF[day.churchDate.month]}`,
                            day.weekdayLabel, day.tone ? `глас ${day.tone}` : "гласа нет", day.triodLabel,
                        ].filter(Boolean).join(" · ")}
                    </p>
                    <a download className="text-sm underline" href={`/api/ordo/package?${download}`}>Скачать день (.ordo)</a>
                    <MemoryChoice day={day} variantKey={variant?.key ?? null} />
                    {!variant && <p>Уставу нечего предложить на этот день.</p>}
                </>}
                <ServicesBlock variant={variant} query={textQuery} rules={reference.data?.rules}
                    defaultView={defaultView} razdelno={razdelno} ustav={ustav} />
            </PackageMode>
        </div>
    </div>;
}
