'use server';
import "server-only";
import clientPromise from "@/lib/mongodb";
import {SignJWT} from 'jose';
import {cookies} from "next/headers";
import {ObjectId} from "mongodb";
import {reportError} from "@/lib/reportError";
import {UI_LOCALE_COOKIE} from "@/lib/i18n/locale";
import {readUiSelection} from "@/lib/i18n/selection";
import {writeUiSelection} from "@/lib/i18n/sessionPreference";
import {AUTH_KEY, type Provider} from "@/lib/authorize/providers";
import {resolveSessionToken, type SessionPayload, type StoredSession} from "@/lib/authorize/sessionToken";

const secretKey = process.env.SESSION_SECRET;
const encodedKey = new TextEncoder().encode(secretKey ?? "");

/**
 * Сколько живёт вход.
 *
 * Прежде здесь стоял час, и час этот был не решением, а следом VK: сессия жила
 * ровно столько, сколько жил его токен доступа, а двигал её на открытой странице
 * VK ID SDK. Вошедшему через Google или Telegram продлевать было нечем — ни у
 * того, ни у другого обновления такого рода нет вовсе, — и вход у них кончался
 * через час молча, посреди чтения.
 *
 * С уходом VK срок стал наш собственный, и устроен он двумя числами. Окно
 * скольжения двигает `prolongSession` — при каждом обращении к `/api/prolong`
 * (страница зовёт его сама) и, значит, у того, кто заходит хотя бы раз в неделю,
 * вход не кончается никогда. Предел от НАЧАЛА входа не двигается ничем: через
 * три месяца нужно войти заново, сколько бы ты ни ходил по сайту. Второе число
 * и есть ответ на «а если увели cookie»: украденное живёт не вечно.
 */
const SESSION_WINDOW_SEC = 7 * 24 * 60 * 60;
const SESSION_ABSOLUTE_SEC = 90 * 24 * 60 * 60;

export async function encrypt(payload: any, expiresAt: Date) {
    if (!encodedKey.length) throw new Error("SESSION_SECRET is required");
    // Срок подписи совпадает со сроком сессии, а не задан отдельной строкой:
    // разойдись они — cookie пережила бы запись в базе или наоборот, и вход
    // кончался бы не тогда, когда написано.
    return new SignJWT(payload)
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuedAt()
        .setExpirationTime(expiresAt)
        .sign(encodedKey)
}

async function readSessionToken(token: string | undefined) {
    const active = await resolveSessionToken(token, encodedKey, async (id) => {
        const client = await clientPromise;
        return client.db("typikon-users").collection<StoredSession>("sessions")
            .findOne({ _id: new ObjectId(id) });
    });
    if (!active) return null;
    const seen = active.session.lastSeenAt;
    const now = new Date();
    // Authenticated API calls also count as activity, including mobile clients.
    // Throttle writes for readers that make many requests on one page.
    if (!(seen instanceof Date) || +now - +seen >= 30_000) {
        const result = await (await clientPromise).db("typikon-users").collection("sessions").updateOne({
            _id: active.session._id, id: active.session.id, expiresAt: { $gt: now },
        }, { $set: { lastSeenAt: now } });
        if (!result.matchedCount) return null;
    }
    return active;
}

/** Только payload действующей сессии; одной подписи JWT недостаточно. */
export async function readSessionPayload(token: string | undefined) {
    return (await readSessionToken(token))?.payload ?? null;
}

/** Общая проверка для Pages Router, где cookie берётся из req.cookies. */
export async function getSessionFromToken(token: string | undefined) {
    return (await readSessionToken(token))?.session ?? null;
}

const COOKIE_OPTIONS = {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/',
} as const;

const setSessionCookie = async (token: string, expiresAt: Date) => {
    const cookieStore = await cookies();
    cookieStore.set('session', token, { ...COOKIE_OPTIONS, expires: expiresAt });
};

/**
 * Срок считается от времени СЕРВЕРА. Прежде он складывался из присланных
 * клиентом `timestamp` и `expires_in` — то есть назначался самим клиентом.
 */
