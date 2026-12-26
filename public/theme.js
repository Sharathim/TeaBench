// Runs before the page is drawn, so a dark-theme user never sees a white flash.
try {
  if (localStorage.getItem('tb.theme') === 'dark') {
    document.documentElement.dataset.theme = 'dark';
    document.querySelector('meta[name="theme-color"]').content = '#0b1618';
  }
} catch {
  // Storage is blocked: stay with the light theme.
}
