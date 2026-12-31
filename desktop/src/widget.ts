// The small corner window: today at a glance while the main window is closed. Everything else is in the main window.
import { bigEye } from "../../ui/iris.ts";
import { hm } from "../../ui/parts.ts";
import { $, mirror } from "./bridge.ts";
import { dayOf, wearNight } from "./day.ts";
import type { State } from "./state.ts";

const face = bigEye($("eye"), { words: false });
mirror.on("state", (s: State) => {
  const d = dayOf(s);
  wearNight(s);
  document.body.dataset.mood = d.mood;
  $("word").textContent = d.word; $("doing").textContent = $("doing").title = d.doing;
  $("wasted").textContent = hm(s.today.waste); $("studied").textContent = hm(s.today.studyAll);
  face.show(d.eye); $("eye").setAttribute("aria-label", d.aria);
});
$("gear").onclick = () => void mirror.send({ cmd: "open" });
$("hide").onclick = () => void mirror.send({ cmd: "hide" });
document.addEventListener("dblclick", () => void mirror.send({ cmd: "open" }));
