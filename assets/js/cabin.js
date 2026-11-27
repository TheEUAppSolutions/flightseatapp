(function () {
  var root = document.querySelector("[data-cabin]");
  if (!root) return;
  var name = document.getElementById("seat-name");
  var score = document.getElementById("seat-score");
  var why = document.getElementById("seat-why");
  var seats = root.querySelectorAll(".seat");
  function select(seat) {
    seats.forEach(function (other) {
      var on = other === seat;
      other.classList.toggle("is-on", on);
      other.setAttribute("aria-pressed", on ? "true" : "false");
    });
    name.textContent = seat.getAttribute("data-name") || "";
    score.textContent = seat.getAttribute("data-score") || "";
    why.textContent = seat.getAttribute("data-why") || "";
  }
  seats.forEach(function (seat) {
    seat.addEventListener("click", function () { select(seat); });
    seat.addEventListener("keydown", function (event) {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      select(seat);
    });
  });
  select(root.querySelector(".seat.is-on") || seats[0]);
})();
