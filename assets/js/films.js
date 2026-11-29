(function () {
  function scrubber(el, initial) {
    var value = initial;
    var onInput = function () {};
    function paint() {
      el.style.setProperty("--t", String(value));
      el.setAttribute("aria-valuenow", String(Math.round(value * 1000)));
    }
    function set(t, notify) {
      value = Math.min(1, Math.max(0, t));
      paint();
      if (notify) onInput(value);
    }
    function fromX(clientX) {
      var box = el.getBoundingClientRect();
      set((clientX - box.left) / Math.max(box.width, 1), true);
    }
    el.addEventListener("pointerdown", function (event) {
      if (event.button !== 0) return;
      fromX(event.clientX);
      if (el.setPointerCapture) el.setPointerCapture(event.pointerId);
    });
    el.addEventListener("pointermove", function (event) {
      if (!el.hasPointerCapture(event.pointerId)) return;
      fromX(event.clientX);
    });
    el.addEventListener("keydown", function (event) {
      var step = event.shiftKey ? 0.1 : 0.02;
      if (event.key === "ArrowRight" || event.key === "ArrowUp") set(value + step, true);
      else if (event.key === "ArrowLeft" || event.key === "ArrowDown") set(value - step, true);
      else if (event.key === "Home") set(0, true);
      else if (event.key === "End") set(1, true);
      else return;
      event.preventDefault();
    });
    paint();
    return {
      get: function () { return value; },
      set: function (t) { set(t, false); },
      on: function (fn) { onInput = fn; }
    };
  }

  function label(play, running) {
    play.querySelector("span").textContent = running ? "Pause" : (play.getAttribute("data-label") || "Play");
    play.querySelector("use").setAttribute("href", running ? "#i-pause" : "#i-play");
    play.setAttribute("aria-pressed", running ? "true" : "false");
  }

  function player(play, scrub, duration, at) {
    var running = false;
    var start = 0;
    var from = 0;
    function frame(now) {
      if (!running) return;
      var t = from + (now - start) / duration;
      if (t >= 1) {
        t = 1;
        running = false;
        label(play, false);
      }
      scrub.set(t);
      at(t);
      if (running) requestAnimationFrame(frame);
    }
    play.addEventListener("click", function () {
      running = !running;
      label(play, running);
      if (running) {
        from = scrub.get();
        if (from >= 0.99) from = 0;
        start = performance.now();
        requestAnimationFrame(frame);
      }
    });
    scrub.on(function (t) {
      running = false;
      label(play, false);
      at(t);
    });
    at(scrub.get());
  }

  var sunRoot = document.querySelector("[data-sun]");
  if (sunRoot) {
    var stage = sunRoot.querySelector("[data-stage]");
    var sunPlay = sunRoot.querySelector("[data-play]");
    var sunCaption = sunRoot.querySelector("[data-caption]");
    var flight = "east";
    function line(t) {
      if (flight === "night") {
        return t > 0.9 ? "A little light on the right, as you arrive." : "Dark the whole way.";
      }
      if (t <= 0.08 || t >= 0.92) return "The sun is down.";
      return flight === "west" ? "In the left-hand windows." : "In the right-hand windows.";
    }
    function light(t) {
      var glow = 0;
      var x = flight === "west" ? "16%" : "82%";
      if (flight === "night") glow = t > 0.9 ? (t - 0.9) / 0.1 * 0.5 : 0;
      else if (t > 0.08 && t < 0.92) glow = Math.sin((t - 0.08) / 0.84 * Math.PI);
      stage.style.setProperty("--glow", glow.toFixed(3));
      stage.style.setProperty("--x", x);
      sunCaption.textContent = line(t);
    }
    var sunScrub = scrubber(sunRoot.querySelector("[data-scrub]"), 0.5);
    player(sunPlay, sunScrub, 14000, light);
    document.querySelectorAll("#sun [data-flight]").forEach(function (button) {
      button.addEventListener("click", function () {
        flight = button.getAttribute("data-flight");
        document.querySelectorAll("#sun [data-flight]").forEach(function (other) {
          other.setAttribute("aria-pressed", other === button ? "true" : "false");
        });
        light(sunScrub.get());
      });
    });
  }

})();
