import "./frame.ts";
import { dayKey, hourAverages, hourPieces, pattern, said, shiftDay, wasted, worstBest, sleepCost, sleepCostText, dayRows, desk, faceSummary, nudgeStats, phoneUse, wasteKinds, week as weekTotals, window as lastDays, changeWords, deleteOrphans, orphanRecords, readDevices, removeDevice, type Device, liveLines, readLive, buildReport, deleteAccount, download, fresh, getVault, hourly, MIN_NIGHTS, parsePacket, setUpVault, signIn, signOut, signUp, unlock, type CloudConfig, type DevicePacket, type Session, type Unlocked, type Vault } from "@mirror/shared";
import { startLanding } from "./landing.ts";
import { drawHandoff, HOURS, minutes } from "./chart.ts";
import { nightBars } from "./night.ts";
import { bigEye, pal } from "../../ui/iris.ts";
import { choices, DIMS, dimNow, dress, hm, hourName, clock, setDim, spoken, wearDim, type Dim } from "../../ui/parts.ts";
import { dateName, dayName, stalks } from "../../ui/stalks.ts";

declare const __CONFIG__: CloudConfig;
const C = __CONFIG__;
function $<T extends HTMLElement = HTMLElement>(id: string): T {
  const e = document.getElementById(id);
  if (!e) throw new Error(`Missing #${id}`);
  return e as T;
}
const val = (id: string) => $<HTMLInputElement>(id).value;

let session: Session | null = null, vault: Vault | null = null, pendingKey = "";
let me: Unlocked | null = null, cloud: DevicePacket[] = [], imported: DevicePacket[] = [], sampleRow: string | null = null;
const night = $<HTMLSelectElement>("night-pick");

// Kept for this browser tab only, so a reload does not ask again.
const SLOT = "mirror";
function remember(): void { try { if (me) sessionStorage.setItem(SLOT, JSON.stringify(me)); else sessionStorage.removeItem(SLOT); } catch { /* storage blocked */ } }
function recall(): Unlocked | null { try { return JSON.parse(sessionStorage.getItem(SLOT) ?? "null") as Unlocked | null; } catch { return null; } }

let started = false;
/** The signed-in page has its own styles; the site's are off while it shows. */
function wear(): void {
  const on = (!$("report").hidden || (!!me && $("start").hidden)) && location.hash !== "#get";
  for (const l of document.querySelectorAll<HTMLLinkElement>(".for-site")) l.media = on ? "not all" : "all";
  for (const l of document.querySelectorAll<HTMLLinkElement>(".for-report")) l.media = on ? "all" : "not all";
  $("nav").hidden = on;
  document.body.dataset.mood = "plain";
}
type View = "start" | "unlock" | "words" | "report";
function show(v: View): void {
  const report = v === "report", door = $<HTMLDialogElement>("door");
  if ($("report").hidden === report) window.scrollTo({ top: 0, behavior: "instant" });
  $("start").hidden = report;
  $("report").hidden = !report;
  wear();
  $("sign").hidden = v === "unlock" || v === "words";
  $("unlock").hidden = v !== "unlock";
  $("words").hidden = v !== "words";
  if (report || v === "start") door.close(); else if (!door.open) door.showModal();
  $("signin").hidden = !!me;
  // Pages with their own landing (next.html) say so on <body data-landing>.
  if (!report && !started) { started = true; if (!document.body.dataset.landing) startLanding(); }
  $("who").textContent = (me?.session ?? session)?.email ?? "";
  $("refresh").hidden = $("delete").hidden = !me;
  $("raw-box").hidden = !sampleRow;
  $("raw").textContent = sampleRow ?? "";
}
async function attempt(fn: () => Promise<void>): Promise<void> {
  const buttons = [...document.querySelectorAll("button")];
  $("error").textContent = $("door-error").textContent = "";
  for (const b of buttons) b.disabled = true;
  try { await fn(); } catch (e) { $($<HTMLDialogElement>("door").open ? "door-error" : "error").textContent = e instanceof Error ? e.message : "Something went wrong."; }
  for (const b of buttons) b.disabled = false;
}

