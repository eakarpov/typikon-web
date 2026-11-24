import { englishUi } from "@/lib/i18n/en";
import { russianUi } from "@/lib/i18n/ru";
import { CacheTag } from "@/lib/cache";
import { revalidateTags } from "./lib/revalidate";

async function main() {
    const keys = Object.keys(russianUi);
    if (Object.keys(englishUi).length !== keys.length || keys.some(key => {
        const value = englishUi[key as keyof typeof englishUi];
        return typeof value !== "string" || !value.trim();
    })) throw new Error("Ключи английского и русского словарей должны совпадать.");

    if (!process.argv.includes("--apply")) {
        console.log(`Проверено ${keys.length} переводов. Для записи в MongoDB укажите --apply.`);
        return;
    }

    const { default: clientPromise } = await import("@/lib/mongodb");
    const client = await clientPromise;
    try {
        await client.db("typikon").collection<{ _id: string; messages: typeof englishUi }>("uiTranslations")
            .updateOne({ _id: "en" }, { $set: { messages: englishUi } }, { upsert: true });

        const invalidated = await revalidateTags([CacheTag.UI_TRANSLATIONS]);
        if (!invalidated) process.exitCode = 1;
    } finally {
        await client.close();
    }
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
