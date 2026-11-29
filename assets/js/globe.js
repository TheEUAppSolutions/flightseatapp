/* A satellite globe in one WebGL shader, with routes drawn over it as the app draws them.
 *
 * The globe is an orthographic sphere ray-traced per pixel: NASA's Blue Marble by day, Black
 * Marble's city lights by night, the terminator where the sun really is, a glint on the sea and a
 * blue rim of atmosphere. Routes are great circles on a 2D canvas laid over it, projected with the
 * same rotation, so the line, the airports and the plane sit exactly on the ground.
 *
 *   var globe = SeatGlobe.create(container, { lat, lon, zoom, mode: "night" | "day", sunAt: Date })
 *   globe.route(from, to, { color, width, glow, dash, colors: [{to, color, width}] })
 *   globe.plane(routeIndex, t, { shake })   globe.view(lat, lon, zoom)   globe.draw()
 *
 * No library: three.js would be ~600 KB for one sphere. Textures are NASA imagery (public domain).
 */
(function () {
  var RAD = Math.PI / 180;
  var TEXTURES = {
    day: "/assets/img/globe/earth-day.webp",
    night: "/assets/img/globe/earth-night.webp",
    water: "/assets/img/globe/earth-water.webp"
  };
  // The SF Symbol "airplane" the app flies, nose to +x, about 21 units long.
  var PLANE = new Path2D("M10.5 0C10.5-1.1 9.6-1.55 8.6-1.55H3.3L-2.3-9.7H-4.6L-1.5-1.55H-6.3L-8.3-4.3H-10L-8.7 0L-10 4.3H-8.3L-6.3 1.55H-1.5L-4.6 9.7H-2.3L3.3 1.55H8.6C9.6 1.55 10.5 1.1 10.5 0Z");

  var VERT = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
  var FRAG = [
    "precision highp float;",
    "uniform vec2 uRes;uniform vec2 uCenter;uniform float uRadius;uniform mat3 uToWorld;",
    "uniform vec3 uSun;uniform float uDayMode;uniform float uReady;",
    "uniform sampler2D uDay;uniform sampler2D uNight;uniform sampler2D uWater;",
    "const float PI=3.14159265;",
    "vec2 uvOf(vec3 w){float lon=atan(w.x,w.z);float lat=asin(clamp(w.y,-1.,1.));return vec2(lon/(2.*PI)+.5,.5-lat/PI);}",
    "void main(){",
    "  vec2 q=(gl_FragCoord.xy-uCenter)/uRadius;",
    "  float r=length(q);float aa=1.6/uRadius;",
    "  vec3 atmo=vec3(.36,.62,1.);",
    "  if(r>1.){",
    "    vec3 limb=vec3(q/r,0.);float lit=uDayMode>.5?1.:smoothstep(-.35,.45,dot(limb,uSun));",
    "    float g=exp(-(r-1.)*uRadius/(uRadius*.055+6.));",
    "    float a=g*(.18+.62*lit);gl_FragColor=vec4(atmo*a,a);return;",
    "  }",
    "  vec3 n=vec3(q,sqrt(max(0.,1.-r*r)));",
    "  vec3 w=uToWorld*n;vec2 uv=uvOf(w);",
    "  vec3 day=texture2D(uDay,uv).rgb;",
    "  float sea=texture2D(uWater,uv).r;",
    "  vec3 col;",
    "  if(uDayMode>.5){",
    "    col=day*(.78+.32*n.z);",
    "    col=mix(col,atmo*.9,pow(1.-n.z,3.)*.55);",
    "  }else{",
    "    vec3 lights=texture2D(uNight,uv).rgb;",
    "    float d=dot(n,uSun);",
    "    float t=smoothstep(-.10,.22,d);",
    "    vec3 dayLit=day*(.12+1.05*max(d,0.));",
    "    vec3 nightCol=pow(lights,vec3(1.35))*vec3(1.6,1.25,.85)+day*.025;",
    "    col=mix(nightCol,dayLit,t);",
    "    vec3 h=normalize(uSun+vec3(0.,0.,1.));",
    "    col+=vec3(1.,.93,.8)*pow(max(dot(n,h),0.),160.)*sea*.32*t;",
    "    float dusk=exp(-pow(d*7.,2.));col+=vec3(.9,.42,.16)*dusk*.10;",
    "    col=mix(col,atmo,pow(1.-n.z,2.6)*(.12+.55*t));",
    "  }",
    "  float edge=1.-smoothstep(1.-aa,1.,r);",
    "  col*=uReady;",
    "  gl_FragColor=vec4(col*edge,edge);",
    "}"
  ].join("\n");

  function unit(lat, lon) {
    var c = Math.cos(lat * RAD);
    return [c * Math.sin(lon * RAD), Math.sin(lat * RAD), c * Math.cos(lon * RAD)];
  }
  function toLatLon(v) {
    return [Math.asin(Math.max(-1, Math.min(1, v[1]))) / RAD, Math.atan2(v[0], v[2]) / RAD];
  }
  function slerp(a, b, t) {
    var dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
    var omega = Math.acos(dot);
    if (omega < 1e-6) return a.slice();
    var s = Math.sin(omega), p = Math.sin((1 - t) * omega) / s, q = Math.sin(t * omega) / s;
    return [a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q];
  }
  /** Rows of the world → view rotation that brings (lat, lon) to the middle of the disc. */
  function rotation(lat, lon) {
    var cl = Math.cos(lon * RAD), sl = Math.sin(lon * RAD), ca = Math.cos(lat * RAD), sa = Math.sin(lat * RAD);
    // Ry: x' = x cl - z sl, z' = x sl + z cl. Then Rx: y'' = y ca - z' sa, z'' = y sa + z' ca.
    return [
      [cl, 0, -sl],
      [-sa * sl, ca, -sa * cl],
      [ca * sl, sa, ca * cl]
    ];
  }
  function apply(m, v) {
    return [m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
            m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
            m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2]];
  }
  /** Where the sun is overhead at `date`: declination and the subsolar longitude. */
  function subsolar(date) {
    var day = (date - Date.UTC(date.getUTCFullYear(), 0, 1)) / 864e5;
    var g = 2 * Math.PI / 365 * (day - 1);
    var decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) +
      0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
    var eqt = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
    var minutes = date.getUTCHours() * 60 + date.getUTCMinutes() + date.getUTCSeconds() / 60;
    return [decl / RAD, -(minutes + eqt - 720) / 4];
  }

  var images = {};
  function image(url) {
    if (!images[url]) {
      images[url] = new Promise(function (resolve, reject) {
        var img = new Image();
        img.decoding = "async";
        img.onload = function () { resolve(img); };
        img.onerror = reject;
        img.src = url;
      });
    }
    return images[url];
  }

  function create(container, options) {
    options = options || {};
    var state = {
      lat: options.lat || 0, lon: options.lon || 0, zoom: options.zoom || 0.42,
      offsetX: options.offsetX || 0, offsetY: options.offsetY || 0,
      dayMode: options.mode === "day", sunAt: options.sunAt || new Date(), sun: options.sun || null
    };
    var routes = [], planes = [], dots = [];
    var glCanvas = document.createElement("canvas");
    var overlay = document.createElement("canvas");
    glCanvas.className = "globe-gl";
    overlay.className = "globe-overlay";
    glCanvas.setAttribute("aria-hidden", "true");
    overlay.setAttribute("aria-hidden", "true");
    container.appendChild(glCanvas);
    container.appendChild(overlay);
    var gl = glCanvas.getContext("webgl", { premultipliedAlpha: true, antialias: false, alpha: true });
    if (!gl) { container.classList.add("no-webgl"); }
    var ctx = overlay.getContext("2d");
    var program, loc = {}, textures = {}, ready = 0, width = 0, height = 0, dpr = 1;

    if (gl) setup();

    function shader(type, source) {
      var s = gl.createShader(type);
      gl.shaderSource(s, source);
      gl.compileShader(s);
      return s;
    }
    function setup() {
      program = gl.createProgram();
      gl.attachShader(program, shader(gl.VERTEX_SHADER, VERT));
      gl.attachShader(program, shader(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { container.classList.add("no-webgl"); gl = null; return; }
      gl.useProgram(program);
      var buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      var p = gl.getAttribLocation(program, "p");
      gl.enableVertexAttribArray(p);
      gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
      ["uRes", "uCenter", "uRadius", "uToWorld", "uSun", "uDayMode", "uReady", "uDay", "uNight", "uWater"].forEach(function (name) {
        loc[name] = gl.getUniformLocation(program, name);
      });
      ["day", "night", "water"].forEach(function (name, unitIndex) {
        var tex = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0 + unitIndex);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([4, 8, 18]));
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        textures[name] = { tex: tex, unit: unitIndex };
      });
      var wanted = state.dayMode ? ["day", "water"] : ["day", "night", "water"];
      Promise.all(wanted.map(function (name) {
        return image(TEXTURES[name]).then(function (img) {
          gl.activeTexture(gl.TEXTURE0 + textures[name].unit);
          gl.bindTexture(gl.TEXTURE_2D, textures[name].tex);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
        });
      })).then(function () {
        fadeIn();
      }).catch(function () { container.classList.add("no-webgl"); });
    }
    function fadeIn() {
      var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      var start = performance.now();
      container.classList.add("is-ready");
      function step(now) {
        ready = reduced ? 1 : Math.min(1, (now - start) / 700);
        draw();
        if (ready < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    }

    function resize() {
      var box = container.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, box.width);
      height = Math.max(1, box.height);
      [glCanvas, overlay].forEach(function (c) {
        c.width = Math.round(width * dpr);
        c.height = Math.round(height * dpr);
      });
      draw();
    }

    function radius() { return Math.min(width, height) * state.zoom; }
    function centre() { return [width / 2 + state.offsetX * width, height / 2 + state.offsetY * height]; }

    /** Screen point of a unit vector, and whether it faces us. */
    function project(v, m, c, r) {
      var p = apply(m, v);
      return { x: c[0] + p[0] * r, y: c[1] - p[1] * r, z: p[2] };
    }

    function draw() {
      if (!width) return;
      var m = rotation(state.lat, state.lon);
      var r = radius(), c = centre();
      if (gl && program) {
        gl.viewport(0, 0, glCanvas.width, glCanvas.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(program);
        gl.uniform2f(loc.uRes, glCanvas.width, glCanvas.height);
        gl.uniform2f(loc.uCenter, c[0] * dpr, (height - c[1]) * dpr);
        gl.uniform1f(loc.uRadius, r * dpr);
        // uToWorld = transpose(m): columns of a GLSL mat3 are m's rows.
        gl.uniformMatrix3fv(loc.uToWorld, false, new Float32Array([
          m[0][0], m[0][1], m[0][2], m[1][0], m[1][1], m[1][2], m[2][0], m[2][1], m[2][2]
        ]));
        var s = state.sun || subsolar(state.sunAt);
        var sunView = apply(m, unit(s[0], s[1]));
        gl.uniform3f(loc.uSun, sunView[0], sunView[1], sunView[2]);
        gl.uniform1f(loc.uDayMode, state.dayMode ? 1 : 0);
        gl.uniform1f(loc.uReady, ready);
        gl.uniform1i(loc.uDay, textures.day.unit);
        gl.uniform1i(loc.uNight, textures.night.unit);
        gl.uniform1i(loc.uWater, textures.water.unit);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      drawOverlay(m, c, r);
    }

    function stroke(points, style) {
      ctx.beginPath();
      var pen = false;
      points.forEach(function (p) {
        if (p.z < 0.02) { pen = false; return; }
        if (pen) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y);
        pen = true;
      });
      ctx.strokeStyle = style.color;
      ctx.lineWidth = style.width;
      ctx.shadowColor = style.glow || "transparent";
      ctx.shadowBlur = style.blur || 0;
      ctx.stroke();
    }

    function drawOverlay(m, c, r) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.globalAlpha = ready;
      routes.forEach(function (route) {
        var pts = route.samples.map(function (v) { return project(v, m, c, r); });
        if (route.edge) stroke(pts, { color: route.edge, width: route.width + 3.5 });
        if (route.runs) {
          route.runs.forEach(function (run) {
            var slice = pts.slice(Math.floor(run.from * (pts.length - 1)), Math.ceil(run.to * (pts.length - 1)) + 1);
            stroke(slice, { color: run.color, width: run.width });
          });
        } else {
          if (route.glow) stroke(pts, { color: route.glow, width: route.width * 3.2, glow: route.glow, blur: route.width * 6 });
          stroke(pts, { color: route.color, width: route.width, glow: route.glow, blur: route.glow ? route.width * 3 : 0 });
          if (route.comet != null) {
            var head = route.comet, tail = Math.max(0, head - 0.16);
            var a = Math.floor(tail * (pts.length - 1)), b = Math.ceil(head * (pts.length - 1));
            for (var i = a; i < b; i++) {
              var p = pts[i], q = pts[i + 1];
              if (!q || p.z < 0.02 || q.z < 0.02) continue;
              var k = (i - a) / Math.max(1, b - a);
              ctx.beginPath();
              ctx.moveTo(p.x, p.y);
              ctx.lineTo(q.x, q.y);
              ctx.strokeStyle = "rgba(255,246,224," + (k * 0.95).toFixed(3) + ")";
              ctx.lineWidth = route.width * (0.6 + k * 0.9);
              ctx.shadowColor = route.glow || "white";
              ctx.shadowBlur = 10;
              ctx.stroke();
            }
          }
        }
        ctx.shadowBlur = 0;
      });
      dots.forEach(function (dot) {
        var p = project(dot.v, m, c, r);
        if (p.z < 0.02) return;
        ctx.beginPath();
        ctx.arc(p.x, p.y, dot.size, 0, Math.PI * 2);
        ctx.fillStyle = dot.fill;
        ctx.shadowColor = dot.glow || "transparent";
        ctx.shadowBlur = dot.glow ? 12 : 0;
        ctx.fill();
        ctx.shadowBlur = 0;
        if (dot.ring) { ctx.lineWidth = dot.ringWidth || 3; ctx.strokeStyle = dot.ring; ctx.stroke(); }
        if (dot.label) {
          ctx.font = "600 11px ui-rounded, -apple-system, system-ui, sans-serif";
          ctx.fillStyle = "rgba(255,255,255,.92)";
          ctx.shadowColor = "rgba(0,0,0,.8)";
          ctx.shadowBlur = 4;
          ctx.textAlign = dot.align || "left";
          ctx.fillText(dot.label, p.x + (dot.align === "right" ? -dot.size - 6 : dot.size + 6), p.y + 4);
          ctx.shadowBlur = 0;
        }
      });
      planes.forEach(function (plane) {
        var route = routes[plane.route];
        if (!route) return;
        var at = position(route, plane.t), ahead = position(route, Math.min(1, plane.t + 0.004)), behind = position(route, Math.max(0, plane.t - 0.004));
        var p = project(at, m, c, r), pa = project(ahead, m, c, r), pb = project(behind, m, c, r);
        if (p.z < 0.05) return;
        var heading = Math.atan2(pa.y - pb.y, pa.x - pb.x) + (plane.angle || 0) * RAD;
        ctx.save();
        ctx.translate(p.x, p.y + (plane.lift || 0));
        ctx.rotate(heading);
        var s = (plane.size || 22) / 21;
        ctx.scale(s, s);
        ctx.shadowColor = "rgba(0,0,0,.6)";
        ctx.shadowBlur = 4;
        ctx.fillStyle = "#fff";
        ctx.fill(PLANE);
        ctx.restore();
      });
      ctx.globalAlpha = 1;
    }

    function position(route, t) {
      return slerp(route.a, route.b, Math.max(0, Math.min(1, t)));
    }

    var api = {
      el: container,
      route: function (from, to, style) {
        var a = unit(from[0], from[1]), b = unit(to[0], to[1]);
        var n = style && style.samples || 96, samples = [];
        for (var i = 0; i <= n; i++) samples.push(slerp(a, b, i / n));
        routes.push(Object.assign({ a: a, b: b, samples: samples, color: "#fff", width: 2 }, style || {}));
        return routes.length - 1;
      },
      routeStyle: function (index, style) { Object.assign(routes[index], style); },
      dot: function (at, style) { dots.push(Object.assign({ v: unit(at[0], at[1]), size: 4, fill: "#fff" }, style || {})); },
      plane: function (route, t, extra) {
        planes[0] = Object.assign({ route: route, t: t }, extra || {});
      },
      clear: function () { routes = []; planes = []; dots = []; },
      view: function (lat, lon, zoom) {
        state.lat = lat; state.lon = lon;
        if (zoom != null) state.zoom = zoom;
      },
      get: function () { return { lat: state.lat, lon: state.lon, zoom: state.zoom }; },
      offset: function (x, y) { state.offsetX = x; state.offsetY = y; },
      sun: function (at) { if (at instanceof Date) { state.sunAt = at; state.sun = null; } else state.sun = at; },
      draw: draw,
      resize: resize,
      radius: function () { return radius(); }
    };
    if (window.ResizeObserver) new ResizeObserver(resize).observe(container);
    else window.addEventListener("resize", resize);
    resize();
    return api;
  }

  /** The middle of a great circle, and a zoom that fits it in the frame. */
  function frame(from, to, fill) {
    var a = unit(from[0], from[1]), b = unit(to[0], to[1]);
    var mid = toLatLon(slerp(a, b, 0.5));
    var dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
    var half = Math.sin(Math.acos(dot) / 2); // half the chord, in Earth radii, as seen from above the middle
    var zoom = Math.max(0.42, Math.min(3.2, (fill || 0.36) / Math.max(half, 0.02)));
    return { lat: mid[0], lon: mid[1], zoom: zoom };
  }

  window.SeatGlobe = { create: create, frame: frame, subsolar: subsolar, unit: unit };
})();
