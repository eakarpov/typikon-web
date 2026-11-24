"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useUi } from "@/lib/i18n/context";
import { BIBLE_LANGUAGE_OPTIONS, DEFAULT_BIBLE_LANGUAGE, getClientBibleLanguage, setClientBibleLanguage } from "@/utils/bibleLanguage";

export default function BibleLanguageSettings() {
    const { locale, messages } = useUi();
    const router = useRouter();
    const [language, setLanguage] = useState<string | null>(null);
    const names = locale !== "ru" && language !== null && typeof Intl.DisplayNames === "function"
        ? new Intl.DisplayNames(locale, { type: "language" })
        : null;

    useEffect(() => {
        setLanguage(getClientBibleLanguage());
    }, []);

    function changeLanguage(value: string) {
        setClientBibleLanguage(value);
        setLanguage(value);
        router.refresh();
    }

    return (
        <section id="bible-language" lang={locale} className="mt-8 flex flex-col items-start gap-1 font-serif">
            <label htmlFor="bible-language-select" className="font-bold text-lg">{messages.bibleLanguage}</label>
            <select
                id="bible-language-select"
                className="max-w-full rounded border border-slate-300 px-2 py-1"
                value={language ?? DEFAULT_BIBLE_LANGUAGE}
                disabled={language === null}
                onChange={event => changeLanguage(event.target.value)}
            >
                {language && !BIBLE_LANGUAGE_OPTIONS.some(option => option.code === language) && (
                    <option value={language}>{language.toUpperCase()}</option>
                )}
                {BIBLE_LANGUAGE_OPTIONS.map(({ code, name }) => (
                    <option key={code} value={code}>{locale === "ru" ? name : names?.of(code) ?? code.toUpperCase()}</option>
                ))}
            </select>
        </section>
    );
}
