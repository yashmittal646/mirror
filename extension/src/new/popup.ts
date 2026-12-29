import { allToday, BREAK_CHOICES, breakUntil, dayKey, dayStart, headline, hourPieces, moodFor, nudgeText, offAll, offState, offWords, PIECE_MIN, plainly, said, VOICES, voiceOf, type Break, type Gap, type Live, type OffNote, type OffSession, type Voice } from "@mirror/shared";
import { loadLook } from "../look.ts";
import { REPORT_URL } from "../sync.ts";
import { bigEye } from "../../../ui/iris.ts";
import { $, el, onState } from "../dom.ts";
import { clock as nowOf, current, load, loadPosture, send } from "../store.ts";
import { newDay } from "../tracker.ts";
import { stay, type Runs } from "../runs.ts";
import { choices, clock, dimNow, dress, hm, icon, setDim } from "./ui.ts";
import { pageWords, pullWhy, quietWhy, spoken, type Front } from "./words.ts";

// Right after Chrome starts, this popup is the one that opens, whichever look you chose. Nothing below runs then.
if ((await loadLook()) === "classic") { location.replace("../popup.html"); await new Promise(() => {}); }
dress();
// On a small screen Chrome makes this window shorter than it asks for. The eye gives up the room, so every button stays in view.
const fit = (): void => { if (innerHeight >= 400 && innerHeight < 580) document.documentElement.style.setProperty("--h", `${innerHeight}px`); };
addEventListener("resize", fit); fit();
const face = bigEye($("eye")), ZERO = new Array<number>(24).fill(0), LIMIT = { min: 15, max: 300, step: 15 }, KINDS: Record<string, string> = { shortVideo: "Short videos", social: "Social feeds", video: "Video and streaming", browse: "Shopping, scores, games", news: "News" };
const get = async <T,>(area: "local" | "session", key: string): Promise<T | undefined> => (await chrome.storage[area].get(key))[key] as T | undefined;
/** The first line stays on one line: a longer one is set smaller, as on the phone. */
const title = (text: string): void => { const h = $("word"); h.textContent = text; h.style.fontSize = ""; if (h.scrollWidth > h.clientWidth) h.style.fontSize = `${Math.floor((parseFloat(getComputedStyle(h).fontSize) * h.clientWidth) / h.scrollWidth)}px`; };
void document.fonts.ready.then(() => title($("word").textContent!));
let offRunning = false, limit = 60, asking = false;
/** The page in front as the background sorts it now, and your own rule for it. The live number is up to a minute old. */
let front: Front | null = null, looked = false, rule: string | null = null, target: { type: "site" | "channel"; key: string } | null = null;

