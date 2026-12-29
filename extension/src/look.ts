/** The two looks Mirror can wear in Chrome. Both are complete; the classic one is kept so you can always go back. */
export type Look = "new" | "classic";
export const loadLook = async (): Promise<Look> => ((await chrome.storage.local.get("look")).look === "classic" ? "classic" : "new");
/** Whether the page this runs in is one of the new look's: some scripts serve both. */
export const onNewPage = (): boolean => location.pathname.startsWith("/new/");
/** The same page in either look: the classic ones sit at the top of the extension, the new ones in new/. */
export const page = (look: Look, name: "popup" | "tour" | "posture"): string => (look === "classic" ? `${name}.html` : `new/${name}.html`);
