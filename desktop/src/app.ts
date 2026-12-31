// The main Mirror window: today, your week, how you sit, your apps, reminders, account and privacy.
import { BREAK_CHOICES, dayKey, eyeTour, nudgeText, plainly, said, VOICES, voiceOf, type Voice } from "@mirror/shared";
import { bigEye, pal } from "../../ui/iris.ts";
import { choices, clock, DIMS, dress, hm, hourName, icon, menuEye, spoken, type Dim } from "../../ui/parts.ts";
import { dateName, dayName, stalks } from "../../ui/stalks.ts";
import { startTour } from "../../ui/tour.ts";
import { quietWhy } from "../../ui/words.ts";
import { $, mirror } from "./bridge.ts";
import { dayOf, wearNight } from "./day.ts";
import "./posture.ts";
import type { State } from "./state.ts";

dress();
const face = bigEye($("eye"));
const el = (tag: string, text = "", cls = ""): HTMLElement => { const e = document.createElement(tag); e.textContent = text; e.className = cls; return e; };
/** A line in a list: what it is, a note under it, and its number. */
const row = (name: string, note: string, value = ""): HTMLElement => { const r = el("div", "", "row"), t = el("span"); t.append(el("b", name), ...(note ? [el("span", note, "note")] : [])); r.append(t, ...(value ? [el("span", value, "num")] : [])); return r; };
const attempt = async (fn: () => Promise<unknown>) => {
  $("error").textContent = "";
  try { await fn(); } catch (e) { $("error").textContent = (e instanceof Error ? e.message : String(e)).replace(/^Error invoking remote method 'cmd': (Error: )?/, ""); }
};
/** The state comes every second. A part of the page is drawn again only when what it shows has changed, so nothing you're about to press moves. */
const drawn = new Map<string, string>();
const changed = (id: string, what: unknown): boolean => { const sig = JSON.stringify(what); if (drawn.get(id) === sig) return false; drawn.set(id, sig); return true; };

// Hours run from 4 am, like a Mirror day.
const HOURS = Array.from({ length: 24 }, (_, i) => (i + 4) % 24);
type Col = { tip: string; parts: [number, string][]; none?: boolean };
function chart(id: string, cols: Col[], max: number, label: string, empty: string): void {
  if (!changed(id, [cols, max])) return;
  const box = $(id);
  box.setAttribute("aria-label", label);
  box.dataset.empty = empty;
  box.classList.toggle("empty", !cols.some((c) => c.parts.some(([v]) => v > 0)));
  box.replaceChildren(...cols.map((c) => {
    const col = el("div", "", `col${c.none ? " none" : ""}`); col.title = c.tip;
    for (const [v, cls] of c.parts) if (v > 0) { const i = el("i", "", cls); i.style.height = `${Math.min(100, (v / max) * 100)}%`; col.append(i); }
    return col;
  }));
}

let last: State | null = null, offRunning = false, limit = 60;
mirror.on("state", (s: State) => {
  last = s;
  const d = dayOf(s), linked = !!s.account;
  limit = d.limit;
  wearNight(s);
  document.body.dataset.mood = page === "today" ? d.mood : page === "posture" ? "calm" : "plain";
  $("word").textContent = d.word; $("doing").textContent = d.doing;
  face.show(d.eye); $("eye").setAttribute("aria-label", d.aria);
  if (s.settings.tourSeen === false && !touring) tour(true);
  $("setup").hidden = !!s.settings.setupSeen;
  for (const e of document.querySelectorAll<HTMLElement>(".linked")) e.hidden = !linked;
  today(s); week(s); programs(s); slouchHours(s); account(s);

  // Reminders and this app
  $("limit").textContent = hm(limit); $<HTMLButtonElement>("limit-down").disabled = limit <= 15; $<HTMLButtonElement>("limit-up").disabled = limit >= 300;
  for (const [id, on] of [["alerts", s.settings.alerts], ["lockAfterBreak", s.settings.lockAfterBreak !== false], ["chrome", s.settings.chromeCovered], ["s-chrome", s.settings.chromeCovered], ["login", s.settings.atLogin], ["s-login", s.settings.atLogin], ["mini-on", s.settings.mini !== false]] as const) $<HTMLInputElement>(id).checked = on;
  $("held").textContent = s.quiet && dayKey(s.quiet[0]) === dayKey(Date.now()) ? `None came at ${clock(s.quiet[0])}: ${quietWhy(s.quiet[2])}.` : "";
  $<HTMLButtonElement>("pause").disabled = s.paused; $("pause").textContent = s.paused ? "Paused" : "Pause for 20 minutes";
  const voice = voiceOf(s.settings.voice, s.settings.blunt);
  if (changed("voice", voice)) talk(voice);
  offCam(s.settings.offCam ?? "ask"); dims((s.settings.dim ?? "night") as Dim);
  $("version").textContent = `Mirror ${s.version}`; $("update-note").textContent = s.update;
});

