import { notFound } from "next/navigation";
import { enabled } from "@/lib/topics/model";
import { catalog } from "@/lib/topics/store";
import { corpus } from "@/lib/study/material";
import { topicRoutes } from "@/lib/study/routes";
import Index from "./Index";
export const dynamic = "force-dynamic";
export const metadata = { title: "Тематический указатель" };
export default async function Topics({
  searchParams,
}: {
  searchParams: Record<string, string>;
}) {
  if (!enabled) notFound();
  return (
    <Index
      data={await catalog(await corpus())}
      routes={topicRoutes()}
      initial={searchParams.concept}
      expanded={searchParams.subtopics === "1"}
    />
  );
}
