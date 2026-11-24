import "server-only";
import { cache } from "react";
import clientPromise from "@/lib/mongodb";
import { cached, CacheTag } from "@/lib/cache";
import { reportError } from "@/lib/reportError";
import { russianUi, type UiMessageKey } from "./ru";
import { DEFAULT_UI_LOCALE, type UiLocale } from "./locale";

type TranslationDocument = {
    _id: string;
    messages: Partial<Record<UiMessageKey, string>>;
};

const loadTranslations = cached(async (locale: UiLocale) => {
    const db = (await clientPromise).db("typikon");
    return db.collection<TranslationDocument>("uiTranslations")
        .findOne({ _id: locale }, { projection: { messages: 1 } });
}, ["ui-translations"], [CacheTag.UI_TRANSLATIONS]);

export const getUiMessages = cache(async (locale: UiLocale) => {
    if (locale === DEFAULT_UI_LOCALE) return russianUi;

    try {
        const stored = await loadTranslations(locale);
        const messages = { ...russianUi };
        for (const key of Object.keys(russianUi) as UiMessageKey[]) {
            const value = stored?.messages?.[key];
            if (typeof value === "string" && value.trim()) messages[key] = value;
        }
        return messages;
    } catch (error) {
        reportError(error, { where: "i18n/getUiMessages" });
        return russianUi;
    }
});
