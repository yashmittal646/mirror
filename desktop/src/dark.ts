// Runs before the page is painted, so nothing flashes white at a tired face. The setting itself is in the main process (day.ts copies it here).
import { dimNow, wearDim } from "../../ui/parts.ts";
wearDim(dimNow());
