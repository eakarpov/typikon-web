import { ObjectId } from "mongodb";
import { NextRequest, NextResponse } from "next/server";
import clientPromise from "@/lib/mongodb";
import { ROLES, type UserLike } from "@/lib/rights";
import { viewer } from "@/lib/rights-server";

export async function POST(request: NextRequest) {
    const { userId, caps } = await viewer();
    if (!userId || !caps.has("roles.grant")) {
        return NextResponse.json({ error: "Недостаточно прав." }, { status: userId ? 403 : 401 });
    }

    const body = await request.json().catch(() => null);
    const targetId = body?.userId;
    const email = typeof body?.email === "string" ? body.email.trim() : "";
    const role = typeof body?.role === "string" ? body.role.trim() : "";
    const remove = body?.remove === true;
    if (!Object.hasOwn(ROLES, role) || (body?.remove !== undefined && typeof body.remove !== "boolean")) {
        return NextResponse.json({ error: "Укажите известную роль и действие." }, { status: 400 });
    }
    if (targetId === undefined ? !email : typeof targetId !== "string" || !/^[a-f0-9]{24}$/i.test(targetId)) {
        return NextResponse.json({ error: "Укажите пользователя." }, { status: 400 });
    }

    const users = (await clientPromise).db("typikon-users").collection<UserLike & { email?: string }>("users");
    const user = await users.findOne(targetId === undefined ? { email } : { _id: new ObjectId(targetId) },
        { projection: { _id: 1 } });
    const notFound = () => NextResponse.json({ error: "Пользователь не найден." }, { status: 404 });
    if (!user) return notFound();

    if (remove && role === "admin") {
        const other = await users.findOne({
            _id: { $ne: user._id }, $or: [{ roles: "admin" }, { isAdmin: true }],
        }, { projection: { _id: 1 } });
        if (!other) {
            return NextResponse.json(
                { error: "Это последний администратор. Сначала назначьте другого." }, { status: 409 });
        }
    }

    const roleCaps = ROLES[role].caps;
    if (remove && String(user._id) === userId && roleCaps !== "*" && roleCaps.includes("roles.grant")) {
        return NextResponse.json({ error: "Это право нельзя снять с себя." }, { status: 409 });
    }

    // MongoDB computes the role list from the current document in one update.
    const currentRoles = {
        $setUnion: [{ $ifNull: ["$roles", []] }, { $cond: ["$isAdmin", ["admin"], []] }],
    };
    const changed = await users.findOneAndUpdate({ _id: user._id }, [
        { $set: { roles: remove ? { $setDifference: [currentRoles, [role]] } : { $setUnion: [currentRoles, [role]] } } },
        { $unset: "isAdmin" },
    ], { returnDocument: "after", projection: { roles: 1 } });
    if (!changed) return notFound();
    return NextResponse.json({ ok: true, roles: changed.roles });
}
