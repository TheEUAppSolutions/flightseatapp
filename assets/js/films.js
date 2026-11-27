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
    function showSun(t) {
      sunCaption.textContent = line(t);
    }
    function place(t) {
      if (video.duration) video.currentTime = Math.min(0.999, Math.max(0, t)) * video.duration;
      showSun(t);
    }
    video.addEventListener("timeupdate", function () {
      if (!video.duration || video.seeking || video.paused) return;
      var t = video.currentTime / video.duration;
      sunScrub.value = String(Math.round(t * 1000));
      showSun(t);
    });
    video.addEventListener("seeked", function () {
      if (!video.duration) return;
      showSun(video.currentTime / video.duration);
    });
    video.addEventListener("ended", function () {
      sunPlay.textContent = "Play";
      sunPlay.setAttribute("aria-pressed", "false");
    });
    video.addEventListener("loadedmetadata", function () {
      place(Number(sunScrub.value) / 1000);
    });
    sunPlay.addEventListener("click", function () {
      if (!video.paused && !video.ended) {
        video.pause();
        sunPlay.textContent = "Play";
        sunPlay.setAttribute("aria-pressed", "false");
        return;
      }
      if (video.ended || (video.duration && video.currentTime / video.duration > 0.98)) {
        video.currentTime = 0;
      }
      video.play();
      sunPlay.textContent = "Pause";
      sunPlay.setAttribute("aria-pressed", "true");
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
    var colors = { smooth: "#9dccb0", light: "#d7b27a", moderate: "#d7a097" };
    var track = airRoot.querySelector("[data-track]");
    var paint = airRoot.querySelector("[data-paint]");
    var plane = airRoot.querySelector("[data-plane]");
    var airCaption = airRoot.querySelector("[data-caption]");
    function point(t) {
      var a = { x: 36, y: 150 }, b = { x: 300, y: 28 }, c = { x: 600, y: 118 };
      var u = 1 - t;
      return {
        x: u * u * a.x + 2 * u * t * b.x + t * t * c.x,
        y: u * u * a.y + 2 * u * t * b.y + t * t * c.y
      };
    }
    function curve(to) {
      var d = "";
      for (var i = 0; i <= 80; i++) {
        var p = point(to * i / 80);
        d += (i ? "L" : "M") + p.x.toFixed(1) + " " + p.y.toFixed(1);
      }
      return d;
    }
    track.setAttribute("d", curve(1));
    function showAir(t) {
      var here = stretches[stretches.length - 1];
      for (var i = 0; i < stretches.length; i++) {
        if (t <= stretches[i].to) { here = stretches[i]; break; }
      }
      paint.setAttribute("d", curve(t));
      paint.setAttribute("stroke", colors[here.level]);
      var p = point(t);
      plane.setAttribute("cx", p.x.toFixed(1));
      plane.setAttribute("cy", p.y.toFixed(1));
      airCaption.textContent = here.text;
    }
    player(airRoot, 12000, showAir);
  }
})();
