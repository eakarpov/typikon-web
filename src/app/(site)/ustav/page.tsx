import { Suspense } from "react";
import type { Metadata } from "next";
import { myFont } from "@/utils/font";
import Constructor from "./Constructor";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
    title: "Последование службы — Уставные чтения",
    description:
        "Служба, собранная по Типикону: канва, наполненная песнопениями книг, с указанием, " +
        "какое правило поставило сюда каждую единицу.",
};

export default function Ustav() {
    return <div className={myFont.variable}>
        <p className="font-serif mb-3">Соберите службу по Типикону и просмотрите правила, по которым она составлена.</p>
        <Suspense fallback={<p role="status">Загрузка конструктора…</p>}>
            <Constructor />
        </Suspense>
    </div>;
}