/** Today: the numbers under the eye, the day hour by hour, where it went, the study timer. */
function today(s: State): void {
  const resting = s.rest.until > 0, more = s.sums.length > 1 || !!s.account, st = s.off.st;
  $("wasted").textContent = hm(s.today.waste); $("studied").textContent = hm(s.today.studyAll);
  $("where").textContent = `${s.sums.some(([n]) => n === "Phone" || n === "Chrome") ? "Today, on all your devices" : more && s.account ? "Today, at this computer. Nothing from your other devices yet" : "Today, at this computer"}. Your limit is ${hm(limit)}.`;
  $("rest").textContent = resting ? "End the break" : "Take a break";
  if (resting) breakBox(false);
  offRunning = !!st?.running;
  $("off-go").textContent = offRunning ? "Stop the study timer" : "Start the study timer";
  $("off-state").textContent = st ? `${hm(st.min)} so far. ${said(st.words)}${st.auto && st.running ? ", started by Mirror" : ""}.` : s.off.today ? `${hm(s.off.today)} from books and notes today.` : "Nothing from books and notes yet today.";

  if (changed("sums", [s.sums, s.today])) {
    const some = (n: number) => (n < 0.5 ? "–" : hm(n)), line = ([name, w, r]: [string, number, number], all = false) => { const tr = el("tr", "", all ? "all" : ""), th = el("th", name); th.setAttribute("scope", "row"); tr.append(th, ...[w, r].map((n, i) => { const c = el("td", some(n), i ? "s" : "w"); if (n < 0.5) c.setAttribute("aria-label", "none"); return c; })); return tr; };
    $("sums").replaceChildren(...s.sums.map((x) => line(x)), ...(s.sums.length > 1 ? [line(["Together", s.today.waste, s.today.studyAll], true)] : []));
  }
  const study = (h: number) => s.band.study[h] ?? 0, waste = (h: number) => s.band.waste[h] ?? 0, most = (f: (h: number) => number) => HOURS.reduce((a, h) => (f(h) > f(a) ? h : a), HOURS[0]!), ms = most(study), mw = most(waste);
  chart("band", HOURS.map((h) => ({ tip: `${hourName(h)}: ${spoken(waste(h))} on time-wasters, ${spoken(study(h))} studied`, parts: [[study(h), "s"], [waste(h), "w"]] })), 60, "Your day at this computer, hour by hour", "Your day fills in here as you use this computer");
  $("band-note").textContent = [study(ms) ? `Most study: from ${hourName(ms)}, ${spoken(study(ms))}.` : "", waste(mw) ? `Most time-wasting: from ${hourName(mw)}, ${spoken(waste(mw))}.` : "", "This chart is this computer only."].filter(Boolean).join(" ");
  $("top-box").hidden = !s.wasters.length;
  if (changed("top3", s.wasters)) { const top = s.wasters[0]?.min ?? 1; $("top3").replaceChildren(...s.wasters.map((x) => { const r = row(x.label, "", hm(x.min)), bar = el("i", "", "meter"); bar.style.width = `${Math.max(4, (x.min / top) * 100)}%`; r.firstElementChild!.append(bar); return r; })); }

  $("screen").textContent = hm(s.today.screen); $("doom").textContent = hm(s.today.doom); $("live-score").textContent = String(Math.round(s.score));
  const all = s.week?.all && s.week.nudgesToday, n = all || s.nudges;
  $("n-shown").textContent = String(n.shown);
  $("n-note").textContent = `Today, ${all ? "on all your devices" : "at this computer"}${n.back ? `. After ${n.back} of them you were studying within 3 minutes` : ""}`;
}

