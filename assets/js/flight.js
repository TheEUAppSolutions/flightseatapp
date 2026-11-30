/* A shared flight: /flight/?f=BA117&d=2026-11-27&o=LHR (a link from SeatGuru goes through
   share.flightseatapp.com, whose tags give it a preview, and lands here). Fills the boarding pass
   from the flight server's GET /v1/share/{number}/{date}, links Open in SeatGuru to the
   share host's universal link (the App Store without the app), flies the route on the globe with the day and night as they are now (the
   flight's short film: the plane takes off, crosses, and settles where it is), and draws the
   cabin the app expects, its seats in the app's colours. "Watch the film" opens the server's MP4
   of the same flight (its og:video). */
(function () {
  var params = new URLSearchParams(location.search);
  var flightCode = (params.get("f") || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  var day = params.get("d") || "";
  var origin = (params.get("o") || "").toUpperCase();
  var number = /^([A-Z0-9]{2})(\d{1,4}[A-Z]?)$/.exec(flightCode);
  var date = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  var originCode = /^[A-Z]{3,4}$/.test(origin) ? origin : "";
  var status = document.getElementById("flight-status");
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var $ = function (id) { return document.getElementById(id); };
  var FILM = 6500;  // ms the plane takes to cross in the film

  var globeEl = document.querySelector("[data-flight-globe]");
  var globe = window.SeatGlobe ? SeatGlobe.create(globeEl, { lat: 30, lon: -20, zoom: 0.46, mode: "night", sunAt: new Date() }) : null;
  var wide = window.matchMedia("(min-width: 861px)");
  var view = { lat: 30, lon: -20, zoom: 0.46 }, route = null, progress = null, spin = !reduced;
  var film = null;  // { from: view, started: ms } while the film runs
  function layout() {
    if (!globe) return;
    if (wide.matches) globe.offset(0.24, 0); else globe.offset(0, 0);
  }
  layout();
  if (wide.addEventListener) wide.addEventListener("change", layout);
  function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function frame(now) {
    if (!globe) return;
    var lat = view.lat, lon = view.lon, zoom = view.zoom;
    if (film && film.started == null) film.started = now;
    if (film) {
      var k = ease(Math.min(1, (now - film.started) / 1600));  // the camera arrives first
      lat = film.from.lat + (view.lat - film.from.lat) * k;
      lon = film.from.lon + (view.lon - film.from.lon) * k;
      zoom = film.from.zoom + (view.zoom - film.from.zoom) * k;
    }
    lon += (spin && route === null ? now / 400 : 0) + (route !== null && !reduced && !film ? Math.sin(now / 9000) * 4 : 0);
    globe.view(lat, lon, zoom * (wide.matches ? 1 : 0.92));
    if (route !== null) {
      var t;
      if (film) {
        var f = Math.max(0, Math.min(1, (now - film.started - 900) / FILM));
        var target = film.to;
        t = ease(f) * target;
        globe.routeStyle(route, { comet: t > 0 && t < target ? t : null });
        if (f >= 1) film = null;
      } else {
        t = progress == null ? (reduced ? 0.5 : (now / 10000) % 1) : progress;
        globe.routeStyle(route, { comet: progress == null && !reduced ? t : null });
      }
      globe.plane(route, t, { size: 24 });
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
  // A universal link on the share host, not seatguru://: tapped from this domain it opens SeatGuru
  // where it's installed, and where it isn't the share host sends the person to the App Store
  // (open=app). A seatguru:// link without the app only gets Safari's "address is invalid".
  var app = "https://share.flightseatapp.com/flight/?f=" + encodeURIComponent(flightCode) + "&d=" + encodeURIComponent(day) +
    (originCode ? "&o=" + encodeURIComponent(originCode) : "") + "&open=app";
  // The bar's Get the app takes the same way, so the flight comes through the install (Evandro,
  // 30 Nov 2026: Safari's banner and the bar already offer the app; the hero's two buttons went).
  ["open-app-nav", "open-app-cabin"].forEach(function (id) { if ($(id)) $(id).setAttribute("href", app); });
  ["destination-code", "origin-time", "destination-time", "flight-aircraft", "flight-tail"].forEach(function (id) {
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
    if (card.flight) { $("flight-number").textContent = card.flight; document.title = card.flight + " · SeatGuru"; }
    if (card.airline) $("airline-name").textContent = card.airline;
    var from = card.origin || {}, to = card.destination || {};
    place("origin", from, card.expectedDeparture || card.departure);
    place("destination", to, card.expectedArrival || card.arrival);
    $("flight-aircraft").textContent = card.aircraft || (card.cabin && card.cabin.aircraft) || "In the app";
    $("flight-tail").textContent = card.registration || "Not yet";
    var suns = { left: "Sun mostly on the left", right: "Sun mostly on the right" };
    if (suns[card.sun]) {
      $("flight-sun").hidden = false;
      $("flight-sun").querySelector("span").textContent = suns[card.sun];
    }
    if (card.legCount > 1) {
      status.textContent = "This flight number has more than one leg that day. The app opens the one in the link.";
    }
    if (card.cabin) cabin(card.cabin);
    // The flight's film (the link preview's og:video), made and kept by the flight server.
    $("film").href = url.replace(/(\?|$)/, "/film.mp4$1");
    $("film").hidden = false;
    airports.then(function (table) {
      var a = from.latitude != null ? [from.latitude, from.longitude] : table[from.code];
      var b = to.latitude != null ? [to.latitude, to.longitude] : table[to.code];
      fly(a, b, card);
    });
  }

  /** The route on the globe, flown once (the film), and the plane left where it is now: at the
      gate, on its way, or landed. "Fly it again" plays the film again. */
  function fly(a, b, card) {
    if (!globe || !a || !b) return;
    route = globe.route(a, b, { color: "oklch(0.86 0.15 78)", width: 2.6, glow: "oklch(0.82 0.16 72 / 0.5)" });
    globe.dot(a, { size: 4.5, fill: "#fff", glow: "oklch(0.9 0.1 80)", label: card.origin.code });
    globe.dot(b, { size: 4.5, fill: "#fff", glow: "oklch(0.9 0.1 80)", label: card.destination.code, align: "right" });
    var fit = SeatGlobe.frame(a, b, 0.26);
    var from = globe.get();
    view = { lat: fit.lat, lon: fit.lon, zoom: Math.min(fit.zoom, 1.6) };
    var leave = Date.parse(card.expectedDeparture || card.departure), land = Date.parse(card.expectedArrival || card.arrival);
    var now = Date.now();
    if (leave && land && land > leave) {
      if (now < leave) progress = 0.02;
      else if (now > land) progress = 1;
      else progress = (now - leave) / (land - leave);
    } else progress = null;
    if (progress != null && now >= leave && now <= land) status.textContent = "In the air now.";
    if (reduced) { frame(0); return; }
    play(from);
    var again = $("replay");
    again.hidden = false;
    again.onclick = function () { play(globe.get()); };
  }
  /** The film: the camera comes round to the route, the plane crosses it, then it sits where the
      flight is (before departure it crosses all the same, then goes back to the gate). */
  function play(from) {
    var lon = ((from.lon % 360) + 540) % 360 - 180;
    // The camera turns the short way round.
    while (lon - view.lon > 180) lon -= 360;
    while (lon - view.lon < -180) lon += 360;
    film = { from: { lat: from.lat, lon: lon, zoom: from.zoom }, to: progress == null || progress < 0.05 ? 1 : progress, started: null };
  }

  /** The cabin the app expects, front to back, its seats coloured as the app scores them. */
  var cabinReady = false, cabinShown = false;
  function cabin(info) {
    var map = info.seatMap && (info.seatMap.decks.filter(function (d) { return d.deck === "main"; })[0] || info.seatMap.decks[0]);
    $("cabin").hidden = false;
    // A non-breaking hyphen: "Boeing 787-9" never wraps after its dash.
    $("cabin-title").textContent = info.aircraft.replace(/-/g, "\u2011") + ", " + info.seats + " seats";
    $("cabin-eyebrow").textContent = info.confirmed ? "The cabin on this flight" : "The cabin this flight most likely has";
    $("cabin-line").textContent = info.confirmed
      ? "The version this plane flies. Green seats are the good ones, red the ones to avoid."
      : "The airline flies " + (info.versions > 1 ? info.versions + " versions of this aircraft" : "this aircraft") +
        ". This is the likeliest until the plane is assigned, and SeatGuru follows it to the day.";
    $("cabin-classes").innerHTML = "";
    info.classes.forEach(function (c) {
      var chip = document.createElement("span");
      var count = document.createElement("b");
      count.textContent = c.seats;
      chip.appendChild(count);
      chip.appendChild(document.createTextNode(c.name));
      $("cabin-classes").appendChild(chip);
    });
    $("cabin-note").textContent = info.approximate
      ? "Drawn from the airline’s published rows rather than its own seat map: the row positions are approximate."
      : "";
    if (!map) { document.querySelector(".cabin-strip").hidden = true; return; }
    draw(map);
    cabinReady = true;
    revealCabin();
  }
  function draw(deck) {
    var NS = "http://www.w3.org/2000/svg", svg = $("cabin-map");
    var tiers = ["good", "standard", "caution", "avoid"];
    var widest = Math.max.apply(null, deck.outline.map(function (p) { return p[1]; }));
    var pad = 12, h = widest + pad * 2, w = deck.length + pad * 2, mid = h / 2;
    svg.setAttribute("viewBox", "0 0 " + w.toFixed(0) + " " + h.toFixed(0));
    svg.style.minWidth = Math.round(deck.length * 0.42) + "px";
    svg.innerHTML = "";
    function el(name, attrs) {
      var node = document.createElementNS(NS, name);
      for (var key in attrs) node.setAttribute(key, attrs[key]);
      svg.appendChild(node);
      return node;
    }
    var top = deck.outline.map(function (p) { return (pad + p[0]).toFixed(1) + " " + (mid - p[1] / 2).toFixed(1); });
    var bottom = deck.outline.slice().reverse().map(function (p) { return (pad + p[0]).toFixed(1) + " " + (mid + p[1] / 2).toFixed(1); });
    el("path", { d: "M" + top.concat(bottom).join(" L") + " Z", "class": "hull" });
    deck.facilities.forEach(function (f) {
      el("rect", { x: pad + f[0], y: mid + f[1], width: f[2], height: f[3], rx: 4, "class": "room" });
    });
    var counts = { good: 0, caution: 0, avoid: 0 };
    var first = Infinity, last = 0;
    deck.seats.forEach(function (s) { first = Math.min(first, s[0]); last = Math.max(last, s[0]); });
    deck.seats.forEach(function (s) {
      var tier = tiers[s[4]] || "standard";
      if (counts[tier] != null) counts[tier]++;
      var inset = Math.min(s[2], s[3]) * 0.1;
      var seat = el("rect", {
        x: (pad + s[0] + inset).toFixed(1), y: (mid + s[1] + inset).toFixed(1),
        width: (s[2] - 2 * inset).toFixed(1), height: (s[3] - 2 * inset).toFixed(1),
        rx: (Math.min(s[2], s[3]) * 0.22).toFixed(1), "class": "seat " + tier
      });
      seat.style.transitionDelay = (((s[0] - first) / Math.max(1, last - first)) * 1.2).toFixed(2) + "s";
    });
    svg.classList.add("is-waiting");
    $("cabin-legend").innerHTML =
      '<span style="--c:var(--good)">Good seat ' + counts.good + '</span>' +
      '<span style="--c:var(--caution)">Be aware ' + counts.caution + '</span>' +
      '<span style="--c:var(--avoid)">Avoid ' + counts.avoid + '</span>';
  }
  /** The seats come in front to back as the cabin comes on screen. */
  function revealCabin() {
    if (!cabinReady || cabinShown) return;
    cabinShown = true;
    var svg = $("cabin-map"), strip = document.querySelector(".cabin-strip");
    var go = function () { svg.classList.remove("is-waiting"); };
    if (reduced || !window.IntersectionObserver) { go(); return; }
    var seen = new IntersectionObserver(function (entries) {
      if (entries.some(function (e) { return e.isIntersecting; })) { seen.disconnect(); go(); }
    }, { threshold: 0.5 });
    seen.observe(strip);
  }
})();