const draw = async (): Promise<void> => {
  const s = await load(), t = current(s), now = nowOf(s), key = dayKey(now), d = t.days[key] ?? newDay(), breaks = (await get<Break[]>("local", "breaks")) ?? [], until = breakUntil(breaks, Date.now()), others = (await get<Live[]>("session", "others")) ?? [], account = await get<{ lastSync: number; session: { email: string } }>("local", "account");
  limit = (await get<number>("local", "limit")) ?? 60;
  // Today on all your devices: this browser's own minutes plus what the others last said.
  const mine = d.wasteMin ?? 0, read = d.studyMin ?? 0, wasted = s.demo ? mine : allToday("browser", others, mine, key, "wasteToday"), studied = s.demo ? read : allToday("browser", others, read, key, "studyToday");
  const today = s.demo ? [] : others.filter((l) => l.device !== "browser" && dayKey(l.at) === key);
  const off = await get<{ s: OffSession | null; gaps: Gap[]; notes?: OffNote[] }>("local", "off"), notes = offAll(off?.s ? { d: "browser", s: off.s, gaps: off.gaps, at: Date.now() } : null, off?.notes ?? [], others.flatMap((l) => (l.offStudy && l.device !== "browser" ? [l.offStudy] : [])));
  const st = offState(notes, breaks, Date.now()), showOff = st && (st.running || Date.now() - (st.endAt ?? 0) < 30 * 60000) && st.endAt !== st.s.since;
  offRunning = !!st?.running;

  // The lids and the first line: how the day is going, in the phone's own words. Under it: the page in front.
  const here = s.demo ? (s.doing ? { kind: s.doing.kind ?? "other", label: s.doing.label } : null) : front, stretch = s.demo ? t.feedMin : Math.round(stay(await get<Runs>("session", "runs"), Date.now(), here?.label ?? ""));
  const p = pageWords(here, stretch, t.parts === null ? null : t.score), resting = until > 0, left = Math.max(1, Math.ceil((until - Date.now()) / 60000)), over = wasted >= limit, mood = resting ? "rest" : moodFor(wasted, limit), pulled = p.pulled && !resting;
  document.body.dataset.mood = mood;
  title(resting ? "On a break" : offRunning ? "Study timer is on" : headline(wasted, studied, limit, new Date(now).getHours()));
  const counting = st ? said(offWords(st, notes)) : "", byApp = breaks.find((b) => b[1] === until)?.[2] === 1;
  $("doing").textContent = resting ? `Until ${clock(until)}${byApp ? "" : ", or 2 minutes after you leave the time-wasters"}. ${byApp ? "Time-wasters" : "They"} don't count, and no reminders come.` : offRunning ? `${hm(st!.min)} so far. ${counting === "Counting" ? "It pauses while you use a page or an app" : counting}.` : looked || s.demo ? p.text : ""; // nothing yet, rather than something untrue
  // Mirror asks only about a page it can't sort. For the rest, "Change" is there.
  const can = !!target && !resting && !offRunning && !pulled, ask = can && p.unknown && !rule;
  $("change").hidden = !can || ask; $("change").setAttribute("aria-expanded", String(asking && can)); $("change").textContent = asking ? "Done" : "Change"; $("teach").hidden = !ask && !(asking && can);
  const from = dayStart(now);
  face.show({
    pieces: hourPieces(d.hourlyStudy ?? ZERO, d.hourlyWaste ?? ZERO), upto: Math.min(144, Math.ceil((now - from) / (PIECE_MIN * 60000))), ...(resting ? {} : { used: wasted / Math.max(1, limit) }), pulled, closed: resting ? 1 : 0, lashes: Math.ceil(left / 5),
    value: resting ? String(left) : hm(Math.abs(limit - wasted)), label: resting ? (left === 1 ? "minute left" : "minutes left") : over ? "over your limit" : `left of ${hm(limit)}`,
  });
  $("eye").setAttribute("aria-label", `${resting ? `The eye is shut: ${spoken(left)} left of your break` : `${spoken(Math.abs(limit - wasted))} ${over ? "over your limit of" : "left of"} ${spoken(limit)}`}. Open your day, hour by hour`);
  $("wasted").textContent = hm(wasted); $("studied").textContent = hm(studied);
  // The eye has room for "left" only: what it's left of stands here.
  $("where").textContent = `${today.length ? "Today, on all your devices" : account ? "Today, in Chrome. Nothing from your other devices yet" : "Today, in Chrome"}. Your limit is ${hm(limit)}`;
  $("rest").textContent = resting ? "End the break" : "Take a break"; $("off").textContent = offRunning ? "Stop the timer" : "Study timer";
  $("week").textContent = account ? "Your week" : "Connect your phone"; $("week").hidden = !!account && !REPORT_URL;
  // A time-waster has you: the way out comes first. Only for the page in front, since it closes that.
  $("shut").hidden = $("is-study").hidden = !pulled; $("off").hidden = pulled && !offRunning; $("is-study").classList.toggle("wide", offRunning);
  // "On all your devices" is said only to someone who has connected them.
  for (const e of document.querySelectorAll<HTMLElement>(".linked")) e.hidden = !account;

  // Your day, in numbers that add up.
  const books = d.offMin ?? 0, of = (device: string) => today.filter((l) => l.device === device), sums: [string, number, number][] = [["Chrome", mine, Math.max(0, read - books)], ...([["desktop", "Windows app"], ["phone", "Phone"]] as const).flatMap(([k, name]) => (of(k).length ? [[name, Math.max(...of(k).map((l) => l.wasteToday)), Math.max(...of(k).map((l) => l.studyToday ?? 0))] as [string, number, number]] : [])), ...(books ? [["Books and notes", 0, books] as [string, number, number]] : [])];
  const some = (n: number) => (n < 0.5 ? "–" : hm(n)), line = ([name, w, r]: [string, number, number], all = false) => { const tr = el("tr", ""), th = el("th", name); th.setAttribute("scope", "row"); if (all) tr.className = "all"; tr.append(th, ...[w, r].map((n, i) => { const c = el("td", some(n)); c.className = i ? "s" : "w"; if (n < 0.5) c.setAttribute("aria-label", "none"); return c; })); return tr; };
  $("sums").replaceChildren(...sums.map((x) => line(x)), ...(sums.length > 1 ? [line(["Together", wasted, studied], true)] : []));
  const rows = Array.from({ length: 24 }, (_, i) => (i + 4) % 24).map((h) => [h, d.hourlyStudy?.[h] ?? 0, d.hourlyWaste?.[h] ?? 0] as const).filter(([, a, b]) => a + b > 0);
  $("hours-none").hidden = rows.length > 0; $("hours-key").hidden = !rows.length;
  $("hours").replaceChildren(...rows.map(([h, a, b]) => { const r = el("div", ""), name = el("span", h === 12 ? "noon" : h === 0 ? "midnight" : `${h % 12} ${h < 12 ? "am" : "pm"}`), bar = el("i", ""); r.className = "bar"; r.setAttribute("role", "listitem"); r.setAttribute("aria-label", `${name.textContent}: ${[b ? `${spoken(b)} on time-wasters` : "", a ? `${spoken(a)} studied` : ""].filter(Boolean).join(", ")}`); for (const [cls, v] of [["w", b], ["s", a]] as const) if (v) { const u = el("u", ""); u.className = cls; u.style.width = `${(100 * v) / 60}%`; bar.append(u); } const w = el("em", b ? `${b}m` : ""), z = el("em", a ? `${a}m` : ""); w.className = "w"; z.className = "s"; r.append(name, bar, w, z); return r; }));
  const kinds = Object.entries(d.wasteKinds ?? {}).filter((x): x is [string, number] => (x[1] ?? 0) >= 1).sort((x, y) => y[1] - x[1]);
  $("kinds-box").hidden = kinds.length < 2;
  $("kinds").replaceChildren(...kinds.map(([k, n]) => { const r = el("div", ""), name = el("span", ""), num = el("span", hm(n)); r.className = "row"; num.className = "num"; name.append(el("b", KINDS[k] ?? k)); r.append(name, num); return r; }));
  $("screen").textContent = hm(d.screenMin); $("late").textContent = hm(d.lateNightMin); $("late-row").hidden = d.lateNightMin < 1; $("doom").textContent = hm(d.doomMin);
  $("sent").textContent = String(d.nudges); $("sent-note").textContent = d.nudges && d.nudgeBack ? `Today. After ${d.nudgeBack} of them you were studying within 3 minutes` : "Today";
  $("pull-row").hidden = t.parts === null || resting; $("pull").textContent = `${Math.round(t.score)} of 100`; $("pull-why").textContent = t.parts ? pullWhy(t.parts, Math.max(stretch, t.feedMin)) : "";

  // The study timer: the session your devices share, as the background last saw it.
  $("off-q").textContent = showOff ? `${hm(st.min)} so far. ${counting}.` : `For books, notes or a class. Start it and look away from the screen: the time counts as study.${books ? ` ${hm(books)} from books and notes so far today.` : ""}`;
  $("off-go").textContent = offRunning ? "Stop the timer" : "Start the timer";

  const lock = (await get<boolean>("local", "lockAfterBreak")) !== false, had = breaks.reduce((a, b) => a + (dayKey(b[0]) === dayKey(Date.now()) ? Math.max(0, Math.min(Date.now(), b[1]) - b[0]) : 0), 0) / 60000;
  $("break-end").hidden = !lock; $("break-had").textContent = had < 1 ? "" : `You've had ${hm(had)} of breaks today.${had > 119 ? " 2 hours a day is Mirror's guide, not a rule." : ""}`;

  $("limit").textContent = hm(limit); $<HTMLButtonElement>("limit-down").disabled = limit <= LIMIT.min; $<HTMLButtonElement>("limit-up").disabled = limit >= LIMIT.max;
  $<HTMLInputElement>("alerts").checked = (await get<{ on: boolean }>("local", "alerts"))?.on ?? true;
  $<HTMLInputElement>("lock").checked = lock;
  const quiet = ((await get<[number, string, string][]>("local", "heldBack")) ?? []).at(-1);
  $("held").textContent = quiet && dayKey(quiet[0]) === dayKey(Date.now()) ? ` None came at ${clock(quiet[0])}: ${quietWhy(quiet[2])}.` : "";
  const { voice: v, blunt } = await chrome.storage.local.get(["voice", "blunt"]);
  talk(voiceOf(v, blunt));
  const pos = await loadPosture(), seen = pos.last, seemed = pos.face && Date.now() - pos.face.at < 30 * 60000 && pos.face.drowsy ? `. You looked drowsy, ${clock(pos.face.at)}` : "";
  $("posture-note").textContent = (pos.old ? "Show Mirror your good posture again" : !pos.base ? "Off. Mirror can look now and then and tell you when you slouch" : pos.desk ? "Checked by Mirror for Windows" : pos.error ? pos.error : !seen ? "On. The first look comes within a minute" : `${!seen.present ? "Nobody at the desk" : seen.slouching === null ? "Couldn't see you clearly" : seen.slouching ? "Slouching" : "Sitting well"}, ${clock(seen.at)}`) + seemed;
  $("sit").hidden = !pos.base && !pos.old; $("sit-note").textContent = $("posture-note").textContent;
  $("account-note").textContent = account ? `${account.session.email}. ${account.lastSync ? `Synced at ${clock(account.lastSync)}` : "Not synced yet"}` : "Connect your phone, so both count together";
  $("banner").hidden = !s.demo;
};
onState(draw);

