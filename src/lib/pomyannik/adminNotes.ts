import { ObjectId, type Db, type Filter } from "mongodb";
import { capitalize, rankGenitive } from "@/app/pomyannik/labels";
import type { NoteName } from "./note";
import { slotsOf } from "./priestQueue";
import { notePartReadAt, READING_PHASES } from "./priestReadingParts";
import type { ReadingPhase } from "./priestQueueRules";
import type { Zapiska } from "./zapiski";

import { ADMIN_NOTES_PAGE_SIZE, type AdminNotesFilter } from "./adminNoteLabels";

type StoredNote = Omit<Zapiska, "id"> & {
    readParts?: Partial<Record<ReadingPhase, Date>>;
    readByAdmin?: string;
};

const hasNames = { sweptAt: null, "names.0": { $exists: true } } as const;
const pending = { ...hasNames, readAt: null };
const filters: Record<AdminNotesFilter, Filter<StoredNote>> = {
    pending,
    read: { readAt: { $ne: null } },
    expired: { readAt: null, $nor: [hasNames] },
    all: {},
};

function nameLabel(name: NoteName) {
    const ranks = (name.marks ?? (name.rank ? [name.rank] : []))
        .map(rank => rankGenitive(rank, name.sex)).filter(Boolean);
    return [...ranks, capitalize(name.slavonic || name.churchName || name.name)].join(" ");
}

async function presentNotes(db: Db, notes: (StoredNote & { _id: ObjectId })[]) {
    const ids = notes.filter(n => n.queueRequested).map(n => String(n._id));
    const slots = ids.length ? await slotsOf(db).find({
        active: true, "entries.noteId": { $in: ids },
    }).toArray() : [];
    const assignments = new Map(slots.flatMap(s => s.entries.map(e => [e.noteId, s] as const)));
    const recipients = [...new Set(notes.map(note => assignments.get(String(note._id))?.userId
        || note.targetUserId || note.toUserId).filter(Boolean))] as string[];
    const priests = recipients.length ? await db.collection("commemorators")
        .find({ userId: { $in: recipients } }, { projection: { userId: 1, title: 1 } }).toArray() : [];
    const titles = new Map<string, string>(priests.map(p => [p.userId, p.title]));

    return notes.map(note => {
        const id = String(note._id);
        const slot = assignments.get(id);
        const target = slot?.userId || note.targetUserId || note.toUserId;
        const names = note.sweptAt ? [] : note.names ?? [];
        const groups = READING_PHASES.map(phase => ({
            phase,
            readAt: notePartReadAt(note, phase)?.toISOString() ?? null,
            names: names.filter(n => (n.kind === "departed" ? "departed" : "living") === phase).map(nameLabel),
        })).filter(group => group.names.length);
        const state = note.readAt ? "read" : groups.length ? "pending" : "expired";
        return {
            id, state, groups, kind: note.kind, span: note.span,
            namesCount: note.namesCount,
            createdAt: note.createdAt.toISOString(),
            readAt: note.readAt?.toISOString() ?? null,
            readByAdmin: Boolean(note.readByAdmin),
            recipient: target ? titles.get(target) || "Иерей без профиля" : null,
            startsAt: slot?.startsAt?.toISOString() ?? null,
            queueRequested: Boolean(note.queueRequested),
        } as const;
    });
}

export type AdminNoteRow = Awaited<ReturnType<typeof presentNotes>>[number];

export async function listAdminNotes(db: Db, status: AdminNotesFilter, offset: number) {
    const notes = db.collection<StoredNote>("zapiski");
    const [page, total, backlog] = await Promise.all([
        notes.find(filters[status]).sort({ createdAt: status === "pending" ? 1 : -1, _id: status === "pending" ? 1 : -1 })
            .skip(offset).limit(ADMIN_NOTES_PAGE_SIZE).toArray(),
        notes.countDocuments(filters[status]),
        notes.aggregate<{ notes: number; names: number; oldest: Date }>([
            { $match: pending },
            { $group: {
                _id: null,
                notes: { $sum: 1 },
                names: { $sum: { $size: { $filter: {
                    input: "$names", as: "name",
                    cond: { $eq: [
                        { $ifNull: [{ $cond: [
                            { $eq: ["$$name.kind", "departed"] }, "$readParts.departed", "$readParts.living",
                        ] }, null] }, null,
                    ] },
                } } } },
                oldest: { $min: "$createdAt" },
            } },
            { $project: { _id: 0 } },
        ]).next(),
    ]);
    return {
        rows: await presentNotes(db, page),
        total,
        backlog: { notes: backlog?.notes ?? 0, names: backlog?.names ?? 0, oldest: backlog?.oldest.toISOString() ?? null },
    };
}

export function parseAdminNoteIds(ids: unknown): ObjectId[] | null {
    if (!Array.isArray(ids) || !ids.length || ids.length > ADMIN_NOTES_PAGE_SIZE
        || !ids.every(id => typeof id === "string" && /^[a-f0-9]{24}$/i.test(id))) return null;
    return [...new Set(ids.map(id => id.toLowerCase()))].map(id => new ObjectId(id));
}

export async function adminNotesForPdf(db: Db, ids: ObjectId[]) {
    const notes = await db.collection<StoredNote>("zapiski").find({ _id: { $in: ids }, ...hasNames })
        .sort({ createdAt: 1, _id: 1 }).toArray();
    return presentNotes(db, notes);
}

export async function markAdminNotesRead(db: Db, ids: ObjectId[], actor: string, now = new Date()) {
    const result = await db.collection<StoredNote>("zapiski").updateMany(
        { _id: { $in: ids }, ...pending },
        { $set: { readAt: now, readByAdmin: actor } },
    );
    return result.modifiedCount;
}