async function enter(get: typeof signIn): Promise<void> {
  session = await get(C, val("email").trim(), val("password"));
  $<HTMLInputElement>("password").value = "";
  vault = await getVault(C, session);
  if (vault) return show("unlock");
  const made = await setUpVault(C, session);
  pendingKey = made.key;
  $("phrase").textContent = made.phrase;
  show("words");
}
async function open(key: string): Promise<void> {
  me = { session: session!, key };
  session = null; pendingKey = "";
  $("phrase").textContent = "";
  $<HTMLInputElement>("words-in").value = "";
  await refresh();
  $("word").focus({ preventScroll: true });
}
async function refresh(): Promise<void> {
  me!.session = await fresh(C, me!.session);
  remember();
  const d = await download(C, me!);
  lastDownload = Date.now();
  $("updated").textContent = `Last checked at ${clock(Date.now())}. It checks by itself every 5 minutes while this page is open.`;
  cloud = d.packets;
  sampleRow = d.sample;
  if (d.unreadable) $("error").textContent = `${d.unreadable} record${d.unreadable === 1 ? "" : "s"} could not be read and ${d.unreadable === 1 ? "was" : "were"} left out.`;
  render();
  startLive();
  void showDevices().catch(() => {});
}

/** "Right now": what each of your devices is doing, refreshed while the report is open. */
let livePoll = 0, liveBusy = false, lastDownload = 0;
async function showLive(): Promise<void> {
  if (!me || liveBusy || document.hidden) return;
  liveBusy = true;
  try {
    me.session = await fresh(C, me.session);
    remember();
    const notes = await readLive(C, me), lines = liveLines(null, notes, Date.now());
    // Another device just changed or stepped away (and so just synced), so download its new numbers, no button needed.
    const newest = Math.max(0, ...notes.map((n) => n.at));
    if (newest > lastDownload && Date.now() - lastDownload > 60000) { liveBusy = false; void refresh(); return; }
    $("live-lines").replaceChildren(...lines.map((l) => { const [name, ...rest] = said(l).split(" · "); return row(name!, rest.join(", ")); }));
    $("live").hidden = !lines.length;
  } catch { /* the next refresh will try again */ }
  liveBusy = false;
}
// Comes back up to date by itself: when you return to the tab, and every 5 minutes while you look at it.
document.addEventListener("visibilitychange", () => { if (!document.hidden && me && Date.now() - lastDownload > 60000) void attempt(refresh); });
setInterval(() => { if (!document.hidden && me && Date.now() - lastDownload > 5 * 60000) void attempt(refresh); }, 60000);
function startLive(): void { clearInterval(livePoll); void showLive(); livePoll = window.setInterval(() => void showLive(), 30000); }

const packets = (): DevicePacket[] => [...cloud, ...imported].filter((p) => !p.demo);
const el = (tag: string, text = "", cls = ""): HTMLElement => { const e = document.createElement(tag); e.textContent = text; e.className = cls; return e; };
/** A line in a list: what it is, a note under it, and its number. */
function row(name: string, note: string, value = ""): HTMLElement {
  const r = el("div", "", "row"), t = el("span");
  t.append(el("b", name), ...(note ? [el("span", note, "note")] : []));
  r.append(t, ...(value ? [el("span", value, "num")] : []));
  return r;
}
function table(head: string[], rows: string[][]): HTMLTableElement {
  const t = document.createElement("table");
  const add = (cells: string[], top: boolean) => {
    const tr = document.createElement("tr");
    cells.forEach((c, i) => { const e = document.createElement(top || !i ? "th" : "td"); e.textContent = c; e.scope = top ? "col" : "row"; if (e.tagName === "TD") e.removeAttribute("scope"); tr.append(e); });
    t.append(tr);
  };
  add(head, true);
  for (const r of rows) add(r, false);
  return t;
}

