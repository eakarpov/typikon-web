import { readFileSync } from "node:fs";
import { parsePackage } from "../lib/ordoPackageReader";
import { serviceEchoes } from "../lib/otzvuki/service";
import { rulesDb } from "../lib/rulesDb";

const db = rulesDb();
const files = process.argv.slice(2);
if (!db || !files.length) throw Error("Укажите RULES_DB и пути к контрольным пакетам .ordo");
let total = 0, matched = 0;
for (const file of files) {
    const { services, beda } = parsePackage(readFileSync(file));
    if (beda.length) throw Error(beda.join("\n"));
    for (const service of services) {
        if (service.error || !service.steps.length) continue;
        total++;
        const echoes = serviceEchoes(service.steps, db);
        if (!echoes.length) continue;
        matched++;
        console.log(file, service.key);
        for (const row of new Set(echoes.map(e => `«${e.quote}» — ${e.label} ${e.href}`))) console.log(row);
    }
}
console.log(`Служб с совпадениями ${matched} из ${total}`);
if (!matched) throw Error("Проверьте индекс и наличие положительного примера в контрольной выборке");
