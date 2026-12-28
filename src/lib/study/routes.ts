import dossier from "@/data/study/routes.json";
/** Only checked, source-backed editorial records enter the public catalogue. */
export function routes() {
  return {
    schemaVersion: 1,
    version: dossier.version,
    routes: dossier.routes.filter(
      (r) =>
        r.status === "checked" && r.items.length >= 5 && r.items.length <= 8,
    ),
  };
}

/** Send only the table of contents to the topic index, without the quotations. */
export function topicRoutes() {
  return routes().routes.flatMap(({ id, title, topics, items }) =>
    topics?.length ? [{ id, title, topics, count: items.length }] : [],
  );
}
