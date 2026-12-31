// A reminder, over every window: the same eye as in Chrome.
import { dayStart } from "@mirror/shared";
import { isDark } from "../../ui/parts.ts";
import { eyeOf } from "../../ui/remind.ts";
import { showEye, type Card } from "../../ui/reminder.ts";
import { mirror } from "./bridge.ts";

mirror.on("card", (c: Omit<Card, "demo"> & { kind: string; line?: string; used: number; study: number[]; waste: number[]; held: boolean; dim?: string; closes: string }) => {
  const now = Date.now();
  showEye({ ...c, demo: false, shut: ["Minimise this window", "away"], ...eyeOf(c.kind, { ...c, since: now - dayStart(now), dark: isDark(c.dim, new Date().getHours()) }) }, (action) => void mirror.send({ cmd: "card", action }));
});
