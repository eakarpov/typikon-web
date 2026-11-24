import { UI_LOCALE_COOKIE } from "@/lib/i18n/locale";
import {readSessionPayload, deleteSession} from "@/lib/authorize/sessions";
import {cookies} from "next/headers";
import {NextRequest, NextResponse} from "next/server";

export async function POST(request: NextRequest) {
    const cookieStore = await cookies()
    const cookie = cookieStore.get('session')?.value;
    const session = await readSessionPayload(cookie);
    cookieStore.delete('session');
    cookieStore.delete(UI_LOCALE_COOKIE);
    await deleteSession(session);

    return new NextResponse(null, {
        status: 200,
    });
}
