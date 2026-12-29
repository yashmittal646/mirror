/** Fonts are built into the scripts as base64 text (extension/build.mjs). */
declare module "*.woff2" { const base64: string; export default base64; }
