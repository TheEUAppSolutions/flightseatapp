/* The seat-map demo: a cabin drawn by the app's own painters (SeatMapsKit's CabinExport tool,
   light and dark), with every seat a button over its place in the drawing and the app's verdict
   for it in the card beside. */
(function () {
  var root = document.querySelector("[data-cabin-demo]");
  if (!root) return;
  var scroll = root.querySelector("[data-map-scroll]");
  var canvas = root.querySelector("[data-map-canvas]");
  var panel = root.parentNode;
  var card = {
    name: panel.querySelector("[data-seat-name]"),
    tier: panel.querySelector("[data-seat-tier]"),
    section: panel.querySelector("[data-seat-section]"),
    summary: panel.querySelector("[data-seat-summary]"),
    reasons: panel.querySelector("[data-seat-reasons]"),
    score: panel.querySelector("[data-seat-score]")
  };
  var tryBox = panel.querySelector("[data-try]");
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var TIERS = { good: "Good seat", standard: "Standard seat", caution: "Be aware", avoid: "Avoid" };
  var FIRST = { "ba-35k": "1K", "ba-32n": "12A" };
  var cache = {};
  var current = null, pick = null, buttons = {};

  function load(id) {
    if (!cache[id]) {
      cache[id] = fetch("/assets/cabins/" + id + ".json").then(function (r) {
        if (!r.ok) throw new Error(r.status);
        return r.json();
      });
    }
    return cache[id];
  }

  function percent(value, of) { return (value / of * 100).toFixed(3) + "%"; }

  function show(id) {
    panel.querySelectorAll("[data-cabin]").forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-cabin") === id ? "true" : "false");
    });
    load(id).then(function (cabin) { draw(cabin); }).catch(function () {
      canvas.innerHTML = '<p class="map-loading">The cabin didn’t load. Try again in a moment.</p>';
    });
  }

  function draw(cabin) {
    current = cabin;
    var deck = cabin.decks[0];
    root.querySelector("[data-cabin-name]").textContent = cabin.aircraft;
    root.querySelector("[data-cabin-line]").textContent = cabin.airline + " · " + cabin.seats + " seats · " + cabin.classes.join(" · ");
    var counts = { good: 0, caution: 0, avoid: 0 };
    deck.seats.forEach(function (s) { if (counts[s.tier] != null) counts[s.tier]++; });
    root.querySelector("[data-cabin-legend]").innerHTML =
      '<span style="--c:var(--good)">Good seat ' + counts.good + '</span>' +
      '<span style="--c:var(--caution)">Be aware ' + counts.caution + '</span>' +
      '<span style="--c:var(--avoid)">Avoid ' + counts.avoid + '</span>';

    canvas.innerHTML = "";
    var picture = document.createElement("picture");
    var dark = document.createElement("source");
    dark.media = "(prefers-color-scheme: dark)";
    dark.srcset = "/assets/cabins/" + deck.image + "-dark.webp";
    var img = document.createElement("img");
    img.src = "/assets/cabins/" + deck.image + "-light.webp";
    img.width = Math.round(deck.width * 2);
    img.height = Math.round(deck.height * 2);
    img.alt = "";
    img.decoding = "async";
    picture.appendChild(dark);
    picture.appendChild(img);
    canvas.appendChild(picture);
    canvas.style.aspectRatio = deck.width + " / " + deck.height;

    buttons = {};
    var frag = document.createDocumentFragment();
    deck.seats.forEach(function (seat) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "hit";
      place(b, seat, deck, 0);
      b.setAttribute("aria-label", seat.id + ", " + seat.section + ", " + TIERS[seat.tier]);
      b.setAttribute("aria-pressed", "false");
      b.addEventListener("click", function () { select(seat, false); });
      buttons[seat.id] = b;
      frag.appendChild(b);
    });
    canvas.appendChild(frag);
    pick = document.createElement("span");
    pick.className = "pick";
    canvas.appendChild(pick);

    var first = deck.seats.filter(function (s) { return s.id === FIRST[cabin.id]; })[0] || deck.seats[0];
    select(first, false, true);
    scroll.scrollTop = 0;
    suggestions(deck);
  }

  function place(el, seat, deck, pad) {
    var r = seat.rect;
    el.style.left = percent(r[0] - pad, deck.width);
    el.style.top = percent(r[1] - pad, deck.height);
    el.style.width = percent(r[2] + pad * 2, deck.width);
    el.style.height = percent(r[3] + pad * 2, deck.height);
    el.style.transform = seat.angle ? "rotate(" + seat.angle + "deg)" : "";
  }

  function select(seat, scrollTo, quiet) {
    var deck = current.decks[0];
    Object.keys(buttons).forEach(function (id) { buttons[id].setAttribute("aria-pressed", id === seat.id ? "true" : "false"); });
    place(pick, seat, deck, 2);
    card.name.textContent = "Seat " + seat.id;
    card.tier.className = "chip " + seat.tier;
    card.tier.textContent = TIERS[seat.tier];
    card.section.textContent = seat.section + " · " + seat.kind;
    card.summary.textContent = seat.summary;
    card.reasons.innerHTML = "";
    seat.reasons.forEach(function (reason) {
      var li = document.createElement("li");
      var minus = reason.delta && reason.delta.charAt(0) !== "+";
      li.className = reason.delta ? (minus ? "minus" : "plus") : "";
      var text = document.createElement("span");
      text.textContent = reason.text;
      li.appendChild(text);
      if (reason.delta) {
        var b = document.createElement("b");
        b.textContent = reason.delta;
        li.appendChild(b);
      }
      card.reasons.appendChild(li);
    });
    card.score.textContent = (seat.score > 0 ? "+" : seat.score < 0 ? "−" : "") + Math.abs(seat.score).toFixed(1);
    if (scrollTo) {
      var y = seat.rect[1] / deck.height * canvas.offsetHeight;
      scroll.scrollTo({ top: Math.max(0, y - scroll.clientHeight / 2), behavior: reduced ? "auto" : "smooth" });
    }
    if (!quiet && window.matchMedia("(max-width: 860px)").matches) {
      var box = card.name.closest(".card").getBoundingClientRect();
      if (box.top > window.innerHeight) card.name.closest(".card").scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "nearest" });
    }
  }

  /** A few seats worth a look: the best, the worst, an exit row, a middle. */
  function suggestions(deck) {
    tryBox.innerHTML = "";
    var seats = deck.seats.slice();
    var best = seats.slice().sort(function (a, b) { return b.score - a.score; })[0];
    var worst = seats.slice().sort(function (a, b) { return a.score - b.score; })[0];
    var exit = seats.filter(function (s) { return s.reasons.some(function (r) { return /exit row/i.test(r.text) && r.text.indexOf("behind") < 0; }); })[0];
    var bassinet = seats.filter(function (s) { return s.reasons.some(function (r) { return /bassinet spot:/i.test(r.text); }); })[0];
    [["Best seat", best], ["Worst seat", worst], ["Exit row", exit], ["Bassinet", bassinet]].forEach(function (pair) {
      if (!pair[1]) return;
      var b = document.createElement("button");
      b.type = "button";
      b.textContent = pair[0] + " · " + pair[1].id;
      b.addEventListener("click", function () { select(pair[1], true); buttons[pair[1].id].focus({ preventScroll: true }); });
      tryBox.appendChild(b);
    });
  }

  panel.querySelectorAll("[data-cabin]").forEach(function (b) {
    b.addEventListener("click", function () { show(b.getAttribute("data-cabin")); });
  });

  // Load when the section comes near, not with the page.
  if ("IntersectionObserver" in window) {
    var once = new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting) return;
      once.disconnect();
      show("ba-35k");
    }, { rootMargin: "600px 0px" });
    once.observe(root);
  } else show("ba-35k");
})();
