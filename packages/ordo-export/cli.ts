#!/usr/bin/env node
import { readFile, stat, writeFile } from "node:fs/promises";
import { extname, resolve } from "node:path";
import { parseArgs } from "node:util";
import { convertOrdo } from "./index";

async function main() {
    const args = parseArgs({ allowPositionals: true, options: {
        view: { type: "string" }, lang: { type: "string" },
        service: { type: "string", multiple: true }, online: { type: "boolean" },
        output: { type: "string", short: "o" }, help: { type: "boolean", short: "h" },
    } });
    if (args.values.help) {
        process.stdout.write("ordo-export FILE.ordo [--view VIEW] [--lang LANG[,LANG]] [--service KEY] [--online] [-o FILE.rtf]\n");
        return;
    }
    const [input] = args.positionals;
    if (args.positionals.length !== 1) throw new Error("Укажите один файл .ordo. Справка: --help");
    const output = args.values.output ?? (input.replace(/\.ordo$/iu, "") + ".rtf");
    if (extname(output).toLowerCase() !== ".rtf" || resolve(input) === resolve(output)) {
        throw new Error("Выберите отдельный выходной файл .rtf");
    }
    const source = await stat(input);
    if (!source.isFile() || source.size > 40 * 1024 * 1024) throw new Error("Ожидается файл Ordo размером до 40 МБ");
    const result = await convertOrdo(await readFile(input), {
        view: args.values.view, languages: args.values.lang?.split(",").map(value => value.trim()),
        services: args.values.service, online: args.values.online,
        apiKey: process.env.TYPIKON_API_KEY,
    });
    await writeFile(output, result.rtf, { encoding: "ascii", flag: "wx" });
    for (const diagnostic of result.diagnostics) process.stderr.write(diagnostic + "\n");
    process.stderr.write("Шрифты: " + result.fonts.join(", ") + "\n");
}

main().catch(error => {
    process.stderr.write(`ordo-export: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 2;
});