// ---- Breaks: how long, and when it ends -------------------------------------------------------------------
$("rest").onclick = async () => {
  if (breakUntil((await get<Break[]>("local", "breaks")) ?? [], Date.now())) return void send({ cmd: "break", min: 0 });
  $("times").replaceChildren(...BREAK_CHOICES.map((min) => { const b = el("button", min < 60 ? `${min} minutes` : min === 60 ? "1 hour" : `${min / 60} hours`) as HTMLButtonElement; b.append(el("small", `until ${clock(Date.now() + min * 60000)}`)); b.onclick = () => { panel(null); void send({ cmd: "break", min }); }; return b; }));
  panel("break");
};
// The page that has you, closed; Mirror's popup goes with it.
$("is-study").onclick = () => void send({ cmd: "card", action: "study" }).then(look);
$("shut").onclick = async () => { const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true }); if (tab?.id !== undefined) await chrome.tabs.remove(tab.id); window.close(); };

// ---- Panels -------------------------------------------------------------------------------------------------
let opened: HTMLElement | null = null, came: HTMLElement | null = null;
function panel(id: string | null): void {
  opened?.classList.remove("on");
  const next = id ? $(id) : null;
  $("scrim").classList.toggle("on", !!next);
  document.querySelector<HTMLElement>(".front")!.inert = !!next;
  if (next) { came = document.activeElement as HTMLElement | null; next.classList.add("on"); next.querySelector<HTMLElement>("[data-close]")!.focus({ preventScroll: true }); next.querySelector(".in")!.scrollTop = 0; } else came?.focus();
  opened = next;
}
for (const b of document.querySelectorAll<HTMLElement>("[data-open]")) b.onclick = () => { if (b.id === "off" && offRunning) return void send({ cmd: "off", on: false }); panel(b.dataset.open!); };
$("gear").onclick = () => panel("settings");
$("scrim").onclick = () => panel(null);
for (const b of document.querySelectorAll<HTMLElement>("[data-close]")) b.onclick = () => panel(null);
// Escape shuts an open panel first, and the popup only after that.
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && opened) { e.preventDefault(); panel(null); } });

