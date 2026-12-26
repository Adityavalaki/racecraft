/* Dark, if it was dark the last time, before the page itself is there. A file of its own: the page may not carry scripts. */
try {
  if (JSON.parse(localStorage.getItem("racecraft:v2")).dark) document.documentElement.dataset.look = "dark";
} catch {
  // the first time
}
