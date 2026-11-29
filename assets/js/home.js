/* The hero: BA 117 crossing the Atlantic on the night-side globe, as the app's Trips globe draws
   routes — amber, glowing, a white plane on the line. Drag to turn it (with a mouse). */
(function () {
  var el = document.querySelector("[data-hero-globe]");
  if (!el || !window.SeatGlobe) return;
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var LHR = [51.47, -0.45], JFK = [40.64, -73.78];
  var globe = SeatGlobe.create(el, { lat: 38, lon: -30, zoom: 0.5, mode: "night", sun: [-21, -112] });
  var faint = "oklch(0.82 0.15 78 / 0.45)";
  [[25.8, -80.29], [41.98, -87.9], [-23.43, -46.47], [25.25, 55.36], [40.47, -3.56], [33.94, -118.41], [43.68, -79.63]].forEach(function (to) {
    globe.route(LHR, to, { color: faint, width: 1.2 });
  });
  var main = globe.route(LHR, JFK, { color: "oklch(0.86 0.15 78)", width: 2.4, glow: "oklch(0.82 0.16 72 / 0.45)", comet: 0 });
  globe.dot(LHR, { size: 4.5, fill: "#fff", glow: "oklch(0.9 0.1 80)", label: "LHR" });
  globe.dot(JFK, { size: 4.5, fill: "#fff", glow: "oklch(0.9 0.1 80)", label: "JFK", align: "right" });

  var wide = window.matchMedia("(min-width: 861px)");
  var drag = 0, lonDrift = 0;
  function layout() {
    if (wide.matches) { globe.offset(0.22, 0.12); } else { globe.offset(0, -0.02); }
  }
  layout();
  wide.addEventListener ? wide.addEventListener("change", layout) : wide.addListener(layout);

  function zoomFor() { return wide.matches ? 0.56 : 0.44; }
  function pose(now) {
    var t = (now / 9000) % 1;
    var sway = reduced ? 0 : Math.sin(now / 9000) * 7;
    globe.view(40 + (reduced ? 0 : Math.sin(now / 13000) * 3), -32 + sway + drag, zoomFor());
    globe.routeStyle(main, { comet: reduced ? null : t });
    globe.plane(main, reduced ? 0.55 : t, { size: 26 });
    globe.draw();
  }
  if (reduced) { pose(0); new ResizeObserver(function () { pose(0); }).observe(el); }
  else window.whileVisible(el, pose);

  // Mouse drag turns the globe; touch keeps scrolling the page.
  el.classList.add("draggable");
  var startX = null, startDrag = 0;
  el.addEventListener("pointerdown", function (event) {
    if (event.pointerType !== "mouse") return;
    startX = event.clientX; startDrag = drag;
    el.setPointerCapture(event.pointerId);
  });
  el.addEventListener("pointermove", function (event) {
    if (startX === null) return;
    drag = startDrag - (event.clientX - startX) * 0.25;
    if (reduced) pose(0);
  });
  el.addEventListener("pointerup", function () { startX = null; });
})();
