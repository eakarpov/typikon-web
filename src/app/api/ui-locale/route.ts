import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getSessionFromToken } from "@/lib/authorize/sessions";
import { isUiLocale } from "@/lib/i18n/locale";
import { writeUiSelection } from "@/lib/i18n/sessionPreference";
import clientPromise from "@/lib/mongodb";

const headers = { "Cache-Control": "no-store" };

export async function PUT(request: NextRequest) {
    const token = cookies().get("session")?.value;
    const session = token && await getSessionFromToken(token);
    if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401, headers });

    const body = await request.json().catch(() => null);
    if (!isUiLocale(body?.locale)) {
        return NextResponse.json({ error: "invalid_locale" }, { status: 400, headers });
    }

    const db = (await clientPromise).db("typikon-users");
    const result = await db.collection("users").updateOne(
        { _id: new ObjectId(session.id) },
        { $set: { uiLocale: body.locale } },
    );
    if (!result.matchedCount) return NextResponse.json({ error: "not_found" }, { status: 404, headers });

    await writeUiSelection(body.locale, token, session.expiresAt);
    return NextResponse.json({ locale: body.locale }, { headers });
}
