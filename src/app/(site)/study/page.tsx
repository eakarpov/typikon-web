import { Suspense } from "react";
import { pageMetadata } from "@/lib/seo/metadata";
import Client from "./Client";

export const metadata = pageMetadata({
  title: "Библиотека для вдумчивого чтения",
  description: "Читайте церковные тексты с указанием источников и пояснениями. Сопоставляйте связанные чтения, сохраняйте выписки и составляйте подборки.",
  path: "/study",
});
export default function Page() {
  return (
    <Suspense fallback={<p>Открываю библиотеку…</p>}>
      <Client />
    </Suspense>
  );
}
