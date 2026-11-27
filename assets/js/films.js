(function () {
  function player(root, duration, at) {
    var play = root.querySelector("[data-play]");
    var scrub = root.querySelector("[data-scrub]");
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
      scrub.value = String(Math.round(t * 1000));
      at(t);
      if (running) requestAnimationFrame(frame);
    }
    function go(t) {
      at(Math.min(1, Math.max(0, t)));
    }
    play.addEventListener("click", function () {
      running = !running;
      play.textContent = running ? "Pause" : "Play";
      play.setAttribute("aria-pressed", running ? "true" : "false");
      if (running) {
        from = Number(scrub.value) / 1000;
        if (from >= 0.99) from = 0;
        start = performance.now();
        requestAnimationFrame(frame);
      }
    });
    scrub.addEventListener("input", function () {
      running = false;
      play.textContent = "Play";
      play.setAttribute("aria-pressed", "false");
      go(Number(scrub.value) / 1000);
    });
    go(Number(scrub.value) / 1000);
  }

  var sunRoot = document.querySelector("[data-sun]");
  if (sunRoot) {
    var video = sunRoot.querySelector("[data-reel]");
    var sunPlay = sunRoot.querySelector("[data-play]");
    var sunScrub = sunRoot.querySelector("[data-scrub]");
    var sunCaption = sunRoot.querySelector("[data-caption]");
    var flight = "east";
    var reels = {
      east: "/assets/video/sun-east.mp4",
      west: "/assets/video/sun-west.mp4",
      night: "/assets/video/sun-night.mp4"
    };
    function line(t) {
      if (flight === "night") {
        return t > 0.9 ? "A little light on the right, as you arrive." : "Dark the whole way.";
      }
      if (t <= 0.08 || t >= 0.92) return "The sun is down.";
      return flight === "west" ? "In the left-hand windows." : "In the right-hand windows.";
    }
    function fraction() {
      return Number(sunScrub.value) / 1000;
    }
    function showSun(t) {
      sunCaption.textContent = line(t);
    }
    function place(t) {
      showSun(t);
      if (!video.duration || !isFinite(video.duration)) return;
      var target = Math.min(Math.max(0, t) * video.duration, Math.max(0, video.duration - 0.2));
      if (Math.abs(video.currentTime - target) > 0.05) video.currentTime = target;
    }
    video.addEventListener("timeupdate", function () {
      if (!video.duration || video.seeking || video.paused) return;
      var t = video.currentTime / video.duration;
      sunScrub.value = String(Math.round(t * 1000));
      showSun(t);
    });
    video.addEventListener("seeked", function () {
      if (!video.duration || !video.paused) return;
      showSun(video.currentTime / video.duration);
    });
    video.addEventListener("ended", function () {
      sunPlay.textContent = "Play";
      sunPlay.setAttribute("aria-pressed", "false");
    });
    function parked() {
      place(fraction());
    }
    if (video.readyState >= 1) parked();
    video.addEventListener("loadedmetadata", parked);
    sunPlay.addEventListener("click", function () {
      if (!video.paused && !video.ended) {
        video.pause();
        sunPlay.textContent = "Play";
        sunPlay.setAttribute("aria-pressed", "false");
        return;
      }
      var t = fraction();
      if (video.ended || t > 0.98) {
        sunScrub.value = "0";
        t = 0;
      }
      place(t);
      function start() {
        video.play();
        sunPlay.textContent = "Pause";
        sunPlay.setAttribute("aria-pressed", "true");
      }
      if (video.seeking) video.addEventListener("seeked", start, { once: true });
      else start();
    });
    sunScrub.addEventListener("input", function () {
      video.pause();
      sunPlay.textContent = "Play";
      sunPlay.setAttribute("aria-pressed", "false");
      place(Number(sunScrub.value) / 1000);
    });
    document.getElementById("sun").querySelectorAll("[data-flight]").forEach(function (button) {
      button.addEventListener("click", function () {
        flight = button.getAttribute("data-flight");
        document.getElementById("sun").querySelectorAll("[data-flight]").forEach(function (other) {
          other.setAttribute("aria-pressed", other === button ? "true" : "false");
        });
        var wasPlaying = !video.paused && !video.ended;
        video.pause();
        showSun(Number(sunScrub.value) / 1000);
        video.src = reels[flight];
        video.load();
        if (wasPlaying) video.play();
      });
    });
    showSun(Number(sunScrub.value) / 1000);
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
      head.style.left = (t * 100) + "%";
      airCaption.textContent = here.text;
      if (pose.level === "smooth" || reduced) drawPlane(0);
      keepShaking();
    }
    player(airRoot, 12000, showAir);
  }
})();