/** Posture: the share of sure checks that found you slouching, hour by hour. */
function slouchHours(s: State): void {
  const sure = s.posture.sure, slouch = s.posture.slouch ?? [], checks = sure?.reduce((a, b) => a + b, 0) ?? 0, bad = slouch.reduce((a, b) => a + b, 0);
  $("p-today-box").hidden = !checks;
  if (!sure || !checks) return;
  const pct = (h: number) => (sure[h] ? Math.round((100 * (slouch[h] ?? 0)) / sure[h]!) : 0);
  chart("p-hours", HOURS.map((h) => ({ tip: sure[h] ? `${hourName(h)}: slouching in ${slouch[h] ?? 0} of ${sure[h]} checks` : `${hourName(h)}: no checks`, parts: [[pct(h), "w"]], none: !sure[h] })), 100, "Slouching today, hour by hour", "You sat well in every check so far");
  const worst = HOURS.filter((h) => (sure[h] ?? 0) >= 3).reduce<number | null>((a, h) => (a === null || pct(h) > pct(a) ? h : a), null);
  $("p-today").textContent = `Slouching in ${bad} of ${checks} checks.${worst !== null && pct(worst) >= 50 ? ` Most of it from ${hourName(worst)}.` : ""} If Mirror says you slouch when you sit well, save that as another good posture.`;
}

/** The week: finished days, and today beside them. */
let picked = "";
function week(s: State): void {
  const w = s.week, n = w?.days ?? 0, bars = w?.bars ?? [], day = bars.find((b) => b.date === picked) ?? bars[6];
  $("week-word").textContent = n && w?.wastePerDay != null ? `${hm(w.wastePerDay)} a day` : "Your first day";
  $("week-sub").textContent = !w || !n ? "Tomorrow you can compare it with the next one." : `on time-wasters${n < 7 ? `, over ${n === 1 ? "one full day" : `${n} full days`} so far` : ""}${w.more === null ? "" : Math.abs(w.more) < 5 ? ", about the same as the week before" : `, ${hm(Math.abs(w.more))} ${w.more > 0 ? "more" : "less"} a day than the week before`}.${w.studyPerDay !== null ? ` You studied ${hm(w.studyPerDay)} a day.` : ""}`;
  $("week-box").hidden = !bars.length; $("week-limit").textContent = `your limit, ${hm(limit)}`;
  if (day && page === "week" && changed("stalks", [bars, limit, day.date, $("stalks").clientWidth])) {
    stalks($("stalks"), bars, limit, day.date, (date) => { picked = date; week(last!); });
    const stat = (v: number, name: string, colour: string) => { const e = el("span"), b = el("b", hm(v)); b.style.color = colour; e.append(b, ` ${name}`); return e; };
    $("day-one").replaceChildren(el("b", day.today ? "Today so far" : `${dayName(day.date, "long")}, ${dateName(day.date)}`), ...(day.waste === null ? [el("span", "Not measured.")] : [stat(day.waste, "on time-wasters", "var(--waste)"), ...(day.study !== null ? [stat(day.study, "studied", "var(--study)")] : []), ...(day.sleep !== null && !day.today ? [stat(day.sleep, "slept that night", "var(--sleep)")] : [])]));
  }
  $("week-who").textContent = !w ? "" : w.all ? "All your devices together. Every hour and every night is on your phone, and on the website." : "This computer only. Connect your phone to see both together.";
  if (!w || !n || !changed("facts", [w, limit])) return;
  const h = w.worstHours;
  $("week-facts").replaceChildren(
    row(w.under ? `${w.under} of ${n} day${n === 1 ? "" : "s"} within your limit` : n === 1 ? "Past your limit that day" : `Past your limit on all ${n} days`, `${w.best ? `${dayName(w.best, "long")} was your best day.` : `Your limit is ${hm(limit)} a day.`}${w.streak > 1 ? ` ${w.streak} days in a row within it.` : ""}`),
    ...(h && h.worstMin >= 5 ? [row(`Longest scrolling from ${hourName(h.worst)} to ${hourName((h.worst + 2) % 24)}`, `About ${spoken(h.worstMin)} in those two hours, on an average day`)] : []),
    ...(w.screenPerDay ? [row("On screens", w.all ? "A day, all devices together" : "A day, at this computer", hm(w.screenPerDay))] : []));
}

