export const UI_LOCALES = ["ru", "en"] as const;
export type UiLocale = typeof UI_LOCALES[number];

export const UI_LANGUAGE_NAMES: Record<UiLocale, string> = {
    ru: "Русский",
    en: "English",
};

export const DEFAULT_UI_LOCALE: UiLocale = "ru";
export const UI_LOCALE_COOKIE = "typikon-ui-locale";
export const UI_RENDER_PATH = "/ui-render";

export const isUiLocale = (value: unknown): value is UiLocale =>
    UI_LOCALES.some(locale => locale === value);

export const normalizeUiLocale = (value: unknown): UiLocale =>
    isUiLocale(value) ? value : DEFAULT_UI_LOCALE;