const face = bigEye($("eye"));
const NAMES: Record<string, string> = { shortVideo: "Short videos", social: "Social feeds", video: "Video and streaming", browse: "Shopping, scores, games", news: "News" };
/** The day shown in the eye and the hours: one you chose, or null for an average day. */
let picked: string | null = null;
const choose = (date: string | null): void => { picked = date === picked ? null : date; render(); };
function render(): void {
  show("report");
  const ps = packets(), r = buildReport(ps, false), rows = dayRows(ps), today = dayKey(Date.now()), till = shiftDay(today, -1);
  // Finished days only: today isn't over, and would make every morning look like a success.
  const now = lastDays(rows, till, 7), before = lastDays(rows, till, 7, 1), w = weekTotals(now), old = weekTotals(before), n = w.days, per = (m: number | null) => (m === null || !n ? null : m / n), waste = per(w.doomMin), study = per(w.studyMin);
  if (picked && !r.dates.includes(picked)) picked = null;
  night.replaceChildren(new Option("An average day", ""), ...[...r.dates].reverse().map((d) => new Option(d === today ? "Today so far" : `${dayName(d)}, ${dateName(d)}`, d)));
  night.value = picked ?? "";

  const more = waste !== null && before.length >= 4 ? Math.round(waste - (old.doomMin ?? 0) / before.length) : null;
  $("word").textContent = waste !== null ? `${hm(waste)} a day` : rows.length ? "A quiet week" : "Nothing here yet";
  $("word-sub").textContent = waste !== null ? `on time-wasters${n < 7 ? `, over ${n === 1 ? "one full day" : `${n} full days`}` : ", over the last 7 days"}${more === null ? "" : Math.abs(more) < 5 ? ", about the same as the week before" : `, ${hm(Math.abs(more))} ${more > 0 ? "more" : "less"} a day than the week before`}.`
    : rows.length ? "No device has sent a full day in the last 7. Older days are below." : "Connect Mirror on your phone, on Windows or in Chrome with this account. Your days appear here after the first sync.";

  // The eye: when the long scrolling happened, on both devices together.
  const day = rows.find((x) => x.date === picked)?.all, l = hourly(ps, "laptop", picked), p = hourly(ps, "phone", picked), long = Array.from({ length: 24 }, (_, h) => (l?.[h] ?? 0) + (p?.[h] ?? 0)), sum = long.reduce((x, y) => x + y, 0);
  const name = picked ? (picked === today ? "Today so far" : `${dayName(picked, "long")}, ${dateName(picked)}`) : "An average day", spent = picked ? wasted(day) : waste;
  face.show({ pieces: hourPieces(new Array<number>(24).fill(0), long), upto: 144, value: spent === null ? "–" : hm(spent), label: spent === null ? "nothing yet" : picked ? "on time-wasters" : "a day" });
  const peak = worstBest(long);
  $("eye-say").textContent = `${name}. ${sum >= 1 && peak ? `The red threads are long scrolling, on a clock with noon at the top. Most of it was from ${hourName(peak.worst)} to ${hourName((peak.worst + 2) % 24)}.` : "No long scrolling, so no red threads."}`;
  $("eye").setAttribute("aria-label", `${name}: ${spent === null ? "not measured" : `${spoken(spent)} on time-wasters`}, ${spoken(sum)} of long scrolling`);
  const total = (v: number | null | undefined, label: string) => { const d = el("div", "", "total"), t = el("span"); t.append(el("span", v == null ? "–" : hm(v), "num"), el("span", label, "note")); d.append(t); return d; };
  $("eye-say").hidden = $("day-totals").hidden = $("found").hidden = $("hours-box").hidden = !rows.length;
  $("day-totals").replaceChildren(total(picked ? day?.studyMin : study, picked ? "studied" : "studied a day"), total(picked ? day?.sleepMin : w.sleepAvg, picked ? "slept that night" : "slept a night"));

  const bars = Array.from({ length: 8 }, (_, i) => shiftDay(today, i - 7)).map((date) => { const x = rows.find((y) => y.date === date)?.all; return { date, today: date === today, waste: wasted(x), study: x?.studyMin ?? null }; });
  $("week-box").hidden = !bars.some((b) => b.waste !== null);
  if (!$("week-box").hidden) stalks($("stalks"), bars, null, picked ?? "", choose);

  const ready = r.nights.filter((x) => x.sleepMin !== null && x.laptopLateMin !== null && x.phoneLateMin !== null).length, cost = sleepCost(rows, []), says = cost ? sleepCostText(cost) : [];
  const card = (text: string, note: string) => { const d = el("div", "", "card"); d.append(el("p", text), ...(note ? [el("p", note, "note")] : [])); return d; };
  const wasOpen = !!document.querySelector<HTMLDetailsElement>("#cards details")?.open;
  const found = [...says.map((t) => card(pattern(t), "")), ...r.insights.slice(0, 4).map((i) => card(pattern(i.text), ""))];
  const others = document.createElement("details"); others.open = wasOpen; others.append(el("summary", found.length === 3 ? "One more" : `${found.length - 2} more`), ...found.slice(2));
  $("cards").replaceChildren(...(found.length ? [...found.slice(0, 2), el("p", "Linked, not proven: these went together. Late phone use also makes a measured night shorter by itself.", "note"), ...(found.length > 2 ? [others] : [])] : [card(ready < MIN_NIGHTS ? "Not enough nights yet." : "Nothing clear so far.", ready < MIN_NIGHTS ? `Mirror needs ${MIN_NIGHTS} nights with your laptop, your phone and your sleep measured. You have ${ready}.` : "Your days and nights don't move together in a way that's more than chance.")]));

  const nights = r.nights.filter((x) => x.date !== today).slice(-30), slept = nights.slice(-7).map((x) => x.sleepMin).filter((x): x is number => x !== null);
  $("nights-box").hidden = !nights.some((x) => x.sleepMin !== null);
  $("nights-say").textContent = slept.length ? `${hm(slept.reduce((x, y) => x + y, 0) / slept.length)} a night lately. Choose a night to see the day before it.` : "Choose a night to see the day before it.";
  nightBars($("moons"), nights, picked, choose);

  const missing = [l ? "" : "laptop", p ? "" : "phone"].filter(Boolean).join(" or ");
  $("sub").textContent = `Minutes of long scrolling in each hour, ${picked ? (picked === today ? "today so far" : `on ${dayName(picked, "long")}, ${dateName(picked)}`) : `on an average day`}.${missing && missing !== "laptop or phone" ? ` Nothing from your ${missing}.` : ""}`;
  $("chart").hidden = !l && !p;
  $("chart-empty").hidden = !!(l || p);
  drawHandoff($("chart"), $("tip"), l, p);
  // On a phone the chart is wider than the screen: start at the evening, where one screen hands over to the other.
  requestAnimationFrame(() => { $("chart").scrollLeft = $("chart").scrollWidth; });
  $("table").replaceChildren(table(["From", "Laptop", "Phone"], HOURS.map((h) => [hourName(h), minutes(l?.[h] ?? null), minutes(p?.[h] ?? null)])));

  const kinds = Object.entries(wasteKinds(now) ?? {}).filter(([, v]) => v >= 1).sort((x, y) => y[1] - x[1]);
  $("kinds-box").hidden = !kinds.length;
  $("kinds").replaceChildren(...kinds.map(([k, v]) => { const x = row(NAMES[k] ?? k, "", hm(v)), i = el("i", "", "meter"); i.style.width = `${Math.max(3, (100 * v) / kinds[0]![1])}%`; x.firstElementChild!.append(i); return x; }));

  week(now, w);
  const m = (v: number | null | undefined, text = hm) => (v == null ? "–" : text(v)), num = (v: number | null | undefined) => m(v, String);
  $("nights").replaceChildren(table(["Day", "Time-wasters", "Studied", "On screens", "Slept", "Laptop after 11 pm", "Phone after 11 pm", "Slouching", "At the desk", "Breaks from the desk", "Blinks a minute"], [...r.nights].reverse().map((x) => { const a = rows.find((y) => y.date === x.date)?.all; return [`${dayName(x.date)}, ${dateName(x.date)}`, m(wasted(a)), m(a?.studyMin), m(a?.screenMin), m(x.sleepMin), m(x.laptopLateMin), m(x.phoneLateMin), m(x.slouchPct, (v) => `${v}%`), m(x.deskMin), num(x.breaks), num(x.blinkPerMin)]; })));
}
/** The rest of the week's numbers: only the ones that were measured. */
function week(now: ReturnType<typeof dayRows>, w: ReturnType<typeof weekTotals>): void {
  $("week").hidden = !now.length;
  if (!now.length) return;
  const use = phoneUse(now), n = nudgeStats(now), sat = now.reduce((a, r) => a + (r.all.postureNudges ?? 0), 0), dl = desk(now, "laptop"), dp = desk(now, "phone"), f = faceSummary(now), h = worstBest(hourAverages(now)), of = (p: number) => `About ${Math.round(p / 10)} checks in every 10`;
  $("week-sub").textContent = `The last ${w.days === 1 ? "full day" : `${w.days} full days`}, all your devices together.`;
  $("week-more").replaceChildren(...[
    w.screenMin !== null && row("On screens", "A day, all devices together", hm(w.screenMin / w.days)),
    h && h.worstMin >= 5 && row(`Longest scrolling from ${hourName(h.worst)} to ${hourName((h.worst + 2) % 24)}`, "In those two hours, on an average day", hm(h.worstMin)),
    use.pickups != null && row("Phone unlocks", "A day", String(use.pickups)),
    n && row("Reminders", n.shown ? `After ${n.worked} of them you were studying within 3 minutes` : "None were needed", String(n.shown)),
    dl?.slouchPct != null && row("Slouching at the laptop", `${of(dl.slouchPct)}`, `${dl.slouchPct}%`),
    dp?.slouchPct != null && row("Slouching over the phone", `${of(dp.slouchPct)}`, `${dp.slouchPct}%`),
    sat > 0 && row("Posture reminders", "This week", String(sat)),
    f && row("Facing the screen", "When the camera looked", `${f.focus}%`),
    f && row("Looked drowsy", "When the camera looked", `${f.drowsyPct}%`),
    f?.smilingPct != null && row("Smiling", "What your face showed, not how you felt", `${f.smilingPct}%`),
  ].filter((x): x is HTMLElement => !!x));
}

