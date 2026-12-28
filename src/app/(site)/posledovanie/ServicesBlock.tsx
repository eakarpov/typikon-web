"use client";

import { useSearchParams } from "next/navigation";
import QueryStatus from "@/app/components/QueryStatus";
import type { OrdoVariant, OrdoViewRules } from "@/lib/ordo";
import type { OrdoTextResult } from "@/lib/ordoWeb";
import { followQuery, useWebQuery } from "@/lib/webQuery";
import { civilLabel } from "./params";
import ServiceLoader from "./ServiceLoader";
import ContentToday from "@/app/ContentToday";
import { DEFAULT_USTAV } from "@/lib/menology";

const PART_CLOCK = { noch: 0, utro: 1, den: 2, vecher: 3 };

export default function ServicesBlock({ variant, query, rules, defaultView, razdelno, ustav }: {
    variant?: OrdoVariant; query: URLSearchParams; rules?: OrdoViewRules;
    defaultView: string; razdelno: boolean; ustav: string;
}) {
    const params = useSearchParams() ?? new URLSearchParams();
    const slots = [...(variant?.stoyaniya ?? [])]
        .sort((a, b) => a.civil.localeCompare(b.civil) || PART_CLOCK[a.part] - PART_CLOCK[b.part])
        .map(slot => ({
            ...slot,
            services: slot.services.filter(service => razdelno
                ? service.key !== "vsenoshchnoe" && service.key !== "vespers-small"
                : !service.replacedBy),
        }))
        .filter(slot => slot.services.length);

    const requestedService = params.get("service");
    const requestedPart = params.get("part");
    const activeSlot = (requestedService ? slots.find(slot =>
        (!requestedPart || slot.key === requestedPart) && slot.services.some(service => service.key === requestedService)
    ) : undefined) ?? slots[0];
    const activeService = activeSlot?.services.find(service => service.key === requestedService) ?? activeSlot?.services[0];
    const textQuery = new URLSearchParams(query);
    if (activeSlot && activeService) {
        textQuery.set("service", activeService.key);
        textQuery.set("part", activeSlot.key);
    }

    const result = useWebQuery<OrdoTextResult>(rules && activeService ? `/api/ordo/web/service?${textQuery}` : null, undefined, 6);
    if (!activeService) return null;
    const date = query.get("date");
    const showMatinsReadings = ustav === DEFAULT_USTAV && date
        && (activeService.key === "matins" || activeService.key === "vsenoshchnoe")
        && variant?.key === "ustavny"
        && !["memories", "perenos", "prestoly", "service_sign"].some(key => query.has(key));
    return <>
        <nav aria-label="Службы суточного круга">
            {slots.map(slot => <section key={slot.key} className="mt-4">
                <h2 className="border-b font-serif text-lg text-red-900">{civilLabel(slot.civil)}, {slot.partLabel}</h2>
                {slot.why.map(reason => <p key={reason} className="text-xs text-slate-600">{reason}</p>)}
                <ul className="my-2 flex flex-wrap gap-3">
                    {slot.services.map(service => {
                        const next = new URLSearchParams(params.toString());
                        next.set("service", service.key);
                        next.set("part", slot.key);
                        const href = `?${next}#service-text`;
                        const active = slot.key === activeSlot?.key && service.key === activeService?.key;
                        return <li key={service.key}><a href={href} aria-current={active ? "true" : undefined}
                            className={active ? "font-bold underline" : "underline"} onClick={event => {
                                if (followQuery(event, href)) document.getElementById("service-text")?.scrollIntoView();
                            }}>
                            {service.label}
                        </a></li>;
                    })}
                </ul>
            </section>)}
        </nav>
        {activeService && <section id="service-text" className="mt-4" aria-label={activeService.label} aria-busy={result.pending}>
            <QueryStatus {...result} label={`Загрузка службы «${activeService.label}»…`} />
            {result.data && rules && <ServiceLoader echoes={result.data.echoes} data={result.data.service} rules={rules} defaultView={defaultView} />}
            {showMatinsReadings && (
                <section className="my-4 space-y-2 border-l pl-3 font-serif text-sm">
                    <h2 className="font-bold">Положенные чтения утрени</h2>
                    <ContentToday key={date} matinsOnly dayContext={{date, ustav}} />
                </section>
            )}
            <div className="my-2 flex flex-wrap gap-3 text-sm">
                <a className="underline" href={`/companion?${textQuery}`}>Понять эту службу</a>
                <a download className="underline" href={`/api/ordo/package?${textQuery}`}>Скачать службу (.ordo)</a>
            </div>
        </section>}
    </>;
}
