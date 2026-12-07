import { NextResponse } from "next/server";
import { readLibraryCatalog } from "@/lib/libraryCatalog";
import { readLibraryQuery } from "@/utils/libraryBooks";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
    const params = new URL(request.url).searchParams;
    const headers = { "Cache-Control": "private, no-store" };
    try {
        return NextResponse.json(await readLibraryCatalog(readLibraryQuery(Object.fromEntries(params))), { headers });
    } catch {
        return NextResponse.json({ error: "Каталог книг недоступен" }, { status: 503, headers });
    }
}
