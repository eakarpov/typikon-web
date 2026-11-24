import type { ReactNode } from "react";
import SiteDocument from "@/app/SiteDocument";
import { DEFAULT_UI_LOCALE } from "@/lib/i18n/locale";

export { metadata, viewport } from "@/app/siteMetadata";

// The Russian document stays independent of the request and of MongoDB.
export default function RootLayout({ children }: { children: ReactNode }) {
    return <SiteDocument locale={DEFAULT_UI_LOCALE}>{children}</SiteDocument>;
}
