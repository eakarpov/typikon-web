import { ObjectId, type Document, type Filter } from "mongodb";
import clientPromise from "@/lib/mongodb";
import { ROLES, type UserLike } from "@/lib/rights";
import { viewer } from "@/lib/rights-server";

export interface UsersFilters {
    q: string;
    role: string;
    status: "" | "priest" | "lay";
}

export interface UserRow {
    id: string;
    name: string;
    email: string;
    roles: string[];
    legacyAdmin: boolean;
    priest: boolean;
}

export interface UsersPage {
    rows: UserRow[];
    total: number;
    page: number;
    pages: number;
}

export const defaultFilters: UsersFilters = { q: "", role: "", status: "" };

export const directoryAccess = async () => {
    if (process.env.NODE_ENV !== "development" && !process.env.SHOW_ADMIN) return "disabled";
    const { userId, caps } = await viewer();
    if (!userId) return "anonymous";
    return caps.has("roles.grant") ? "allowed" : "forbidden";
};

const PAGE_SIZE = 25;
const objectIdPattern = /^[a-f0-9]{24}$/i;

export const getUsersPage = async ({ q, role, status }: UsersFilters, requestedPage: number): Promise<UsersPage> => {
    const db = (await clientPromise).db("typikon-users");
    const users = db.collection<UserLike & { name?: string; surname?: string; email?: string }>("users");
    const priests = db.collection<{ userId: string }>("commemorators");
    const filters: Filter<Document>[] = [];

    if (q) {
        for (const term of q.split(/\s+/)) {
            const regex = { $regex: term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
            const fields: Filter<Document>[] = [{ name: regex }, { surname: regex }, { email: regex }];
            if (objectIdPattern.test(term)) fields.push({ _id: new ObjectId(term) });
            filters.push({ $or: fields });
        }
    }

    if (Object.hasOwn(ROLES, role)) {
        filters.push(role === "admin"
            ? { $or: [{ roles: role }, { isAdmin: true }] }
            : { roles: role });
    }

    const priestIds = status ? new Set(await priests.distinct("userId")) : null;
    if (priestIds) {
        const ids = [...priestIds].filter(id => objectIdPattern.test(id)).map(id => new ObjectId(id));
        filters.push({ _id: status === "priest" ? { $in: ids } : { $nin: ids } });
    }

    const filter = filters.length ? { $and: filters } : {};
    const total = await users.countDocuments(filter);
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const page = Math.min(requestedPage, pages);
    const documents = await users.find(filter, {
        projection: { name: 1, surname: 1, email: 1, roles: 1, isAdmin: 1 },
    }).sort({ _id: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).toArray();

    const confirmed = priestIds ?? new Set(await priests.distinct("userId", {
        userId: { $in: documents.map(user => String(user._id)) },
    }));

    const rows = documents.map(user => {
        const id = String(user._id);
        const roles = new Set(user.roles ?? []);
        if (user.isAdmin) roles.add("admin");
        return {
            id,
            name: [user.name, user.surname].filter(Boolean).join(" "),
            email: user.email ?? "",
            roles: [...roles],
            legacyAdmin: Boolean(user.isAdmin),
            priest: confirmed.has(id),
        };
    });
    return { rows, total, page, pages };
};