// ---- Lock: forget the key on this computer, keep the sign-in ------------------------------------------
const LOCK_AFTER_MS = 15 * 60000;
let lastActive = Date.now();
for (const ev of ["pointerdown", "keydown", "scroll", "pointermove"]) addEventListener(ev, () => { lastActive = Date.now(); }, { passive: true });
async function lock(): Promise<void> {
  if (!me) return;
  session = me.session; me = null; cloud = []; sampleRow = null; clearInterval(livePoll);
  remember();
  $("devices").replaceChildren(); $("new-words").hidden = true; $("new-phrase").textContent = "";
  try { vault = await getVault(C, session); } catch { vault = null; }
  if (vault) { show("unlock"); $("door-error").textContent = "Locked. Enter your recovery words to see your report again."; } else reset();
}
// Locks itself after 15 idle minutes, or 15 minutes after the tab was left in the background.
setInterval(() => { if (me && Date.now() - lastActive > LOCK_AFTER_MS) void lock(); }, 30000);

// ---- Your devices -------------------------------------------------------------------------------------------
const KIND: Record<Device["kind"], string> = { browser: "Chrome extension", desktop: "Windows app", phone: "Phone app" };
async function showDevices(): Promise<void> {
  if (!me) return;
  const list = (await readDevices(C, me)).filter((d) => !d.removed).sort((a, b) => b.last - a.last);
  $("devices-box").hidden = $("change-box").hidden = false;
  $("devices").replaceChildren(...(list.length ? list.map((d) => {
    const days = Math.floor((Date.now() - d.last) / 86400000), li = row(d.name, `${KIND[d.kind]}. Last synced ${days < 1 ? "today" : days === 1 ? "yesterday" : `${days} days ago`}`), rm = el("button", "Remove", "soft") as HTMLButtonElement;
    rm.setAttribute("aria-label", `Remove ${d.name}`);
    rm.onclick = () => { if (confirm(`Remove "${d.name}"? Everything it uploaded is deleted, and it signs itself out next time it syncs.`)) void attempt(async () => { me!.session = await fresh(C, me!.session); await removeDevice(C, me!, d.id); await refresh(); }); };
    li.append(rm);
    return li;
  }) : [el("p", "None have synced yet. Each one appears after its next sync.")]));
  // Records from installs before device ids were kept (they made days count twice).
  const orphans = list.length ? await orphanRecords(C, me) : [];
  $("orphans").hidden = !orphans.length;
  $("orphans-text").textContent = `${orphans.length} record${orphans.length === 1 ? "" : "s"} ${orphans.length === 1 ? "belongs" : "belong"} to none of these devices. They are left over from old installs and can make days count twice. Delete them only once every device you still use is in the list.`;
  $("clean").onclick = () => { if (confirm(`Delete ${orphans.length} leftover record(s)?`)) void attempt(async () => { me!.session = await fresh(C, me!.session); await deleteOrphans(C, me!, orphans); await refresh(); }); };
}

