// Copies the plugin source into the API, which hands it to buyers. Run after every change: node build.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const names = ["web-seo-fix-pack.php", "uninstall.php", "readme.txt", "includes/data.php", "includes/front.php", "includes/admin.php"];
const files = Object.fromEntries(names.map((n) => [n, readFileSync(join(here, n), "utf8")]));
writeFileSync(join(here, "../api/src/services/wpPluginSource.ts"), `// Made by apps/wordpress-plugin/build.mjs. Do not edit here.\nexport const WP_PLUGIN_SOURCE: Record<string, string> = ${JSON.stringify(files, null, 2)};\n`);
console.log("done", names.length);
