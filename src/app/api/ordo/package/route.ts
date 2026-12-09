import {fetchOrdo} from "@/lib/ordoTransport";
import { NextResponse } from "next/server";
import { parseOrdoDownload, type OrdoDownloadParams } from "@/lib/api/v2/ordoParams";

// Скачивание последования файлом .ordo — посетителю, без ключа: публичный
// /api/v2/ordo/package с ключом остаётся для внешних потребителей, а здесь
// внутренний пропуск, как у /api/ordo/rule. Тела всегда gated (free):
// скачивает третье лицо, и манифест честно считает, что право не выяснило.
// Писание едет адресами (external) — читатель дорезолвит по публичному
// контракту из spec/package.md; это осознанный пропуск (ROADMAP §5).
//
// Служба названа — пакет одной службы; не названа — ДЕНЬ одним пакетом
// (формат 1.1, manifest.scope.services). Обёртка-архив из первой редакции
// ушла: формат сам стал дневным.
export const dynamic = "force-dynamic";

const base = () => process.env.ORDO_SERVICE_URL || "";

// The app download shares admission and retries with the web reader.
const fetchBytes = async (url: URL, timeoutMs = 25_000): Promise<Uint8Array> => {
    const response = await fetchOrdo(url, timeoutMs);
    if (!response.ok) {
        const said = await response.json().then(b => b?.error, () => null);
        const error = new Error(`${response.status}${said ? `: ${said}` : ""}`);
        (error as any).status = response.status;
        throw error;
    }
    return new Uint8Array(await response.arrayBuffer());
};

const fail = (status: number, error: string) =>
    NextResponse.json({ error }, { status });

const packageUrl = (p: OrdoDownloadParams) => {
    const url = new URL("/package", base());
    url.searchParams.set("date", p.date);
    if (p.service) url.searchParams.set("service", p.service);
    url.searchParams.set("bodies", "free");
    if (p.ustav) url.searchParams.set("ustav", p.ustav);
    if (p.variant) url.searchParams.set("variant", p.variant);
    if (p.lang) url.searchParams.set("lang", p.lang);
    if (p.rubricLang) url.searchParams.set("rubric_lang", p.rubricLang);
    if (p.parallel) url.searchParams.set("parallel", p.parallel);
    if (p.razdelno) url.searchParams.set("bdenie", "0");
    return url;
};

export async function GET(request: Request) {
    const parsed = parseOrdoDownload(new URL(request.url));
    if (!parsed.ok) return fail(400, parsed.error);
    const p = parsed.value;

    if (!base()) return fail(503, "Служба устава не настроена (ORDO_SERVICE_URL)");

    try {
        const url=packageUrl(p),query=new URL(request.url).searchParams;
        const part = query.get("part");
        if (part && (!p.service || part.length > 120 || !/^[a-z0-9:-]+$/.test(part))) {
            return fail(400, "Неверное стояние");
        }
        if (part) url.searchParams.set("part", part);
        if (query.get("psalms") === "1") url.searchParams.set("psalms", "1");
        const ids=query.getAll('memories'),sign=query.get('service_sign'),transfers=query.getAll('perenos'),prestoly=query.getAll('prestoly');
        if(ids.length>20||transfers.length>20||prestoly.length>20||prestoly.some(p=>p.length>500)||[...ids,...transfers].some(id=>!id||id.length>200)||sign&&!/^[a-z-]{1,60}$/.test(sign))return fail(400,'Неверные параметры состава службы');
        for(const id of ids)url.searchParams.append('memories',id);
        if(sign)url.searchParams.set('service_sign',sign);
        for(const t of transfers)url.searchParams.append('add_memory',t);
        for(const p of prestoly)url.searchParams.append('prestoly',p);
        const bytes = await fetchBytes(url);
        const filename = p.service ? `${p.date}-${p.service}.ordo` : `${p.date}.ordo`;
        return new NextResponse(bytes as unknown as BodyInit, {
            headers: {
                "Content-Type": "application/vnd.ordo+zip",
                "Content-Disposition": `attachment; filename="${filename}"`,
                "Cache-Control": "private, max-age=300",
            },
        });
    } catch (e) {
        if ((e as any)?.status === 404) return fail(404, "Служба или день не найдены");
        return fail(503, "Служба устава не отвечает");
    }
}