function reset(): void {
  me = null; session = null; vault = null; pendingKey = ""; cloud = []; imported = []; sampleRow = null;
  remember();
  show("start");
}

$<HTMLFormElement>("login").onsubmit = (e) => {
  e.preventDefault();
  const create = (e.submitter as HTMLButtonElement | null)?.id === "create";
  void attempt(() => enter(create ? signUp : signIn));
};
$<HTMLFormElement>("unlock-form").onsubmit = (e) => {
  e.preventDefault();
  void attempt(async () => open(await unlock(session!, vault!, val("words-in"))));
};
$("saved").onclick = () => void attempt(() => open(pendingKey));
for (const id of ["signin", "join", "join2"]) $(id).onclick = () => $<HTMLDialogElement>("door").showModal();
// The account already exists once the words are shown: closing the dialog now would lose them for good.
const keepOpen = (): boolean => { if (!pendingKey) return false; $("door-error").textContent = "Write the recovery words down first, then press \"I've written them down\"."; return true; };
$("shut").onclick = () => { if (!keepOpen()) $<HTMLDialogElement>("door").close(); };
$<HTMLDialogElement>("door").oncancel = (e) => { if (keepOpen()) e.preventDefault(); };
window.addEventListener("beforeunload", (e) => { if (pendingKey) e.preventDefault(); });
// Lost the words: nothing on the server can be opened without them, so the way out is to start over.
$("lost").onclick = () => {
  if (!confirm("Delete this account and everything on the server, so you can start again? This cannot be undone.")) return;
  void attempt(async () => { session = await fresh(C, session!); await deleteAccount(C, session); reset(); $("error").textContent = "Account deleted. You can create a new one."; });
};
$<HTMLDialogElement>("door").onclose = () => {
  // Walking away before unlocking forgets the half-finished sign-in.
  if (!me && session) { session = null; vault = null; pendingKey = ""; $("phrase").textContent = ""; show($("report").hidden ? "start" : "report"); }
};
$("refresh").onclick = () => void attempt(refresh);
$("lock").onclick = () => void attempt(lock);
$<HTMLFormElement>("change-form").onsubmit = (e) => {
  e.preventDefault();
  void attempt(async () => {
    me!.session = await fresh(C, me!.session);
    const phrase = await changeWords(C, me!.session, val("old-words"));
    $<HTMLInputElement>("old-words").value = "";
    $("new-phrase").textContent = phrase;
    $("new-words").hidden = false;
  });
};
night.onchange = () => { picked = night.value || null; render(); };
$("out").onclick = () => void attempt(async () => {
  const s = me?.session ?? session;
  reset();
  if (s) await signOut(C, s).catch(() => {});
});
$("export").onclick = () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify([...cloud, ...imported], null, 2)], { type: "application/json" }));
  a.download = "mirror-export.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$("file").onclick = () => $("file-in").click();
