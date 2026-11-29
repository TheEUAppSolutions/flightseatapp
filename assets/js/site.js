(function () {
  document.documentElement.classList.add("js");
  var items = document.querySelectorAll(".reveal");
  if (!("IntersectionObserver" in window)) {
    items.forEach(function (el) { el.classList.add("is-in"); });
    return;
  }
  var seen = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-in");
      seen.unobserve(entry.target);
    });
  }, { rootMargin: "0px 0px -8% 0px" });
  items.forEach(function (el) { seen.observe(el); });
})();

/** Runs `tick(now)` every frame while `el` is on screen and the tab is visible. */
window.whileVisible = function (el, tick) {
  var on = false, frame = 0;
  function loop(now) { if (!on) return; tick(now); frame = requestAnimationFrame(loop); }
  function set(value) {
    if (value === on) return;
    on = value;
    if (on) frame = requestAnimationFrame(loop); else cancelAnimationFrame(frame);
  }
  var visible = false;
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      set(visible && !document.hidden);
    }).observe(el);
  } else { visible = true; set(true); }
  document.addEventListener("visibilitychange", function () { set(visible && !document.hidden); });
};