/** Your apps today, and what each counts as for you. */
const KINDS: [string, string][] = [["study", "Study"], ["waste", "Time-waster"], ["other", "Neither"], ["game", "Game"]];
function programs(s: State): void {
  if (!changed("programs", s.programs)) return;
  const at = document.activeElement as HTMLElement | null, was = at?.dataset.exe ? [at.dataset.exe, at.dataset.k] : null;
  $("programs").replaceChildren(...(s.programs.length ? s.programs.map((p) => {
    const box = el("div", "", "teach"), head = el("p"), pick = el("div", "", "pick"), name = p.exe[0]!.toUpperCase() + p.exe.slice(1).replace(/\.exe$/i, "");
    head.append(el("b", name), el("span", ` ${hm(p.min)} today${p.kind === "browser" ? ", sorted page by page" : p.kind === "news" ? ", news" : ""}${p.ruled ? ", your choice" : ""}`, "note"));
    pick.setAttribute("role", "group"); pick.setAttribute("aria-label", `What ${name} is for you`);
    for (const [k, text] of KINDS) { const b = el("button", text); b.dataset.exe = p.exe; b.dataset.k = k; b.setAttribute("aria-pressed", String(p.kind === k)); b.onclick = () => void mirror.send({ cmd: "rule", exe: p.exe, kind: k }); pick.append(b); }
    if (p.ruled) { const b = el("button", "Forget my choice", "link"); b.onclick = () => void mirror.send({ cmd: "rule", exe: p.exe, kind: null }); pick.append(b); }
    box.append(head, pick);
    return box;
  }) : [el("p", "Apps you use for a minute or more today appear here.")]));
  if (was) $("programs").querySelector<HTMLElement>(`[data-exe="${CSS.escape(was[0]!)}"][data-k="${was[1]}"]`)?.focus();
}

function account(s: State): void {
  const a = s.account, phone = s.sums.some(([n]) => n === "Phone") || s.others.some((l) => /^Phone/i.test(l));
  $("signin").hidden = !!a; $("acct").hidden = !a; $("others-box").hidden = !s.others.length;
  $("acct-word").textContent = a ? "Your account and devices" : "Connect your phone";
  $("pals-say").textContent = phone ? "Your computer and phone count together." : a ? "This computer is connected. Mirror hasn't heard from your phone today." : "Only this computer so far.";
  if (changed("pals", phone)) $("pals").replaceChildren(pal(104, true), pal(104, phone));
  if (a) { $("who").textContent = a.email; $("when").textContent = `${a.lastSync ? `Synced at ${clock(a.lastSync)}` : "Not synced yet"}. It syncs by itself every 5 minutes.${a.error ? ` ${a.error}` : ""}`; }
  if (changed("others", s.others)) $("others").replaceChildren(...s.others.map((l) => { const [name, ...rest] = said(l).split(" · "); return row(name!, rest.join(", ")); }));
}

// ---- Breaks and the study timer ----
function breakBox(open: boolean): void { $("times-box").hidden = !open; $("rest").setAttribute("aria-expanded", String(open)); }
$("rest").onclick = () => {
  if (last?.rest.until) return void mirror.send({ cmd: "break", min: 0 });
  const had = 120 - (last?.rest.left ?? 120);
  $("times").replaceChildren(...BREAK_CHOICES.map((min) => { const b = el("button", `${min < 60 ? `${min} minutes` : min === 60 ? "1 hour" : `${min / 60} hours`}, until ${clock(Date.now() + min * 60000)}`); b.onclick = () => { breakBox(false); void mirror.send({ cmd: "break", min }); }; return b; }));
  $("break-had").textContent = `${last?.settings.lockAfterBreak === false ? "" : "If you're still on a time-waster when it ends, it's put away and stays shut for 25 minutes. You can turn that off under Reminders."}${had < 1 ? "" : ` You've had ${hm(had)} of breaks today.${had > 119 ? " 2 hours a day is Mirror's guide, not a rule." : ""}`}`.trim();
  breakBox($("times-box").hidden);
};
$("off-go").onclick = () => void mirror.send({ cmd: "off", on: !offRunning });
let yesterday = false, amount = 30;
const forgot = () => { $("off-add").textContent = `Add ${hm(amount)} to ${yesterday ? "yesterday" : "today"}`; };
choices("off-day", [["0", "Today"], ["1", "Yesterday"]], (v) => { yesterday = v === "1"; forgot(); })("0");
choices("off-amount", [15, 30, 45, 60, 90, 120, 180].map((m) => [String(m), hm(m)] as const), (v) => { amount = Number(v); forgot(); })(String(amount));
forgot();
$("off-add").onclick = async () => {
  const day = yesterday ? "yesterday" : "today", added = Number(await mirror.send({ cmd: "off-add", day, min: amount })) || 0;
  $("off-added").textContent = added === amount ? `Added ${hm(added)} to ${day}.` : added ? `Added ${hm(added)}. That's as much as fits: at most 12 hours a day, and never more than your time off this computer.` : "Nothing added. At most 12 hours a day, and never more than your time off this computer.";
};

