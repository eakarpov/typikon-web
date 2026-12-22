import pilot from "@/data/topics/pilot.json";
import { viewer } from "@/lib/rights-server";
import { corpus } from "@/lib/study/material";
import { catalog, context, ingest, queue, review } from "@/lib/topics/store";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  const { userId, caps } = await viewer();
  if (!userId || !caps.has("content"))
    return Response.json(
      { error: "Требуется право редактирования текстов" },
      { status: 403 },
    );
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return new Response(null, { status: 415 });
  try {
    const raw = await request.text();
    if (raw.length > 4_000_000) throw Error("Разделите пакет на части");
    const { action, data } = JSON.parse(raw);
    const db = await corpus();
    const result =
      action === "context"
        ? await context(db, String(data))
        : action === "queue"
          ? await queue(db)
          : action === "preview"
            ? await catalog(db, { place: data?.place && String(data.place) })
            : action === "import"
              ? await ingest(db, data)
              : action === "pilot"
                ? await ingest(db, pilot)
                : await review(db, action, data, userId);
    return Response.json(result, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (e) {
    return Response.json(
      {
        error:
          e instanceof Error && e.name === "Error"
            ? e.message
            : "Не удалось обработать запрос. Проверьте пакет и состояние базы.",
      },
      { status: 400 },
    );
  }
}
