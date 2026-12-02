import { pageMetadata } from "@/lib/seo/metadata";
import WeekManager from './WeekManager';

export const metadata = pageMetadata({
    title: "Уставные чтения без интернета",
    description: "Сохраните уставные чтения на неделю или на выбранные даты в браузере, чтобы открыть тексты дня без подключения к интернету.",
    path: "/offline-readings",
});
export default function Page() { return <main className="py-4 space-y-4"><h1 className="text-xl font-bold">Чтения без сети</h1><WeekManager /></main>; }
