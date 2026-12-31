// A reminder. Chrome's background draws it into a time-wasting page with chrome.scripting: it is copied there on its own, so it
// must not use anything from outside this function, and it reads nothing from the page. Windows draws it in a window of its own.
import type { Skin } from "@mirror/shared";

/** `care`: a reminder about you (posture, eyes, drowsiness), named so "Mute for an hour" mutes that kind. `rest`: the longest break on the wheel. */
export interface Card { title: string; text: string; back: boolean; demo: boolean; care?: string; rest?: number; breakNow?: number; /** The button that ends the visit, and what it does. */ shut?: [string, string]; buttons?: { label: string; action: string; main?: boolean; resume?: boolean }[] }

/** What the background adds: the lids' colours, today as an iris (SVG text), and Mirror's own letters (base64). */
export interface EyeCard extends Card { skin: Skin; iris: string; /** How far the upper lid hangs, for tired eyes: 0 to 1. */ droop: number; head: string; body: string; /** Who is speaking: Mirror, or its camera check. */ tag: string; /** The language of the title and text, when it isn't English. */ lang?: string; /** What happens here if a break runs out, as a sentence. Empty: nothing does. */ closes: string }

/** `tell`: who hears which button was pressed, once the eye has shut. Left out: Chrome's background, at once. */
export function showEye(card: EyeCard, tell?: (action: string) => void): void {
  document.getElementById("mirror-nudge-card")?.remove();
  const host = document.createElement("div");
  host.id = "mirror-nudge-card";
  host.style.cssText = "all:initial;position:fixed;inset:0;z-index:2147483647";
  const root = host.attachShadow({ mode: "closed" }), paused: HTMLMediaElement[] = [], calm = matchMedia("(prefers-reduced-motion: reduce)").matches, was = document.activeElement as HTMLElement | null, born = performance.now();
  for (const m of document.querySelectorAll<HTMLMediaElement>("video,audio")) if (!m.paused) { m.pause(); paused.push(m); }
  // The next reel starts by itself: while the reminder is up, whatever begins to play is paused too, and only that one goes on after it.
  const hush = (e: Event) => { const m = e.target; if (!host.isConnected) document.removeEventListener("play", hush, true); else if (m instanceof HTMLMediaElement) { m.pause(); paused.splice(0, paused.length, m); } };
  document.addEventListener("play", hush, true);
  // Fonts handed over as bytes: nothing is loaded, so the page's own rules can't block them.
  const fonts: FontFace[] = [];
  try { for (const [name, data, weight] of [["Mirror Head", card.head, "900"], ["Mirror Body", card.body, "500 700"]] as const) { const f = new FontFace(name, Uint8Array.from(atob(data), (c) => c.charCodeAt(0)), { weight }); document.fonts.add(f); fonts.push(f); void f.load().then(() => measure()); } } catch { /* the system's letters will do */ }
  const k = card.skin;
  root.innerHTML = `<style>
    :host{all:initial}*{box-sizing:border-box}
    .eye{position:fixed;inset:0;overflow:hidden;font:500 17px/1.42 "Mirror Body",system-ui,sans-serif;color:${k.text};display:grid;grid-template-rows:minmax(0,1fr) minmax(0,auto);outline:none}
    .white{position:absolute;inset:0;background:${k.white}}.pre .white,.pre .ball{visibility:hidden}.hold *{transition:none!important}
    .white svg{display:block}.ball{position:absolute;transition:transform .25s ease-out}.ball svg{display:block;width:100%;height:100%}
    .ball i{position:absolute;border-radius:50%;background:#fff}.ball i:first-of-type{width:9%;height:9%;left:59%;top:31%}.ball i:last-of-type{width:3.6%;height:3.6%;left:55%;top:42%;opacity:.85}
    .spin{animation:spin 5s cubic-bezier(.12,.6,.3,1) both}@keyframes spin{from{transform:rotate(720deg)}}
    .lid{position:absolute;left:0;width:100%;transition:transform .32s cubic-bezier(.5,0,.2,1)}.lid svg{display:block;width:100%;height:100%}
    .upper{top:0}.lower{bottom:0}
    .open .lid,.open .words{transition:transform .62s cubic-bezier(.22,1.2,.36,1),opacity .3s}
    .words{position:relative;grid-row:2;justify-self:center;width:min(860px,100%);max-height:100vh;overflow-y:auto;overscroll-behavior:contain;padding:20px 28px max(34px,5vh);text-align:center;display:grid;gap:14px;justify-items:center;transition:opacity .15s}.words>*{margin:0}
    .tag{font-weight:700;font-size:14px;color:${k.dim}}
    h1{max-width:12.5em;font:900 clamp(38px,6.4vw,76px)/.98 "Mirror Head","Arial Black",system-ui,sans-serif;letter-spacing:-.01em;text-wrap:balance}
    p.text{font-size:clamp(17px,1.5vw,20px);max-width:44ch;text-wrap:pretty}
    .buttons{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;margin-top:8px;width:100%}
    button{all:unset;box-sizing:border-box;cursor:pointer;text-align:center;min-height:56px;padding:14px 26px;border-radius:28px;font:700 17px/1.2 "Mirror Body",system-ui,sans-serif;background:${k.soft};color:${k.text};transition:transform .3s cubic-bezier(.3,1.7,.5,1)}
    button:hover{transform:scale(1.03,.95)}button:active{transform:scale(.97,.9)}button:focus-visible{outline:3px solid ${k.text};outline-offset:4px}button.main{background:${k.text};color:${k.lid}}
    @media(forced-colors:active){button,.wheel{border:2px solid ButtonBorder}button.main{border-color:Highlight}}
    .wheel{height:156px;width:220px;overflow-y:auto;scroll-snap-type:y mandatory;scrollbar-width:none;padding:52px 0;outline:none;border-radius:30px;background:linear-gradient(transparent 52px,${k.soft} 52px,${k.soft} 104px,transparent 104px);-webkit-mask-image:linear-gradient(transparent,#000 30%,#000 70%,transparent);mask-image:linear-gradient(transparent,#000 30%,#000 70%,transparent)}
    .wheel::-webkit-scrollbar{display:none}.wheel div{cursor:pointer;height:52px;scroll-snap-align:center;display:grid;place-items:center;font:900 32px/1 "Mirror Head",system-ui,sans-serif}.wheel:focus-visible{box-shadow:inset 0 0 0 3px ${k.text}}
    @media(max-width:560px){button{flex:1 1 100%}}
    @media(max-height:680px){h1{font-size:clamp(30px,5vw,46px)}.words{gap:9px;padding-bottom:20px}button{min-height:48px;padding:10px 22px}}
    @media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
  </style>
  <div class="eye pre hold" role="alertdialog" aria-modal="true" aria-labelledby="t" aria-describedby="d" tabindex="-1" lang="en" dir="ltr">
    <div class="white" aria-hidden="true"></div><div class="ball" aria-hidden="true"></div><div class="lid upper"></div><div class="lid lower"></div>
    <div class="words"><p class="tag"></p><h1 id="t"></h1><p class="text" id="d"></p><div class="buttons"></div></div>
  </div>`;
  const $ = <T extends HTMLElement>(q: string) => root.querySelector<T>(q)!, eye = $(".eye"), ball = $(".ball"), words = $(".words"), upper = $(".upper"), lower = $(".lower");
  ball.innerHTML = `${card.iris}<i></i><i></i>`;
  $(".tag").textContent = card.demo ? "Mirror (demo)" : card.tag;
  const say = (title: string, text: string, lang = "en") => { $("h1").textContent = title; $(".text").textContent = text; $("h1").lang = $(".text").lang = lang; };
  say(card.title, card.text, card.lang);

  // The lids: their edges travel. `where` 1 is shut, 0 open round the eye, -1 gone from the screen.
  let place = (_where: number) => {}, at = 1;
  const measure = () => {
    const W = innerWidth, H = innerHeight, arch = Math.min(120, W * 0.1), gap = 24;
    // The words sit on the lower lid, so its lowest point is where they start. The eye takes the room that's left.
    // A very small window, or a page zoomed far in, has none: then the words have it all, and scroll if they must.
    const room = H - words.offsetHeight, bare = room < 130, edgeLow = bare ? -arch : room, D = Math.max(60, Math.min(430, W * 0.72, edgeLow - 2 * gap - 30)), edgeUp = Math.max(18, edgeLow - D - 2 * gap), cy = (edgeUp + edgeLow) / 2;
    ball.style.cssText = `width:${D}px;height:${D}px;left:${(W - D) / 2}px;top:${cy - D / 2}px${bare ? ";display:none" : ""}`;
    const tall = H + 2 * arch;
    upper.style.height = lower.style.height = `${tall}px`;
    upper.innerHTML = `<svg viewBox="0 0 ${W} ${tall}" preserveAspectRatio="none" style="overflow:visible"><path d="M-40 0H${W + 40}V${tall + 10}Q${W / 2} ${tall + 10 - 2 * arch} -40 ${tall + 10}Z" fill="${k.shade}" opacity=".5"/><path d="M-40 0H${W + 40}V${tall - 12}Q${W / 2} ${tall - 12 - 2 * arch} -40 ${tall - 12}Z" fill="${k.lid}"/><path d="M-40 ${tall - 12}Q${W / 2} ${tall - 12 - 2 * arch} ${W + 40} ${tall - 12}" fill="none" stroke="${k.crease}" stroke-width="10"/></svg>`;
    lower.innerHTML = `<svg viewBox="0 0 ${W} ${tall}" preserveAspectRatio="none"><path d="M-40 ${tall}H${W + 40}V8Q${W / 2} ${8 + 2 * arch} -40 8Z" fill="${k.lid}"/><path d="M-40 8Q${W / 2} ${8 + 2 * arch} ${W + 40} 8" fill="none" stroke="${k.crease}" stroke-width="7"/></svg>`;
    // The upper lid's lowest visible point is its middle; the lower lid's highest are its corners.
    const openUp = edgeUp + D * card.droop - (tall - 12 - arch), openLow = -(H - (edgeLow - arch)) + tall, shutUp = edgeLow - (tall - 12 - arch) + arch * 0.4;
    place = (w) => { at = w; upper.style.transform = `translateY(${w === 1 ? shutUp : w === 0 ? openUp : -tall - 20}px)`; lower.style.transform = `translateY(${w === -1 ? tall + 20 : openLow}px)`; };
    place(at);
  };
  const done = (action: string, resume: boolean) => {
    // It covered the page while you were typing or clicking there: that press wasn't meant for it.
    if (performance.now() - born < 800) return;
    eye.setAttribute("inert", "");
    // Mirror may have been reloaded or switched off since: the page is still set free.
    if (!tell) try { void chrome.runtime.sendMessage({ cmd: "card", action }).catch(() => {}); } catch { /* nobody to tell */ }
    const end = () => { host.remove(); document.removeEventListener("play", hush, true); was?.focus?.({ preventScroll: true }); removeEventListener("resize", measure); for (const f of fonts) document.fonts.delete(f); if (resume) for (const m of paused) void m.play().catch(() => {}); tell?.(action); };
    // It blinks, and the page is back.
    if (calm) return end();
    words.style.opacity = "0"; eye.classList.remove("open"); place(1);
    setTimeout(() => { eye.classList.add("pre"); place(-1); setTimeout(end, 330); }, 330);
  };
  const add = (label: string, action: string, main = false, resume = false) => {
    const b = document.createElement("button");
    b.textContent = label;
    if (main) b.className = "main";
    b.onclick = () => done(action, resume);
    $(".buttons").append(b);
    return b;
  };
  const show = () => {
    at = calm ? 0 : -1;
    document.documentElement.append(host);
    measure();
    addEventListener("resize", measure);
    if (calm) eye.classList.remove("pre", "hold");
    // The lids come together over the page, and open on an eye that looks at you.
    else { words.style.opacity = "0"; void eye.offsetWidth; eye.classList.remove("hold"); requestAnimationFrame(() => { place(1); setTimeout(() => { eye.classList.remove("pre"); eye.classList.add("open"); words.style.opacity = "1"; place(0); }, 340); }); }
    // The card itself has the keyboard: a screen reader reads it out, and Tab goes to its first button.
    eye.focus({ preventScroll: true });
    eye.addEventListener("pointermove", (e) => { const b = ball.getBoundingClientRect(), dx = e.clientX - (b.left + b.width / 2), dy = e.clientY - (b.top + b.height / 2), far = Math.hypot(dx, dy) || 1, by = Math.min(1, far / 300) * 12; ball.style.transform = `translate(${(dx / far) * by}px,${(dy / far) * by}px)`; });
    // Keys stay in the card: Tab goes round its buttons, and the page underneath hears nothing.
    eye.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key !== "Tab") return; const all = [...root.querySelectorAll<HTMLElement>("button,.wheel")], i = all.indexOf(root.activeElement as HTMLElement); e.preventDefault(); all[i < 0 ? (e.shiftKey ? all.length - 1 : 0) : (i + (e.shiftKey ? -1 : 1) + all.length) % all.length]?.focus(); });
    eye.addEventListener("keyup", (e) => e.stopPropagation());
  };

  // Asking how long you'll play, or saying time's up: the buttons come with the card.
  if (card.buttons) { for (const b of card.buttons) add(b.label, b.action, !!b.main, !!b.resume); return show(); }
  // Posture, eyes and drowsiness are about you, not the page: no "close this tab" or "on a break" for those.
  if (card.care) { add("Done", "done", true, true); add("Mute for an hour", `mute:${card.care}`, false, true); return show(); }
  const list = $(".buttons");
  const choices = () => {
    list.replaceChildren();
    say(card.title, card.text, card.lang);
    const [shut, how] = card.shut ?? ["Close this tab", "close"], first = card.back ? add("Back to studying", "back", true) : add(shut, how, true);
    if (card.back) add(shut, how);
    // A break: how long is picked on a wheel, 1 to 30 minutes (longer ones from the Mirror popup).
    if (card.breakNow) add(`I'm on a break (${card.breakNow} min)`, "").onclick = () => done(`break:${card.breakNow}`, true);
    else if (card.rest) add("I'm on a break", "").onclick = () => wheel(card.rest!);
    // Mirror got it wrong: this counts as study, for this visit.
    add("I'm studying", "study", false, true);
    return first;
  };
  const wheel = (max: number) => {
    list.replaceChildren();
    say("How long a break?", `Stop scrolling for 2 minutes and it ends early.${card.closes && ` ${card.closes}`}`);
    const H = 52, w = document.createElement("div"), box = document.createElement("div");
    box.style.cssText = "width:100%;display:grid;place-items:center";
    w.className = "wheel"; w.tabIndex = 0; w.setAttribute("role", "spinbutton"); w.setAttribute("aria-label", "Break length in minutes"); w.setAttribute("aria-valuemin", "1"); w.setAttribute("aria-valuemax", String(max));
    for (let i = 1; i <= max; i++) { const o = document.createElement("div"); o.textContent = `${i} min`; o.onclick = () => to(i); w.append(o); }
    const now = () => Math.min(max, Math.max(1, Math.round(w.scrollTop / H) + 1)), tell = (n: number) => { w.setAttribute("aria-valuenow", String(n)); w.setAttribute("aria-valuetext", `${n} minute${n === 1 ? "" : "s"}`); };
    // `aim`: where the wheel is going, so quick presses add up while it's still turning. `led`: a key or a press is taking it
    // there, so the numbers it passes don't count; your own hand on the wheel ends that.
    let aim = Math.min(15, max), led = false;
    w.addEventListener("wheel", () => { led = false; }, { passive: true }); w.addEventListener("pointerdown", () => { led = false; });
    const picked = () => (led ? aim : now()), to = (n: number) => { aim = Math.min(max, Math.max(1, n)); led = true; w.scrollTo({ top: (aim - 1) * H, behavior: calm ? "auto" : "smooth" }); tell(aim); };
    w.onscrollend = () => { if (!led) { aim = now(); tell(aim); } else if (now() !== aim) w.scrollTo({ top: (aim - 1) * H }); };
    w.onkeydown = (e) => { const go = ({ ArrowUp: aim + 1, ArrowRight: aim + 1, ArrowDown: aim - 1, ArrowLeft: aim - 1, PageUp: aim + 5, PageDown: aim - 5, Home: 1, End: max } as Record<string, number>)[e.key]; if (go !== undefined) { e.preventDefault(); to(go); } if (e.key === "Enter") done(`break:${picked()}`, true); };
    box.append(w); list.append(box);
    w.scrollTop = (aim - 1) * H; tell(aim);
    add("Start the break", "", true).onclick = () => done(`break:${picked()}`, true);
    add("Back", "").onclick = () => { choices().focus(); measure(); };
    measure();
    w.focus();
  };
  choices();
  show();
}
