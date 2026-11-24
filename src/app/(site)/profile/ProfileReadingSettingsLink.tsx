"use client";

import Link from "next/link";
import { useUi } from "@/lib/i18n/context";

export default function ProfileReadingSettingsLink() {
    const { locale, messages } = useUi();
    return <Link lang={locale} href="/settings#bible-language">{messages.bibleLanguage}</Link>;
}
