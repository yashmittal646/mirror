// Runs before the page is painted, so nothing flashes white at a tired face. The choice is mirrored here from chrome.storage.
import { isDark } from "../../../ui/parts.ts";
document.documentElement.toggleAttribute("data-dark", isDark(localStorage.getItem("dim"), new Date().getHours()));
