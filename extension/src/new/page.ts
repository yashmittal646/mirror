// What the pages in a tab have in common: the small drawings, and the pair of eyes at the top.
import type { Live } from "@mirror/shared";
import { pal } from "../../../ui/iris.ts";
import { onState } from "../dom.ts";
import { dress } from "../../../ui/parts.ts";

dress();
for (const box of document.querySelectorAll<HTMLElement>("[data-shut]")) box.append(pal(104, false), pal(104, false));
// Laptop and phone: the phone's eye opens once the phone has been heard from, not as soon as there is an account.
const pair = document.querySelector<HTMLElement>("[data-pals]");
if (pair) onState(async () => {
  const { account } = await chrome.storage.local.get("account"), { others } = (await chrome.storage.session.get("others")) as { others?: Live[] }, phone = !!account && !!others?.some((l) => l.device === "phone");
  // Said in words under the eyes, so the drawing needs no name of its own.
  pair.setAttribute("aria-hidden", "true");
  document.getElementById("pals-say")!.textContent = phone ? "Your laptop and phone count together." : account ? "This laptop is connected. Mirror hasn't heard from your phone yet." : "Only this laptop so far.";
  document.querySelector("h1")!.textContent = phone ? "Your account and devices" : "Connect your phone";
  document.getElementById("next-phone")!.hidden = phone;
  pair.replaceChildren(pal(120, true), pal(120, phone));
});
