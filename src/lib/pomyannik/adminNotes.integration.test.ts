import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { MongoClient, ObjectId } from "mongodb";
import { adminNotesForPdf, listAdminNotes, markAdminNotesRead } from "./adminNotes";
import {
    advanceReadingPhase, assignNote, dispatchWaiting, enrichAssignment, finishService, markQueued,
    queueNotes, slotsOf, startService,
} from "./priestQueue";
import type { ServiceSlot } from "./priestQueueRules";

const uri = process.env.TEST_MONGODB_URI;

test("admin reads close pending and reserved notes without a priest session", { skip: !uri }, async () => {
    const client = await new MongoClient(uri!).connect();
    const db = client.db(`admin_notes_${randomUUID().replaceAll("-", "")}`);
    const now = new Date();
    const service: ServiceSlot = {
        _id: randomUUID(), userId: "priest", kind: "proskomidia", active: true, enabled: true,
        readyAt: now, startsAt: new Date(+now + 1800_000), timeZone: "Europe/Moscow",
        namesLimit: 2, reminderEnabled: true, entries: [], revision: 0, status: "scheduled",
    };
    const notes = db.collection("zapiski");
    const names = [{ name: "Анна", kind: "living" }, { name: "Пётр", slavonic: "Петра", kind: "departed" }];
    const base = {
        queueRequested: true, fromUserId: "sender", toUserId: "", kind: "proskomidia",
        names, namesCount: names.length, createdAt: now, readAt: null, sweptAt: null, finishedAt: null, span: null,
    };
    try {
        await db.collection("commemorators").insertOne({ userId: "priest", title: "Иерей Павел" });
        await slotsOf(db).insertOne(service);
        const mixed = { ...base, _id: new ObjectId() };
        const waiting = { ...base, _id: new ObjectId() };
        const expired = { ...base, _id: new ObjectId(), names: [], sweptAt: now };
        const direct = { ...base, _id: new ObjectId(), queueRequested: false, toUserId: "priest",
            kind: "psaltir", span: { from: "2026-12-01", to: "2027-01-09" } };
        await notes.insertMany([mixed, waiting, expired, direct]);

        assert.equal((await assignNote(db, mixed, now))?._id, service._id);
        await startService(db, "priest", service._id, now, true);
        await markQueued(db, "priest", String(mixed._id), now, "living");
        const before = await listAdminNotes(db, "pending", 0);
        assert.equal(before.total, 3);
        assert.deepEqual(before.backlog, { notes: 3, names: 5, oldest: now.toISOString() });
        assert.equal(before.rows.find(row => row.id === String(mixed._id))?.recipient, "Иерей Павел");
        assert.deepEqual((await adminNotesForPdf(db, [mixed._id, expired._id])).map(n => n.id), [String(mixed._id)]);

        const adminAt = new Date(+now + 1000);
        const ids = [mixed._id, waiting._id, expired._id, direct._id];
        const attempts = await Promise.all([
            markAdminNotesRead(db, ids, "admin", adminAt),
            markAdminNotesRead(db, ids, "another-admin", adminAt),
        ]);
        assert.equal(attempts[0] + attempts[1], 3);
        assert.equal(await markAdminNotesRead(db, ids, "admin", new Date()), 0);
        const saved = await notes.findOne({ _id: mixed._id });
        assert.equal(+saved!.readParts.living, +now);
        assert.equal(+saved!.readAt, +adminAt);
        assert.ok(saved!.readByAdmin);
        assert.equal((await notes.findOne({ _id: direct._id }))?.finishedAt, null);
        assert.equal((await notes.findOne({ _id: expired._id }))?.readAt, null);

        const cards = await queueNotes(db, (await slotsOf(db).findOne({ _id: service._id }))!, true);
        assert.deepEqual(cards.map(card => +card.readAt), [+now, +adminAt]);
        assert.equal((await enrichAssignment(db, waiting)).queueStatus, "read");
        await advanceReadingPhase(db, "priest", service._id, adminAt);
        await finishService(db, "priest", service._id, adminAt);
        assert.equal(await dispatchWaiting(db, adminAt), 0);
        assert.equal((await listAdminNotes(db, "pending", 0)).total, 0);
        assert.equal((await listAdminNotes(db, "read", 0)).total, 3);
        assert.equal((await listAdminNotes(db, "expired", 0)).total, 1);
    } finally {
        await db.dropDatabase();
        await client.close();
    }
});
