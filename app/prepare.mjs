// Copies the checked sync settings into the app before building, and the report's fonts as base64 (the PDF is printed offline).
import { readFile, rm, writeFile } from "node:fs/promises";
import { config, privacyGate } from "../dev/config.mjs";
await privacyGate();
const { url, key, bot } = await config();
await writeFile(new URL("src/config.gen.json", import.meta.url), JSON.stringify({ url, key, bot }) + "\n");
const font = async (pkg, file) => (await readFile(new URL(`../node_modules/@fontsource-variable/${pkg}/files/${file}`, import.meta.url))).toString("base64");
await writeFile(new URL("assets/report-fonts.gen.json", import.meta.url), JSON.stringify({
  anybody: await font("anybody", "anybody-latin-standard-normal.woff2"),
  schibsted: await font("schibsted-grotesk", "schibsted-grotesk-latin-wght-normal.woff2"),
}) + "\n");
// Gradle doesn't see changes in ../shared and would ship the old bundle: remove it, so it is always made fresh.
await rm(new URL("android/app/build/generated/assets/react", import.meta.url), { recursive: true, force: true });
