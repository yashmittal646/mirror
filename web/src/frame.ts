// GitHub Pages can't send frame-ancestors, so refuse to run inside another site's frame (people type recovery words here).
if (window.top !== window.self) {
  document.documentElement.hidden = true;
  throw new Error("Mirror can't be shown inside another site.");
}