// ---- Study timer --------------------------------------------------------------------------------------------
$("off-go").onclick = () => { void send({ cmd: "off", on: !offRunning }); if (!offRunning) panel(null); };
// Added afterwards: which day, how long, and only then the button that says exactly what it will do.
let yesterday = false, min = 30;
const forgot = () => { $("off-add").textContent = `Add ${hm(min)} to ${yesterday ? "yesterday" : "today"}`; };
choices("off-day", [["0", "Today"], ["1", "Yesterday"]], (v) => { yesterday = v === "1"; forgot(); })("0");
choices("off-min", [15, 30, 45, 60, 90, 120, 180].map((m) => [String(m), m === 90 ? "1.5h" : hm(m)] as const), (v) => { min = Number(v); forgot(); })(String(min));
forgot();
$("off-add").onclick = async () => {
  const r = (await send({ cmd: "off-add", yesterday, min })) as { added?: number } | undefined, added = r?.added ?? 0, day = yesterday ? "yesterday" : "today";
  $("off-added").textContent = added === min ? `Added ${hm(added)} to ${day}.` : added ? `Added ${hm(added)}. That's as much as fits: at most 12 hours a day, and never more than your time off this laptop.` : `Nothing added. At most 12 hours a day, and never more than your time off this laptop.`;
};