export const createNewSession = async (
    id: string,
    state: Record<string, unknown>,
    ip: string,
    deviceId: string,
    type: Provider,
    uiLocale?: unknown,
) => {
    const key = AUTH_KEY[type];
    if (!key) return 0;

    const previous = await getSession();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + SESSION_WINDOW_SEC * 1000);

    const client = await clientPromise;
    const db = client.db("typikon-users");

    // Три ветки с одинаковым телом свелись к одной: различие между входами —
    // только имя ключа в `auth`, и различать их разветвлением значило бы
    // заводить четвёртую копию на каждый новый способ входа.
    const newSession = await db
        .collection("sessions")
        .insertOne({
            id,
            ip,
            provider: type,
            createdAt: now,
            lastSeenAt: now,
            auth: {
                [key]: {
                    state,
                    deviceId,
                },
            },
            expiresAt,
        });

    const sessionId = newSession.insertedId;

    const session = await encrypt({ sessionId, expiresAt, userId: id }, expiresAt);
    await setSessionCookie(session, expiresAt);
    await writeUiSelection(uiLocale, session, expiresAt);
    // Другие устройства остаются в системе. Убираем истёкшие записи этого
    // пользователя и прежний вход текущего браузера после успешного нового.
    await db.collection("sessions").deleteMany({
        id,
        $or: [
            { expiresAt: { $lte: now } },
            ...(previous?.id === id ? [{ _id: previous._id }] : []),
        ],
    });
    return expiresAt;
};

/**
 * Сдвинуть окно. Возвращает новый срок или `null`, если двигать нечего: сессии
 * нет, она уже кончилась или упёрлась в предел от начала входа.
 */
export const prolongSession = async (): Promise<Date | null> => {
    const cookieStore = await cookies();
    const previousToken = cookieStore.get("session")?.value;
    const active = await readSessionToken(previousToken);
    if (!active) return null;
    const { payload, session } = active;

    const client = await clientPromise;
    const db = client.db("typikon-users");
    const _id = new ObjectId(payload.sessionId as string);

    const now = Date.now();

    // У сессий, заведённых до этой правки, `createdAt` нет. Считаем их
    // начавшимися сейчас: жить им оставалось меньше часа, и предел, отсчитанный
    // от этой минуты, для них всё равно недостижим.
    const startedAt = session.createdAt instanceof Date ? session.createdAt.getTime() : now;
    const limit = startedAt + SESSION_ABSOLUTE_SEC * 1000;
    if (now >= limit) return null;

    const expiresAt = new Date(Math.min(now + SESSION_WINDOW_SEC * 1000, limit));
    const updated = await db.collection("sessions").updateOne({
        _id, id: session.id, expiresAt: { $gt: new Date(now) },
    }, {
        $set: session.createdAt instanceof Date
            ? { expiresAt }
            : { expiresAt, createdAt: new Date(startedAt) },
    });
    // Отозванную между чтением и записью сессию не продлеваем.
    if (!updated.matchedCount) return null;

    const token = await encrypt({
        sessionId: payload.sessionId,
        expiresAt,
        userId: payload.userId,
    }, expiresAt);
    await setSessionCookie(token, expiresAt);
    let uiLocale: unknown;
    try {
        const user = await db.collection("users").findOne(
            { _id: new ObjectId(session.id) },
            { projection: { uiLocale: 1 } },
        );
        uiLocale = user?.uiLocale;
    } catch (error) {
        reportError(error, { where: "authorize/prolongSession#uiLocale" });
        uiLocale = await readUiSelection(cookieStore.get(UI_LOCALE_COOKIE)?.value, previousToken);
    }
    await writeUiSelection(uiLocale, token, expiresAt);
    return expiresAt;
};

export async function deleteSession(session: SessionPayload | null) {
    if (!session) return;
    const client = await clientPromise;
    const db = client.db("typikon-users");

    await db.collection("sessions").deleteOne({
        _id: new ObjectId(session.sessionId), id: session.userId,
    });
}

export async function getSession() {
    const cookieStore = await cookies()
    const cookie = cookieStore.get('session')?.value;
    return getSessionFromToken(cookie);
}
