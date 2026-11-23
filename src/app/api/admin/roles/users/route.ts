import { NextRequest, NextResponse } from "next/server";
import { defaultFilters, directoryAccess, getUsersPage, type UsersFilters } from "@/app/admin/roles/api";
import { reportError } from "@/lib/reportError";
import { ROLES } from "@/lib/rights";

const reply = (body: unknown, status = 200) =>
    NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

export async function POST(request: NextRequest) {
    try {
        const access = await directoryAccess();
        if (access !== "allowed") {
            return reply({ error: "Недостаточно прав." }, access === "anonymous" ? 401 : 403);
        }

        const body = await request.json().catch(() => null);
        if (!body || typeof body !== "object" || Array.isArray(body)) {
            return reply({ error: "Укажите параметры поиска." }, 400);
        }
        const { q, role, status, page } = body;
        const filters: UsersFilters = {
            q: typeof q === "string" ? q.replaceAll("\0", "").trim().slice(0, 254) : defaultFilters.q,
            role: typeof role === "string" && Object.hasOwn(ROLES, role) ? role : defaultFilters.role,
            status: status === "priest" || status === "lay" ? status : defaultFilters.status,
        };
        const result = await getUsersPage(filters, Number.isSafeInteger(page) && page > 0 ? page : 1);
        return reply({ result, filters });
    } catch (error) {
        reportError(error, { where: "api/admin/roles/users#POST", source: "api" });
        return reply({ error: "Не удалось загрузить пользователей." }, 500);
    }
}
