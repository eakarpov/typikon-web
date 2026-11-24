"use client";

import { useUi } from "@/lib/i18n/context";

export default function SearchCopy({ state }: { state: "empty" | "help" | "loading" | "error" }) {
    const { locale, messages } = useUi();

    return (
        <div lang={locale} className="font-serif" role={state === "error" ? "alert" : undefined}>
            {state === "loading" && messages.loading}
            {state === "error" && messages.searchFailed}
            {state === "empty" && <>{messages.searchEmptyQuery} {messages.searchHelp}</>}
            {state === "help" && (
                <>
                    {messages.searchHelp}<br />
                    {messages.searchSpellingHelp} <span lang="ru">{messages.searchSpellingExample}</span>
                </>
            )}
        </div>
    );
}
