"use client";

export default function QueryStatus({ pending, error, retry, label }: {
    pending: boolean; error?: string; retry: () => void; label: string;
}) {
    if (error) return <div role="alert" className="py-2">
        {error} <button type="button" className="underline" onClick={retry}>Повторить</button>
    </div>;
    return pending ? <p role="status" className="py-2 text-slate-600">{label}</p> : null;
}