$<HTMLInputElement>("file-in").onchange = (e) => void attempt(async () => {
  const input = e.target as HTMLInputElement, f = input.files?.[0];
  if (!f) return;
  const v = parsePacket(f.size > 8192 ? "" : await f.text());
  input.value = "";
  if (!v.ok) throw new Error(v.error);
  imported = [...imported.filter((p) => p.date !== v.packet.date || p.device !== v.packet.device || p.demo !== v.packet.demo), v.packet];
  render();
});
$("delete").onclick = () => {
  if (!confirm("Delete your account and every record on the server? This cannot be undone.")) return;
  void attempt(async () => {
    me!.session = await fresh(C, me!.session);
    await deleteAccount(C, me!.session);
    reset();
    $("error").textContent = "Account and cloud data deleted. Wipe each device to clear its own copy.";
  });
};

$("login").hidden = !C.url;
$("off").hidden = !!C.url;
// Back from the link in the confirmation email. Supabase puts a session in the address; Mirror doesn't use it
// (signing in also needs your recovery words), so it is cleared from the address bar straight away.
const back = new URLSearchParams(location.hash.slice(1));
if (back.has("access_token") || back.has("error_description")) {
  history.replaceState(null, "", location.pathname + location.search);
  queueMicrotask(() => {
    $<HTMLDialogElement>("door").showModal();
    $("door-error").textContent = back.get("error_description")?.replace(/\+/g, " ") ?? "Email confirmed. Sign in to finish setting up.";
  });
}
// The eyes in the sign-in window, and night colours for the signed-in page.
$("door-pals").append(pal(72, true), pal(72, true));
dress(); wearDim(dimNow());
choices<Dim>("dim", DIMS, setDim)(dimNow());
setInterval(() => wearDim(dimNow()), 60000);
let width = innerWidth;
addEventListener("resize", () => { if (me && !$("report").hidden && innerWidth !== width) { width = innerWidth; render(); } });
me = recall();
wear();
if (me) void attempt(refresh).then(() => { if ($("report").hidden) reset(); });
else show("start");

// The download section is its own page: "Download" (#get) shows only it; anything else shows the normal site.
function downloadPage(): void {
  const on = location.hash === "#get";
  wear();
  if (on !== document.body.classList.contains("dl-page")) window.scrollTo({ top: 0, behavior: "instant" });
  document.body.classList.toggle("dl-page", on);
}
addEventListener("hashchange", downloadPage);
downloadPage();
