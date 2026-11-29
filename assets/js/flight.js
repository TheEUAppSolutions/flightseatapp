/* A shared flight: /flight/?f=BA117&d=2026-11-27&o=LHR. Fills the boarding pass from the flight
   server's GET /v1/share/{number}/{date}, links Open in SeatGuru to seatguru://flight?…, and flies
   the route on the globe with the day and night as they are now. */
(function () {
  var params = new URLSearchParams(location.search);
  var flightCode = (params.get("f") || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  var day = params.get("d") || "";
  var origin = (params.get("o") || "").toUpperCase();
  var number = /^([A-Z0-9]{2})(\d{1,4}[A-Z]?)$/.exec(flightCode);
  var date = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  var originCode = /^[A-Z]{3,4}$/.test(origin) ? origin : "";
  var status = document.getElementById("flight-status");
  var open = document.getElementById("open-app");
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var $ = function (id) { return document.getElementById(id); };

  var globeEl = document.querySelector("[data-flight-globe]");
  var globe = window.SeatGlobe ? SeatGlobe.create(globeEl, { lat: 30, lon: -20, zoom: 0.46, mode: "night", sunAt: new Date() }) : null;
  var wide = window.matchMedia("(min-width: 861px)");
  var view = { lat: 30, lon: -20, zoom: 0.46 }, route = null, progress = null, spin = !reduced;
  function layout() {
    if (!globe) return;
    if (wide.matches) globe.offset(0.24, 0); else globe.offset(0, 0);
  }
  layout();
  if (wide.addEventListener) wide.addEventListener("change", layout);
  function frame(now) {
    if (!globe) return;
    var lon = view.lon + (spin && route === null ? now / 400 : 0) + (route !== null && !reduced ? Math.sin(now / 9000) * 4 : 0);
    globe.view(view.lat, lon, view.zoom * (wide.matches ? 1 : 0.92));
    if (route !== null) {
      var t = progress == null ? (reduced ? 0.5 : (now / 10000) % 1) : progress;
      globe.plane(route, t, { size: 24 });
      if (progress == null && !reduced) globe.routeStyle(route, { comet: t });
    }
    globe.draw();
  }
  if (globe) {
    if (reduced) { frame(0); new ResizeObserver(function () { frame(0); }).observe(globeEl); }
    else window.whileVisible(globeEl, frame);
  }

  if (!number || !date) {
    status.textContent = "This page shows a flight someone shared from SeatGuru. Open a shared link to see it.";
    ["origin-code", "destination-code"].forEach(function (id) { $(id).textContent = "···"; });
    return;
  }
  var label = number[1] + " " + number[2].replace(/^0+(?=\d)/, "");
  $("flight-number").textContent = label;
  $("airline-code").textContent = number[1];
  $("airline-name").textContent = "Shared flight";
  var when = new Date(Date.UTC(+date[1], +date[2] - 1, +date[3], 12));
  $("flight-when").textContent = when.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  if (originCode) $("origin-code").textContent = originCode;
  document.title = label + " · SeatGuru";
  var app = "seatguru://flight?f=" + encodeURIComponent(flightCode) + "&d=" + encodeURIComponent(day) + (originCode ? "&o=" + originCode : "");
  open.setAttribute("href", app);
  ["destination-code", "origin-time", "destination-time", "flight-aircraft"].forEach(function (id) {
    if (id === "destination-code" || !$(id).textContent || $(id).textContent === "—") $(id).classList.add("skeleton");
  });
  if (!originCode) $("origin-code").classList.add("skeleton");

  var airports = fetch("/assets/data/airports.json").then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; });
  var api = (document.querySelector('meta[name="flight-api"]') || {}).content || "";
  if (!api) {
    unskeleton();
    status.textContent = "Open the flight in SeatGuru for the route and the seat map.";
    return;
  }
  var url = api.replace(/\/$/, "") + "/v1/share/" + encodeURIComponent(flightCode) + "/" + encodeURIComponent(day);
  if (originCode) url += "?o=" + encodeURIComponent(originCode);
  fetch(url).then(function (response) {
    if (!response.ok) throw new Error(String(response.status));
    return response.json();
  }).then(show).catch(function () {
    unskeleton();
    status.textContent = "The route isn’t available just now. SeatGuru can still open this flight.";
  });

  function unskeleton() {
    document.querySelectorAll("#pass .skeleton").forEach(function (el) {
      el.classList.remove("skeleton");
      if (/^—*$/.test(el.textContent)) el.textContent = "—";
    });
  }
  function clock(iso, zone) {
    if (!iso) return "—";
    var options = { hour: "numeric", minute: "2-digit", timeZone: zone || "UTC" };
    try { return new Date(iso).toLocaleTimeString(undefined, options); }
    catch (error) { return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", timeZone: "UTC" }); }
  }
  function place(id, airport, time) {
    $(id + "-city").textContent = airport.city || airport.name || "";
    $(id + "-code").textContent = airport.code || "—";
    $(id + "-time").textContent = clock(time, airport.timeZone);
  }
  function show(card) {
    unskeleton();
    status.textContent = "";
    if (card.flight) $("flight-number").textContent = card.flight;
    if (card.airline) $("airline-name").textContent = card.airline;
    var from = card.origin || {}, to = card.destination || {};
    place("origin", from, card.expectedDeparture || card.departure);
    place("destination", to, card.expectedArrival || card.arrival);
    $("flight-aircraft").textContent = card.aircraft || "In the app";
    var suns = { left: "Sun mostly on the left", right: "Sun mostly on the right" };
    if (suns[card.sun]) {
      $("flight-sun").hidden = false;
      $("flight-sun").querySelector("span").textContent = suns[card.sun];
    }
    if (card.legCount > 1) {
      status.textContent = "This flight number has more than one leg that day. The app opens the one in the link.";
    }
    airports.then(function (table) { fly(table[from.code], table[to.code], card); });
  }
  /** The route on the globe, and the plane where it is now: at the gate, on its way, or landed. */
  function fly(a, b, card) {
    if (!globe || !a || !b) return;
    route = globe.route(a, b, { color: "oklch(0.86 0.15 78)", width: 2.6, glow: "oklch(0.82 0.16 72 / 0.5)" });
    globe.dot(a, { size: 4.5, fill: "#fff", glow: "oklch(0.9 0.1 80)", label: card.origin.code });
    globe.dot(b, { size: 4.5, fill: "#fff", glow: "oklch(0.9 0.1 80)", label: card.destination.code, align: "right" });
    var fit = SeatGlobe.frame(a, b, 0.26);
    view = { lat: fit.lat, lon: fit.lon, zoom: Math.min(fit.zoom, 1.6) };
    var leave = Date.parse(card.expectedDeparture || card.departure), land = Date.parse(card.expectedArrival || card.arrival);
    var now = Date.now();
    if (leave && land && land > leave) {
      if (now < leave) progress = 0.1;
      else if (now > land) progress = 0.94;
      else progress = (now - leave) / (land - leave);
    } else progress = null;
    if (progress != null && now >= leave && now <= land) status.textContent = "In the air now.";
    if (reduced) frame(0);
  }
})();
