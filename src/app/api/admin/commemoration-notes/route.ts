import { NextResponse } from "next/server";
import clientPromise from "@/lib/mongodb";
import { viewer } from "@/lib/rights-server";
import { reportError } from "@/lib/reportError";
import { adminNotesForPdf, listAdminNotes, markAdminNotesRead, parseAdminNoteIds } from "@/lib/pomyannik/adminNotes";
import { ADMIN_NOTES_FILTERS, type AdminNotesFilter } from "@/lib/pomyannik/adminNoteLabels";
import { renderAdminNotesPdf } from "@/lib/pdf/adminNotes";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store" };
const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers });

export async function GET(request: Request) {
    const { userId, caps } = await viewer();
    if (!userId || !caps.has("commemoration.notes")) return reply({ error: "Недостаточно прав" }, userId ? 403 : 401);

    const params = new URL(request.url).searchParams;
    const status = params.get("status") ?? "pending";
    const offset = Number(params.get("offset") ?? 0);
    if (!Object.hasOwn(ADMIN_NOTES_FILTERS, status) || !Number.isSafeInteger(offset) || offset < 0)
        return reply({ error: "Неверные параметры списка" }, 400);
    try {
        return reply(await listAdminNotes((await clientPromise).db("typikon-users"), status as AdminNotesFilter, offset));
    } catch (error) {
        reportError(error, { where: "admin/commemoration-notes#GET", source: "api" });
        return reply({ error: "Не удалось загрузить записки" }, 500);
    }
}

export async function POST(request: Request) {
    const { userId, caps } = await viewer();
    if (!userId || !caps.has("commemoration.notes")) return reply({ error: "Недостаточно прав" }, userId ? 403 : 401);
    if (request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase() !== "application/json")
        return reply({ error: "Ожидается запрос в формате JSON" }, 415);

    const body = await request.json().catch(() => null);
    const ids = parseAdminNoteIds(body?.ids);
    if (!ids || (body.action !== "pdf" && body.action !== "read"))
        return reply({ error: "Выберите записки и действие" }, 400);
    try {
        const db = (await clientPromise).db("typikon-users");
        if (body.action === "read") return reply({ marked: await markAdminNotesRead(db, ids, userId) });

        const notes = await adminNotesForPdf(db, ids);
        if (!notes.length) return reply({ error: "В выбранных записках не осталось имён" }, 409);
        const pdf = await renderAdminNotesPdf(notes);
        return new Response(new Uint8Array(pdf), { headers: {
            ...headers,
            "Content-Type": "application/pdf",
            "Content-Disposition": 'attachment; filename="zapiski.pdf"',
        } });
    } catch (error) {
        reportError(error, { where: "admin/commemoration-notes#POST", source: "api" });
        return reply({ error: body.action === "read" ? "Не удалось отметить записки" : "Не удалось выгрузить PDF" }, 500);
    }
}
