/* The ground colour of the last time, before the page itself is there. A file of its own: the page may not carry scripts. */
try {
  document.documentElement.style.background = JSON.parse(localStorage.getItem("racecraft:v2")).ground;
} catch {
  // the first time
}
