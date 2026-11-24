import type { ReactNode } from "react";
import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import SiteDocument from "@/app/SiteDocument";
import { getSessionFromToken } from "@/lib/authorize/sessions";
import { DEFAULT_UI_LOCALE, UI_LOCALE_COOKIE } from "@/lib/i18n/locale";
import { readUiSelection } from "@/lib/i18n/selection";
import { getUiMessages } from "@/lib/i18n/translations";
import { reportError } from "@/lib/reportError";

import { metadata } from "@/app/siteMetadata";

export { viewport } from "@/app/siteMetadata";

export function generateMetadata(): Metadata {
    const path = headers().get("x-current-path") ?? "/";
    return { ...metadata, alternates: { canonical: path } };
}

export default async function LocalizedLayout({ children }: { children: ReactNode }) {
    const jar = cookies();
    const token = jar.get("session")?.value;
    let locale = await readUiSelection(jar.get(UI_LOCALE_COOKIE)?.value, token);

    if (locale !== DEFAULT_UI_LOCALE) {
        try {
            if (!await getSessionFromToken(token)) locale = DEFAULT_UI_LOCALE;
        } catch (error) {
            reportError(error, { where: "i18n/LocalizedLayout" });
            locale = DEFAULT_UI_LOCALE;
        }
    }
    const messages = await getUiMessages(locale);
    return <SiteDocument locale={locale} messages={messages}>{children}</SiteDocument>;
}
