// Runs before the page is painted, so a reader who chose (or whose system prefers) the light theme
// never sees the dark one flash first. It is a file of its own because the page's
// Content-Security-Policy (vercel.json) allows scripts only from this site. Keep it in step with
// src/theme.ts, which does the same thing for the app.
(function () {
  var choice = 'system';
  try {
    var stored = window.localStorage.getItem('budgetgate.theme');
    if (stored === 'light' || stored === 'dark') choice = stored;
  } catch {
    // Storage can be blocked; follow the system.
  }
  var light = choice === 'light' || (choice === 'system' && window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches);
  document.documentElement.setAttribute('data-theme', light ? 'light' : 'dark');
})();