// ---- Settings ----
$("limit-down").append(icon("minus")); $("limit-up").append(icon("plus"));
$("limit-down").onclick = () => void mirror.send({ cmd: "limit", delta: -15 }); $("limit-up").onclick = () => void mirror.send({ cmd: "limit", delta: 15 });
for (const id of ["alerts", "lockAfterBreak", "chrome", "login"]) $<HTMLInputElement>(id).onchange = (e) => void mirror.send({ cmd: id, on: (e.target as HTMLInputElement).checked });
for (const id of ["login", "chrome"]) $<HTMLInputElement>(`s-${id}`).onchange = (e) => void mirror.send({ cmd: id, on: (e.target as HTMLInputElement).checked });
$<HTMLInputElement>("mini-on").onchange = (e) => void mirror.send({ cmd: "mini", on: (e.target as HTMLInputElement).checked });
const speaks = choices<Voice>("voice", VOICES, (voice) => void mirror.send({ cmd: "voice", voice }));
/** The chosen voice, and how it would put it. Tough love takes turns with the plain lines, so its example is a second reminder. */
function talk(voice: Voice): void {
  speaks(voice);
  const n = nudgeText({ app: "Instagram", hour: 16, minute: 0, minutesHere: 25, nudgesToday: voice === "blunt" ? 1 : 0, voice, eye: true });
  $("voice-say").lang = voice === "friend" ? "hi-Latn" : "en"; $("voice-say").textContent = `“${plainly(n.title)}. ${plainly(n.text)}”`.replace("?.", "?");
}
const offCam = choices<string>("offcam", [["ask", "Ask me"], ["start", "Start the timer for me"], ["off", "Do nothing"]], (mode) => void mirror.send({ cmd: "offcam", mode }));
const dims = choices<Dim>("dim", DIMS, (dim) => void mirror.send({ cmd: "dim", dim }));
$("setup-done").onclick = () => void mirror.send({ cmd: "setup-done" });
$("mini").onclick = () => void mirror.send({ cmd: "show-mini" });
$("pause").onclick = () => void mirror.send({ cmd: "pause" }); $("test").onclick = () => void mirror.send({ cmd: "test" });
$("update").onclick = () => void mirror.send({ cmd: "update" });
$("wipe").onclick = () => { if (confirm("Delete everything Mirror has stored on this computer, and sign out?")) void mirror.send({ cmd: "wipe" }); };
$("sync").onclick = () => void attempt(() => mirror.send({ cmd: "sync" })); $("out").onclick = () => void attempt(() => mirror.send({ cmd: "signout" }));
$("shut").append(pal(104, false), pal(104, false));
$<HTMLFormElement>("signin").onsubmit = (e) => {
  e.preventDefault();
  void attempt(async () => {
    await mirror.send({ cmd: "signin", email: $<HTMLInputElement>("email").value, password: $<HTMLInputElement>("password").value, words: $<HTMLInputElement>("words").value });
    $<HTMLInputElement>("password").value = $<HTMLInputElement>("words").value = "";
  });
};

// ---- One page at a time, from the menu on the left ----
const links = [...document.querySelectorAll<HTMLAnchorElement>("#side a")], names = links.map((a) => a.textContent!);
let page = "today";
function openPage(id: string): void {
  if (!links.some((a) => a.hash === `#${id}`)) id = "today";
  page = id;
  for (const sec of document.querySelectorAll<HTMLElement>(".page-sec")) sec.classList.toggle("off", sec.id !== id);
  for (const [i, a] of links.entries()) { const on = a.hash === `#${id}`; a.replaceChildren(menuEye(on), names[i]!); if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); }
  document.body.dataset.mood = id === "today" ? (last ? dayOf(last).mood : "plain") : id === "posture" ? "calm" : "plain";
  $("pages").scrollTop = 0;
  if (last) week(last);
}
document.addEventListener("click", (e) => { const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#"]'); if (a) { e.preventDefault(); openPage(a.hash.slice(1)); } });
openPage(location.hash.slice(1) || "today");
addEventListener("hashchange", () => openPage(location.hash.slice(1)));
addEventListener("resize", () => { if (last) week(last); });

// The first-run tour, over everything; "Show the tour" replays it without changing settings.
let touring = false, toured = false;
function tour(first: boolean): void {
  if (first && toured) return;
  touring = toured = true;
  const back = document.activeElement as HTMLElement | null, rest = [$("side"), $("pages")];
  $("tour").hidden = false; for (const e of rest) e.inert = true;
  startTour(eyeTour("desktop"), () => { $("tour").hidden = true; for (const e of rest) e.inert = false; touring = false; back?.focus(); if (first) void mirror.send({ cmd: "tour-done" }); });
}
$("tour-again").onclick = () => tour(false);
