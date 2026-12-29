import type { Rules } from "@mirror/shared";
import { $, onState } from "./dom.ts";
import { onNewPage } from "./look.ts";
import { load, send } from "./store.ts";
import { loadAccount, type Account } from "./sync.ts";

const redact = (a: Account | null) => a && { ...a, key: "(hidden)", session: { ...a.session, access: "(hidden)", refresh: "(hidden)" } };
// Everything in this browser's storage, nothing left out (the secrets in the account are hidden).
onState(async () => {
  const local = await chrome.storage.local.get(null), session = await chrome.storage.session.get(null);
  $("data").textContent = JSON.stringify({ local: { ...local, state: await load(), account: redact(await loadAccount()) }, session }, null, 2);
});
const m = chrome.runtime.getManifest();
$("manifest").textContent = JSON.stringify({ permissions: m.permissions, host_permissions: m.host_permissions, content_security_policy: m.content_security_policy }, null, 2);
const mine = onNewPage();
$("forget-rules").onclick = () => void chrome.runtime.sendMessage({ cmd: "rules-clear" }).then(() => { $("forget-rules").textContent = mine ? "Your choices are forgotten" : "Corrections forgotten"; });
if (mine) void chrome.storage.local.get("rules").then(({ rules: r }) => { const n = r ? Object.keys((r as Rules).sites).length + Object.keys((r as Rules).channels).length : 0; $("forget-rules").textContent = n ? `Forget my ${n} choice${n === 1 ? "" : "s"}` : "You haven't made any choices"; $<HTMLButtonElement>("forget-rules").disabled = !n; });
$("wipe").onclick = async () => {
  if (!confirm(mine ? "Delete everything Mirror keeps in Chrome, and sign out here?" : "Delete everything Mirror has stored in this browser?")) return;
  await send({ cmd: "wipe" });
  $("done").textContent = mine ? "Done. Everything Mirror kept in Chrome is deleted, except which look you chose, and you're signed out here. Days already in your account stay there until you delete them on the website." : "Everything on this laptop has been deleted, except which look you chose. Your account is unlinked here; data already synced stays in your account until you delete it on the website.";
};
