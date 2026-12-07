import { NextResponse } from "next/server";
import { BookResponseError, readBookFragment } from "@/lib/fullBookData";
import { fullBookQuery } from "@/lib/fullBooks";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: { alias: string } }) {
    const url = new URL(request.url);
    const view = url.searchParams.get("view") ?? "reader";
    const headers = { "Cache-Control": "private, no-store" };
    if (url.search.length > 3000 || (view !== "reader" && view !== "records")) {
        return NextResponse.json({ error: "Проверьте параметры книги" }, { status: 400, headers });
    }
    try {
        const query = fullBookQuery(Object.fromEntries(url.searchParams));
        return NextResponse.json(await readBookFragment(params.alias, query, view, request.signal), { headers });
    } catch (error) {
        const failure = error instanceof BookResponseError ? error : null;
        return NextResponse.json({ error: failure?.message ?? "Книга сейчас недоступна" },
            { status: failure?.status ?? 503, headers });
    }
}
