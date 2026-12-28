import { csFontVariables, myFont } from "@/utils/font";
import { irmoi, irmoiPath, languageLabel, type Params } from "@/lib/irmoi";
import { irmosVariants, sticheraVariants } from "@/lib/textVariants";

import Controls from "../canon/Controls";
import styles from "../compare.module.css";
import Variants from "./Variants";

export const dynamic = "force-dynamic";
export const metadata = { title: "Сравнение вариантов текста", robots: { index: false } };
export default function Page({ searchParams: p }: { searchParams: Params }) {
    const source = typeof p.source === "string" ? p.source : "";
    const dataset = typeof p.dataset === "string" ? p.dataset : "";
    const entry = p.genre === "irmos" && /^[a-f0-9]{32}$/.test(source) ? irmoi().get(source) : null;
    const data = entry
        ? irmosVariants(entry)
        : p.genre === "stichera" && /^[1-9]\d*$/.test(source)
          ? sticheraVariants(Number(source), dataset)
          : null;
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(p))
        if (k.startsWith("return.") && typeof v === "string") q.set(k.slice(7), v);
    if (!entry) q.set("dataset", dataset);
    const back = (entry ? irmoiPath + "/" : "/history/chant/") + source + (q.size ? "?" + q : "") + "#variants";
    return (
        <section className={`${styles.page} ${myFont.variable} ${csFontVariables}`}>
            {!data?.choices.length ? (
                <>
                    <a href={p.genre === "irmos" ? irmoiPath : "/chants"}>← К поиску</a>
                    <h1>Сравнение недоступно</h1>
                    <p>Запись или её варианты не найдены в текущей версии базы. Выберите текст заново.</p>
                </>
            ) : (
                <Controls back={back} label={entry ? "К ирмосу" : "К истории"}>
                    <h1>{entry ? "Варианты ирмоса" : "Варианты стихиры"}</h1>
                    <p className={styles.meta}>
                        {languageLabel(data.language)}
                        {entry && " · Песнь " + entry.ode}
                    </p>
                    <Variants key={source} data={data} isIrmos={!!entry} />
                </Controls>
            )}
        </section>
    );
}
