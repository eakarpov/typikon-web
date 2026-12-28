import type { canonHistory } from "@/lib/hymnHistory";
import { webLink } from "@/lib/textHistory";
import { SERVICE_LABELS, labelOf } from "@/utils/chantLabels";

export type Props = { params: { id: string }; searchParams: Record<string, string | undefined> };

export function service(key: string, kind?: string | null) {
    if (kind === "vespers-small") return "малая вечерня";
    if (kind === "vespers-great") return "великая вечерня";
    return labelOf(SERVICE_LABELS, key);
}

const methods: Record<string, string> = {
    greek: "Греческое надписание",
    romanian: "Румынское издание",
    nadpisanie: "Надписание книги",
};

export function Authors({ items }: { items: NonNullable<ReturnType<typeof canonHistory>>["authors"] }) {
    if (!items.length) return null;
    const conflict = new Set(items.map((i) => i.person).filter(Boolean)).size > 1;
    return (
        <section>
            <h2>Об авторстве</h2>
            {conflict && (
                <p className="text-red-900">
                    В источниках указаны разные имена. Порядок текстов в изданиях может различаться. Авторство
                    требует сверки.
                </p>
            )}
            {items.map((i, n) => {
                const url = webLink(i.source);
                return (
                    <div key={n} className="mb-4">
                        <p className="text-sm text-slate-600">
                            {methods[i.method] || "Свидетельство каталога"}
                            {i.scope === "series" && " · относится ко всей группе песнопений"}
                        </p>
                        <blockquote>{i.method === "nadpisanie" ? i.evidence || i.raw : i.raw}</blockquote>
                        {i.name && (
                            <p>
                                По каталогу — {i.name}
                                {i.century && `, ${i.century} в.`}
                            </p>
                        )}
                        {i.method !== "nadpisanie" && i.evidence && (
                            <p className="text-sm text-slate-600">Источник · {i.evidence}</p>
                        )}
                        {url && (
                            <a href={url} target="_blank" rel="noopener noreferrer">
                                Открыть источник ↗
                            </a>
                        )}
                    </div>
                );
            })}
        </section>
    );
}
