"use client";

import { useSearchParams } from "next/navigation";
import QueryStatus from "@/app/components/QueryStatus";
import Ladder from "@/app/components/ordo/Ladder";
import Steps from "@/app/components/ordo/Steps";
import { MANUAL_KEYS, pickQuery, type OrdoReference, type OrdoTextResult } from "@/lib/ordoWeb";
import { applyView } from "@/lib/ordoView";
import { useWebQuery } from "@/lib/webQuery";
import Controls from "./Controls";

export default function Constructor() {
    const params = useSearchParams() ?? new URLSearchParams();
    const reference = useWebQuery<OrdoReference>("/api/ordo/web/reference");
    const result = useWebQuery<OrdoTextResult>(`/api/ordo/web/manual?${pickQuery(params, MANUAL_KEYS)}`);
    const service = result.data?.service;
    const defaults = result.data ?? result.previous;
    const context = defaults?.service.context;
    const current = Object.fromEntries(params.entries());
    const effective = {
        ...current,
        ustav: current.ustav || defaults?.ustav,
        ordo: current.ordo || defaults?.service.requestedOrdo || undefined,
        month: current.month || context?.month?.toString(),
        day: current.day || context?.day?.toString(),
        day_variant: current.day_variant || context?.day_variant,
        predstoyatel: current.predstoyatel || context?.predstoyatel,
        lang: current.lang || context?.lang,
    };
    const services = reference.data?.services ?? [];
    const nameOf = (id: string) => services.find(item => item.ordoId === id)?.label ?? id;
    const rules = reference.data?.rules;
    const view = current.view || "full";

    return <>
        <QueryStatus {...reference} label="Загрузка настроек конструктора…" />
        <Controls services={services} options={reference.data?.options ?? null} params={effective} />
        <div aria-busy={result.pending}>
            <QueryStatus {...result} label="Сборка последования…" />
            {service && <>
                <div className="mb-4 flex flex-col gap-1 font-serif text-sm">
                    {service.memories.map(memory => <div key={memory.memoryId}>{memory.label}</div>)}
                    {service.typikonWould && <p>Выбрано вручную. Устав на этот день назначил бы «{nameOf(service.typikonWould)}»
                        {service.feastLabel && ` — ${service.feastLabel}`}.</p>}
                    {service.switchedFrom && <p>Канва подменена уставом. Запрошено «{nameOf(service.switchedFrom)}»,
                        собрано «{nameOf(service.ordo ?? "")}»{service.feastLabel && ` — ${service.feastLabel}`}.</p>}
                </div>
                <div className="flex flex-col gap-6 lg:flex-row">
                    <div className="lg:w-2/3"><Steps echoes={result.data?.echoes} steps={rules ? applyView(service.steps, view, rules) : service.steps} /></div>
                    <aside className="lg:w-1/3 lg:border-l lg:pl-4"><Ladder rules={service.rules} /></aside>
                </div>
            </>}
        </div>
    </>;
}
