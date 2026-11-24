'use client';
import { useUi } from "@/lib/i18n/context";
import { useEffect } from "react";
import Link from "next/link";
import { reportClientError } from "@/lib/reportClientError";

// Граница ошибок для страниц. Без неё пользователь видел стандартную страницу Next,
// а сама ошибка не доезжала до сервера — узнать о ней было неоткуда.
const ErrorBoundary = ({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) => {
    const { locale, messages } = useUi();
    useEffect(() => {
        reportClientError(error, window.location.pathname, { digest: error.digest });
    }, [error]);

    return (
        <div lang={locale} className="flex flex-col gap-3 pt-6">
            <h1 className="text-xl font-bold font-serif">{messages.errorHeading}</h1>
            <p className="font-serif">
                {messages.errorDescription}
            </p>
            <div className="flex flex-row gap-4">
                <button
                    type="button"
                    onClick={reset}
                    className="font-serif text-amber-800 underline underline-offset-4"
                >
                    {messages.retry}
                </button>
                <Link href="/" className="font-serif text-amber-800 underline underline-offset-4">
                    {messages.home}
                </Link>
            </div>
        </div>
    );
};

export default ErrorBoundary;
