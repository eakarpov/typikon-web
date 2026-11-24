"use client";

import { useEffect, useState } from "react";
import { useUi } from "@/lib/i18n/context";

export default function NetworkStatus() {
    const { locale, messages } = useUi();
    const [offline, setOffline] = useState(false);

    useEffect(() => {
        const update = () => setOffline(!navigator.onLine);
        update();
        window.addEventListener("online", update);
        window.addEventListener("offline", update);
        return () => {
            window.removeEventListener("online", update);
            window.removeEventListener("offline", update);
        };
    }, []);

    return offline ? (
        <p lang={locale} role="status" className="p-2 bg-amber-100 text-amber-950">
            {messages.offline} <a className="underline" href="/offline">{messages.openSavedReadings}</a>
        </p>
    ) : null;
}
