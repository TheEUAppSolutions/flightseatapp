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
        play.textContent = "Play";
        play.setAttribute("aria-pressed", "false");
      }
      scrub.set(t);
      at(t);
      if (running) requestAnimationFrame(frame);
    }
    play.addEventListener("click", function () {
      running = !running;
      play.textContent = running ? "Pause" : "Play";
      play.setAttribute("aria-pressed", running ? "true" : "false");
      if (running) {
        from = scrub.get();
        if (from >= 0.99) from = 0;
        start = performance.now();
        requestAnimationFrame(frame);
      }
    });
    scrub.on(function (t) {
      running = false;
      play.textContent = "Play";
      play.setAttribute("aria-pressed", "false");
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
    document.getElementById("sun").querySelectorAll("[data-flight]").forEach(function (button) {
      button.addEventListener("click", function () {
        flight = button.getAttribute("data-flight");
        document.getElementById("sun").querySelectorAll("[data-flight]").forEach(function (other) {
          other.setAttribute("aria-pressed", other === button ? "true" : "false");
        });
        light(sunScrub.get());
      });
    });
  }

  var airRoot = document.querySelector("[data-air]");
  if (airRoot) {
    var stretches = [
      { to: 0.14, level: "light", text: "Light bumps on the way up." },
      { to: 0.56, level: "smooth", text: "Smooth." },
      { to: 0.74, level: "moderate", text: "The bumpiest part: moderate, a little past halfway." },
      { to: 0.9, level: "smooth", text: "Smooth again." },
      { to: 1, level: "light", text: "Light bumps on the way down." }
    ];
    var colors = {
      smooth: "oklch(0.74 0.11 195)",
      light: "oklch(0.82 0.15 88)",
      moderate: "oklch(0.72 0.17 55)"
    };
    var shares = { smooth: 0.22, light: 0.5, moderate: 0.75 };
    var track = airRoot.querySelector("[data-track]");
    var runs = airRoot.querySelector("[data-runs]");
    var plane = airRoot.querySelector("[data-plane]");
    var strip = airRoot.querySelector("[data-strip]");
    var airCaption = airRoot.querySelector("[data-caption]");
    var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var from = 0;
    stretches.forEach(function (stretch) {
      stretch.from = from;
      from = stretch.to;
    });
    function point(t) {
      var a = { x: 36, y: 142 }, b = { x: 300, y: 36 }, c = { x: 600, y: 118 };
      var u = 1 - t;
      return {
        x: u * u * a.x + 2 * u * t * b.x + t * t * c.x,
        y: u * u * a.y + 2 * u * t * b.y + t * t * c.y
      };
    }
    function bend(fromT, toT) {
      var steps = Math.max(6, Math.round((toT - fromT) * 90));
      var d = "";
      for (var i = 0; i <= steps; i++) {
        var p = point(fromT + (toT - fromT) * i / steps);
        d += (i ? "L" : "M") + p.x.toFixed(1) + " " + p.y.toFixed(1);
      }
      return d;
    }
    track.setAttribute("d", bend(0, 1));
    var head = document.createElement("span");
    head.className = "air-head";
    stretches.forEach(function (stretch) {
      var mark = document.createElement("span");
      mark.style.left = (stretch.from * 100) + "%";
      mark.style.width = ((stretch.to - stretch.from) * 100) + "%";
      mark.style.height = (shares[stretch.level] * 100) + "%";
      mark.style.background = colors[stretch.level];
      strip.appendChild(mark);
      var path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", bend(stretch.from, stretch.to));
      path.setAttribute("fill", "none");
      path.setAttribute("stroke", colors[stretch.level]);
      path.setAttribute("stroke-width", stretch.level === "smooth" ? "3.5" : "5.5");
      path.setAttribute("stroke-linecap", "round");
      runs.appendChild(path);
    });
    strip.appendChild(head);
    var pose = { x: 36, y: 142, heading: 0, level: "light" };
    var shaking = false;
    function shake(level, time) {
      if (reduced || level === "smooth") return { angle: 0, lift: 0 };
      var size = level === "moderate" ? 2.2 : 1;
      return {
        angle: Math.sin(time * 23) * size * 1.6 + Math.sin(time * 37) * size * 0.8,
        lift: Math.sin(time * 29) * size * 0.9
      };
    }
    function drawPlane(time) {
      var wobble = shake(pose.level, time);
      plane.setAttribute("transform",
        "translate(" + pose.x.toFixed(1) + " " + pose.y.toFixed(1) + ") rotate(" +
        (pose.heading + wobble.angle).toFixed(2) + ") scale(1.9) translate(0 " + wobble.lift.toFixed(2) + ")");
    }
    function keepShaking() {
      if (shaking || reduced || pose.level === "smooth") return;
      shaking = true;
      function tick(now) {
        if (reduced || pose.level === "smooth") { shaking = false; drawPlane(0); return; }
        drawPlane(now / 1000);
        requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    }
    function showAir(t) {
      var here = stretches[stretches.length - 1];
      for (var i = 0; i < stretches.length; i++) {
        if (t <= stretches[i].to) { here = stretches[i]; break; }
      }
      var p = point(t);
      var ahead = point(Math.min(1, t + 0.012));
      var behind = point(Math.max(0, t - 0.012));
      pose.x = p.x;
      pose.y = p.y;
      pose.heading = Math.atan2(ahead.y - behind.y, ahead.x - behind.x) * 180 / Math.PI;
      pose.level = here.level;
      airCaption.textContent = here.text;
      if (pose.level === "smooth" || reduced) drawPlane(0);
      keepShaking();
    }
    player(airRoot.querySelector("[data-play]"), scrubber(strip, 0), 12000, showAir);
  }
})();
