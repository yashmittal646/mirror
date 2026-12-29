import type { ComponentType } from "react";
import { useLook } from "./src/look";

/** Two complete looks on the same data and settings. Only the one in use is loaded. Switch in You > Look (new) or Settings > Look (classic). */
export default function App() {
  const look = useLook(), Look: ComponentType = look === "classic" ? (require("./src/Main") as typeof import("./src/Main")).default : (require("./src/iris/App") as typeof import("./src/iris/App")).default;
  return <Look />;
}
