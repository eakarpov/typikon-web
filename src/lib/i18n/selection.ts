import { SignJWT, jwtVerify } from "jose";
import { DEFAULT_UI_LOCALE, isUiLocale, type UiLocale } from "./locale";

const audience = "typikon-ui-locale";
const signingKey = () => new TextEncoder().encode(process.env.SESSION_SECRET ?? "");

async function sessionFingerprint(token: string) {
    const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
    return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function signUiSelection(locale: UiLocale, sessionToken: string, expiresAt: Date) {
    return new SignJWT({ locale, session: await sessionFingerprint(sessionToken) })
        .setProtectedHeader({ alg: "HS256" })
        .setAudience(audience)
        .setExpirationTime(expiresAt)
        .sign(signingKey());
}

export async function readUiSelection(selection?: string, sessionToken?: string): Promise<UiLocale> {
    if (!selection || !sessionToken) return DEFAULT_UI_LOCALE;
    const key = signingKey();
    if (!key.length) return DEFAULT_UI_LOCALE;
    try {
        const { payload } = await jwtVerify(selection, key, {
            algorithms: ["HS256"],
            audience,
            requiredClaims: ["exp"],
        });
        if (isUiLocale(payload.locale) && payload.session === await sessionFingerprint(sessionToken)) {
            return payload.locale;
        }
    } catch {
        // An expired or invalid selection follows the Russian path.
    }
    return DEFAULT_UI_LOCALE;
}
