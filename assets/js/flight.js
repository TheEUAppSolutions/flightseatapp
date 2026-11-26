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
  if (!number || !date) {
    status.textContent = "This page shows a flight someone shared from SeatGuru. Open a shared link to see it.";
    return;
  }
  var label = number[1] + " " + number[2].replace(/^0+(?=\d)/, "");
  document.getElementById("flight-number").textContent = label;
  var when = new Date(Date.UTC(+date[1], +date[2] - 1, +date[3], 12));
  var whenText = when.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  document.getElementById("flight-when").textContent = originCode ? whenText + " · from " + originCode : whenText;
  document.title = label + " · SeatGuru";
  var app = "seatguru://flight?f=" + encodeURIComponent(flightCode) + "&d=" + encodeURIComponent(day) + (originCode ? "&o=" + originCode : "");
  open.setAttribute("href", app);

  var api = (document.querySelector('meta[name="flight-api"]') || {}).content || "";
  if (!api) {
    status.textContent = "Open the flight in SeatGuru for the route and the seat map.";
    return;
  }
  var url = api.replace(/\/$/, "") + "/v1/share/" + encodeURIComponent(flightCode) + "/" + encodeURIComponent(day);
  if (originCode) url += "?o=" + encodeURIComponent(originCode);
  fetch(url).then(function (response) {
    if (!response.ok) throw new Error(String(response.status));
    return response.json();
  }).then(show).catch(function () {
    status.textContent = "The route isn’t available just now. SeatGuru can still open this flight.";
  });

  function clock(iso, zone) {
    if (!iso) return "";
    var options = { hour: "numeric", minute: "2-digit", timeZone: zone || "UTC" };
    try { return new Date(iso).toLocaleTimeString(undefined, options); }
    catch (error) { return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", timeZone: "UTC" }); }
  }
  function place(id, airport, time) {
    document.getElementById(id + "-city").textContent = airport.city || airport.name || "";
    document.getElementById(id + "-code").textContent = airport.code || "";
    document.getElementById(id + "-time").textContent = clock(time, airport.timeZone);
  }
  function show(card) {
    status.textContent = "";
    document.getElementById("flight-route").hidden = false;
    if (card.flight) document.getElementById("flight-number").textContent = card.flight;
    place("origin", card.origin || {}, card.departure);
    place("destination", card.destination || {}, card.arrival);
    var bits = [];
    if (card.airline) bits.push(card.airline);
    if (card.aircraft) bits.push(card.aircraft);
    document.getElementById("flight-facts").textContent = bits.join(" · ");
    var suns = { left: "The sun is mostly on the left.", right: "The sun is mostly on the right." };
    document.getElementById("flight-sun").textContent = suns[card.sun] || "";
    if (card.legCount > 1) {
      status.textContent = "This flight number has more than one leg that day. The app opens the one in the link.";
    }
  }
})();
