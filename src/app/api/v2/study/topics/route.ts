import { authorize } from "@/lib/api/v2/access";
import { respondPrivate, fail, preflight } from "@/lib/api/v2/http";
import { corpus } from "@/lib/study/material";
import { enabled, lookup, matches } from "@/lib/topics/model";
import { catalog } from "@/lib/topics/store";
export const dynamic = "force-dynamic";
export const OPTIONS = () => preflight();
export async function GET(req: Request) {
  if (!enabled) return fail("not_found", "Указатель ещё не открыт");
  const access = await authorize(req, "texts");
  if (access.denied) return access.denied;
  const params = new URL(req.url).searchParams;
  const id = params.get("concept"),
    q = params.get("q");
  try {
    const data = await catalog(await corpus(), {
      text: params.get("text") || undefined,
      place: params.get("place") || undefined,
    });
    if (id) data.hits = lookup(data, id, params.get("subtopics") === "1");
    if (q) data.concepts = data.concepts.filter((t) => matches(t, q));
    return respondPrivate(data, { access });
  } catch {
    return fail("bad_request", "Не удалось открыть указатель");
  }
}
