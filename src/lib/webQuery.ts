"use client";

import { useEffect, useRef, useState } from "react";

export function editQuery(edit: (params: URLSearchParams) => void, replace = false) {
    const url = new URL(window.location.href);
    edit(url.searchParams);
    if (url.href === window.location.href) return;
    if (replace) window.history.replaceState(null, "", url);
    else window.history.pushState(null, "", url);
}

export function followQuery(event: React.MouseEvent<HTMLAnchorElement>, href: string) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
    event.preventDefault();
    window.history.pushState(null, "", href);
    return true;
}

type Result<T> = { url: string; data?: T; error?: string };

export function useWebQuery<T>(url: string | null, initial?: Result<T>, retain = 0) {
    const saved = useRef(new Map<string, { data: T; expires: number }>());
    const [result, setResult] = useState<Result<T> | undefined>(initial);
    const [attempt, setAttempt] = useState(0);
    const previous = url ? saved.current.get(url) : undefined;
    const retained = previous && previous.expires > Date.now() ? previous.data : undefined;
    const done = result?.url === url || retained !== undefined;
    useEffect(() => {
        if (!url || done) return;
        const controller = new AbortController();
        fetch(url, { signal: controller.signal }).then(async response => {
            const body = await response.json();
            if (!response.ok) throw new Error(body.error || "Данные недоступны");
            if (controller.signal.aborted) return;
            if (retain > 0) {
                saved.current.delete(url);
                saved.current.set(url, { data: body, expires: Date.now() + 30_000 });
                if (saved.current.size > retain) {
                    const oldest = saved.current.keys().next().value;
                    if (oldest) saved.current.delete(oldest);
                }
            }
            setResult({ url, data: body });
        }).catch(error => {
            if (!controller.signal.aborted) setResult({ url, error: error.message || "Данные недоступны" });
        });
        return () => controller.abort();
    }, [url, done, attempt, retain]);
    return {
        data: result?.url === url ? result?.data : retained,
        error: result?.url === url ? result?.error : undefined,
        previous: result?.data,
        pending: Boolean(url && !done),
        retry: () => {
            if (url) saved.current.delete(url);
            setResult(undefined);
            setAttempt(value => value + 1);
        },
    };
}