// ---- Settings -------------------------------------------------------------------------------------------------
$("limit-down").append(icon("minus")); $("limit-up").append(icon("plus"));
const nudge = (by: number) => void chrome.storage.local.set({ limit: Math.max(LIMIT.min, Math.min(LIMIT.max, limit + by)) });
$("limit-down").onclick = () => nudge(-LIMIT.step); $("limit-up").onclick = () => nudge(LIMIT.step);
$<HTMLInputElement>("alerts").onchange = (e) => void send({ cmd: (e.target as HTMLInputElement).checked ? "alerts-on" : "alerts-off" });
$<HTMLInputElement>("lock").onchange = (e) => void chrome.storage.local.set({ lockAfterBreak: (e.target as HTMLInputElement).checked });
/** The voices, and how the chosen one would put it. Tough love takes turns with the plain lines, so its example is a second reminder. */
const speaks = choices<Voice>("voice", VOICES, (v) => void chrome.storage.local.set({ voice: v }));
function talk(voice: Voice): void {
  speaks(voice);
  const n = nudgeText({ app: "Instagram", hour: 16, minute: 0, minutesHere: 25, nudgesToday: voice === "blunt" ? 1 : 0, voice, eye: true });
  $("voice-say").lang = voice === "friend" ? "hi-Latn" : "en"; $("voice-say").textContent = `“${plainly(n.title)}. ${plainly(n.text)}”`.replace("?.", "?");
}
choices("dim", [["night", "8 pm to 6 am"], ["always", "Always"], ["never", "Never"]] as const, setDim)(dimNow());
// Chrome reads a bare name from the extension's top folder, where the classic pages are.
const open = (name: string) => void chrome.tabs.create({ url: chrome.runtime.getURL(`new/${name}`) }).catch(() => {});
$("share").onclick = () => open("account.html"); $("posture").onclick = $("sit").onclick = () => open("posture.html");
$("week").onclick = async () => { if (await get("local", "account")) void chrome.tabs.create({ url: REPORT_URL }).catch(() => {}); else open("account.html"); }; $("privacy").onclick = () => open("privacy.html"); $("tour").onclick = () => open("tour.html");
$("classic").onclick = () => void chrome.storage.local.set({ look: "classic" }).then(() => { location.href = "../popup.html"; });
$("demo-stop").onclick = () => void send({ cmd: "demo-off" });
// Reading unknown pages' descriptions needs Chrome's permission for all sites, asked for only when you switch it on.
const ANY_SITE = { origins: ["https://*/*"] }, describe = $<HTMLInputElement>("describe");
void chrome.permissions.contains(ANY_SITE).then((on) => { describe.checked = on; });
describe.onchange = () => void (describe.checked ? chrome.permissions.request(ANY_SITE) : chrome.permissions.remove(ANY_SITE).then(() => false)).then((on) => { describe.checked = on; });

// ---- Your other devices, and what this site is ------------------------------------------------------------------
void chrome.storage.local.get("account").then(({ account }) => { const a = account as { lastSync: number } | undefined; if (a && Date.now() - a.lastSync > 2 * 60000) void send({ cmd: "sync" }); });
void chrome.runtime.sendMessage({ cmd: "live" }).then((r: { lines: string[] | null } | undefined) => { void draw(); if (!r?.lines?.length) return; $("others").textContent = r.lines.map((l) => l.replace(" · ", ": ").replace(" · ", ", ")).join("\n"); $("others-box").hidden = false; });
/** What's in front, and "Mirror got this wrong": your own rule for this site or YouTube channel, kept in this browser only. */
async function look(): Promise<void> {
  const r = (await chrome.runtime.sendMessage({ cmd: "rule-target" })) as { target: typeof target; kind: string | null; front: { kind: string; label: string } } | undefined;
  target = r?.target ?? null; rule = r?.kind ?? null; front = r ? { ...r.front, ...(target?.type === "site" ? { host: target.key } : {}) } : null; looked = true;
  const what = target?.type === "channel" ? "this YouTube channel" : target?.key ?? "", now = rule ?? (front && (front.label || front.kind !== "other") ? (front.kind === "news" ? "other" : front.kind) : "");
  $("teach-note").textContent = rule ? `Your choice for ${what}, in this browser.` : `Counts for ${target?.type === "channel" ? "all of this YouTube channel" : `all of ${what}`} from now on, in this browser.`;
  $("forget").hidden = !rule;
  for (const b of document.querySelectorAll<HTMLButtonElement>("#teach [data-k]")) { b.setAttribute("aria-pressed", String(b.dataset.k === now)); b.onclick = () => void chrome.runtime.sendMessage({ cmd: "rule", kind: b.dataset.k }).then(look); }
  await draw();
}
$("change").onclick = () => { asking = !asking; void draw(); };
$("forget").onclick = () => void chrome.runtime.sendMessage({ cmd: "rule", kind: null }).then(look).then(() => ($("change").hidden ? document.querySelector<HTMLElement>("#teach [data-k]") : $("change"))?.focus());
void look();
// Shown once after this browser was removed from the account on the website.
void chrome.storage.local.get("removedNotice").then(({ removedNotice }) => {
  if (typeof removedNotice !== "string") return;
  const p = el("p", removedNotice); p.className = "told"; p.setAttribute("role", "alert");
  document.querySelector(".front")!.prepend(p);
  void chrome.storage.local.remove("removedNotice");
});
