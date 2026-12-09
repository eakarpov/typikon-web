import { Suspense } from "react";
import type { Metadata } from "next";
import { myFont } from "@/utils/font";
import DayReader from "./DayReader";
import { dateOf, type SearchParams } from "./params";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
    title: "Последование на день — Уставные чтения",
    description:
        "Суточный круг по Типикону на выбранный день: от вечерни накануне до литургии, " +
        "богослужебными указаниями, полным текстом или тетрадью действующего лица.",
};

export default function Posledovanie({ searchParams }: { searchParams: SearchParams }) {
    return <div className={myFont.variable}>
        <Suspense fallback={<p role="status">Загрузка календаря…</p>}>
            <DayReader initialDate={dateOf(searchParams)} />
        </Suspense>
    </div>;
}
