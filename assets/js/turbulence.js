/* The Turbulence card, as TurbulenceForecastView draws it: the timeline of bars (as tall and as warm
   as the stretch is bumpy), the route over satellite imagery in the levels' colours with a dark edge
   under it, and the white plane flying it, shaking through the bumps (TurbulenceRouteMap.shake).
   An example forecast for LHR → JFK; Feel the flight slows through the bumps like the app. */
(function () {
  var root = document.querySelector("[data-turbulence]");
  if (!root || !window.SeatGlobe) return;
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var LHR = [51.47, -0.45], JFK = [40.64, -73.78];
  var MINUTES = 465;
  var stretches = [
    { to: 12, level: "light", text: "Light bumps on the way up." },
    { to: 185, level: "smooth", text: "Smooth." },
    { to: 225, level: "moderate", text: "The bumpiest part: moderate, for about 40 minutes." },
    { to: 240, level: "light", text: "Light bumps as it eases." },
    { to: 452, level: "smooth", text: "Smooth again." },
    { to: 465, level: "light", text: "Light bumps on the way down." }
  ];
  var css = getComputedStyle(document.documentElement);
  function color(level) { return css.getPropertyValue("--t-" + level).trim() || "#5cc"; }
  var share = { smooth: 0.22, light: 0.5, moderate: 0.75, severe: 1 };
  var size = { smooth: 0, light: 1, moderate: 2.2, severe: 3.6 };
  // Seconds of playback per minute of flight: quick through the calm, slow through the bumps.
  var pace = { smooth: 0.012, light: 0.04, moderate: 0.06, severe: 0.08 };
  var from = 0;
  stretches.forEach(function (s) { s.from = from; from = s.to; });

  var timeline = root.querySelector("[data-timeline]");
  stretches.forEach(function (s) {
    var bar = document.createElement("span");
    bar.className = "bar";
    bar.style.left = (s.from / MINUTES * 100) + "%";
    bar.style.width = "calc(" + ((s.to - s.from) / MINUTES * 100) + "% - 1px)";
    bar.style.height = (share[s.level] * 100) + "%";
    bar.style.background = "var(--t-" + s.level + ")";
    timeline.appendChild(bar);
  });
  var head = document.createElement("span");
  head.className = "head";
  timeline.appendChild(head);

  var mapEl = root.querySelector("[data-turb-map]");
  var globe = SeatGlobe.create(mapEl, { mode: "day" });
  var route = globe.route(LHR, JFK, {
    edge: "rgba(0,0,0,.45)", width: 4,
    runs: stretches.map(function (s) {
      return { from: s.from / MINUTES, to: s.to / MINUTES, color: color(s.level), width: s.level === "smooth" ? 3.5 : 5 };
    })
  });
  globe.dot(LHR, { size: 5, fill: "#fff", ring: "#000", ringWidth: 2 });
  globe.dot(JFK, { size: 5, fill: "#fff", ring: "#000", ringWidth: 2 });
  var mid = SeatGlobe.frame(LHR, JFK);
  function fit() {
    var box = mapEl.getBoundingClientRect();
    var a = SeatGlobe.unit(LHR[0], LHR[1]), b = SeatGlobe.unit(JFK[0], JFK[1]);
    var half = Math.sin(Math.acos(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / 2);
    var radius = box.width * 0.4 / half;
    globe.view(mid.lat - 3, mid.lon, radius / Math.max(1, Math.min(box.width, box.height)));
  }

  var progress = 0, playing = false, last = 0, buzz = 0, touched = false;
  var play = root.querySelector("[data-turb-play]");
  var caption = root.querySelector("[data-turb-caption]");
  var caution = caption.textContent;

  function at(t) {
    var minute = t * MINUTES;
    for (var i = 0; i < stretches.length; i++) if (minute <= stretches[i].to) return stretches[i];
    return stretches[stretches.length - 1];
  }
  function render(now) {
    var here = at(progress);
    var time = now / 1000;
    var k = reduced ? 0 : size[here.level];
    var angle = Math.sin(time * 23) * k * 1.6 + Math.sin(time * 37) * k * 0.8;
    var lift = Math.sin(time * 29) * k * 0.9;
    globe.plane(route, progress, { size: 24, angle: angle, lift: lift });
    globe.draw();
    head.style.left = (progress * 100) + "%";
    timeline.setAttribute("aria-valuenow", String(Math.round(progress * 100)));
    timeline.setAttribute("aria-valuetext", here.text);
  }
  function label(running) {
    play.querySelector("span").textContent = running ? "Pause" : "Feel the flight";
    play.querySelector("use").setAttribute("href", running ? "#i-pause" : "#i-play");
    play.setAttribute("aria-pressed", running ? "true" : "false");
  }
  function feel(now) {
    var level = at(progress).level;
    if (!navigator.vibrate || level === "smooth") return;
    var gap = level === "light" ? 180 : 110;
    if (now - buzz < gap * (0.75 + Math.random() * 0.5)) return;
    buzz = now;
    navigator.vibrate(level === "light" ? 12 : 28);
  }
  function tick(now) {
    if (playing) {
      var dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      var level = at(progress).level;
      progress = Math.min(1, progress + dt / pace[level] / MINUTES);
      caption.textContent = at(progress).text;
      feel(now);
      if (progress >= 1) { playing = false; label(false); caption.textContent = caution; }
    }
    render(now);
  }
  play.addEventListener("click", function () {
    playing = !playing;
    // The resting picture shows the bumpiest stretch; a first Feel the flight starts at take-off.
    if (playing && (!touched || progress >= 1)) progress = 0;
    touched = true;
    last = performance.now();
    label(playing);
    if (!playing) caption.textContent = caution;
    // With Reduce Motion the plane doesn't shake, but the flight still plays (as in the app).
    if (reduced && playing) requestAnimationFrame(function loop(now) { tick(now); if (playing) requestAnimationFrame(loop); });
  });

  function scrubTo(clientX) {
    var box = timeline.getBoundingClientRect();
    progress = Math.min(1, Math.max(0, (clientX - box.left) / Math.max(1, box.width)));
    playing = false;
    touched = true;
    label(false);
    caption.textContent = at(progress).text;
    render(performance.now());
  }
  timeline.addEventListener("pointerdown", function (event) {
    scrubTo(event.clientX);
    timeline.setPointerCapture(event.pointerId);
  });
  timeline.addEventListener("pointermove", function (event) {
    if (timeline.hasPointerCapture(event.pointerId)) scrubTo(event.clientX);
  });
  timeline.addEventListener("keydown", function (event) {
    var step = event.shiftKey ? 0.1 : 0.02;
    if (event.key === "ArrowRight" || event.key === "ArrowUp") progress = Math.min(1, progress + step);
    else if (event.key === "ArrowLeft" || event.key === "ArrowDown") progress = Math.max(0, progress - step);
    else if (event.key === "Home") progress = 0;
    else if (event.key === "End") progress = 1;
    else return;
    event.preventDefault();
    touched = true;
    caption.textContent = at(progress).text;
    render(performance.now());
  });

  new ResizeObserver(function () { fit(); render(performance.now()); }).observe(mapEl);
  fit();
  progress = 0.43;
  if (reduced) render(0); else window.whileVisible(mapEl, tick);
})();
