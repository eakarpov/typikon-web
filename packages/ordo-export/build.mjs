import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = fileURLToPath(new URL("./", import.meta.url));
const rules = process.env.TYPIKON_RULES_DIR || fileURLToPath(new URL("../../../typikon-rules/", import.meta.url));
const snapshot = execFileSync(process.env.PYTHON || "python3", ["-c", `
import json
from pathlib import Path
import sys
import yaml

root = Path(sys.argv[1])
views = yaml.safe_load((root / "spec/registry/views.yaml").read_text())
languages = yaml.safe_load((root / "rules/languages.yaml").read_text())
print(json.dumps({
    "rules": {
        "views": views["views"],
        "roleAliases": views["role_aliases"],
        "roleViews": {k: {r or "": v for r, v in plan.items()} for k, plan in views["role_views"].items()},
        "readPositions": views["read_positions"],
        "defaultRole": views["default_role"],
        "notebooks": [{"role": r, "label": label} for r, label in views["notebooks"] if r],
    },
    "languages": {key: value["label"] for key, value in languages["languages"].items()},
}, ensure_ascii=False))
`, rules], { encoding: "utf8" });
mkdirSync(new URL("./dist/", import.meta.url), { recursive: true });
writeFileSync(new URL("./dist/registry.json", import.meta.url), snapshot);
await build({
    absWorkingDir: root, entryPoints: ["index.ts", "cli.ts"], bundle: true,
    outdir: "dist", platform: "node", target: "node22", format: "esm",
});
