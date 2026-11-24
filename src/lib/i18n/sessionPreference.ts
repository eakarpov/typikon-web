import "server-only";
import { cookies } from "next/headers";
import { DEFAULT_UI_LOCALE, UI_LOCALE_COOKIE, normalizeUiLocale } from "./locale";
import { signUiSelection } from "./selection";

export async function writeUiSelection(localeValue: unknown, sessionToken: string, expiresAt: Date) {
    const locale = normalizeUiLocale(localeValue);
    const jar = cookies();
    if (locale === DEFAULT_UI_LOCALE) {
        if (jar.has(UI_LOCALE_COOKIE)) jar.delete(UI_LOCALE_COOKIE);
        return;
    }
    jar.set(UI_LOCALE_COOKIE, await signUiSelection(locale, sessionToken, expiresAt), {
        httpOnly: true,
        secure: true,
        sameSite: "lax",
        path: "/",
        expires: expiresAt,
    });
}
