/*
 * Visual effects for the site theme (no dependencies):
 *   1. Network field  - drifting nodes linked by faint lines behind the page;
 *                       the cursor pushes nodes away and they drift back.
 *   2. Audio waveform - spring-driven bars in the masthead that "breathe"
 *                       and jump when the cursor passes over them.
 *   3. Card tilt      - Education/Experience cards tilt toward the cursor
 *                       on a spring, with a soft light sheen.
 *
 * Everything pauses when the tab is hidden. Visitors who ask for reduced
 * motion get a single still frame and no tilt.
 */
(function () {
  'use strict';

  var root = document.documentElement;
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  // Shared pointer state (viewport coordinates).
  var pointer = { x: -9999, y: -9999, vx: 0, vy: 0, active: false };
  window.addEventListener('pointermove', function (e) {
    pointer.vx = e.clientX - pointer.x;
    pointer.vy = e.clientY - pointer.y;
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.active = true;
  }, { passive: true });
  document.addEventListener('pointerleave', function () {
    pointer.active = false;
    pointer.x = pointer.y = -9999;
  });

  // Theme colours, re-read when the light/dark theme changes.
  var colors = {};
  function readColors() {
    var dark = root.getAttribute('data-theme') === 'dark';
    colors = dark
      ? { node: [92, 182, 255], line: [92, 182, 255], nodeA: 0.55, lineA: 0.22, waveFrom: [0, 151, 255], waveTo: [54, 209, 220], waveA: 0.30 }
      : { node: [10, 110, 209], line: [10, 110, 209], nodeA: 0.35, lineA: 0.14, waveFrom: [0, 15, 60], waveTo: [0, 151, 255], waveA: 0.22 };
  }
  readColors();
  new MutationObserver(readColors).observe(root, { attributes: true, attributeFilter: ['data-theme'] });

  function rgba(c, a) {
    return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
  }

  // Position canvases here too, so a missing or stale stylesheet can never
  // put them in the page flow and push the content down.
  function pin(canvas, fixed) {
    var st = canvas.style;
    st.position = fixed ? 'fixed' : 'absolute';
    st.top = '0';
    st.left = '0';
    st.zIndex = fixed ? '-1' : '0';
    st.pointerEvents = 'none';
    st.display = 'block';
  }

  function setupCanvas(canvas, w, h) {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }

  /* ------------------------------------------------------------------
   * 1. Network field
   * ------------------------------------------------------------------ */
  function networkField() {
    var canvas = document.createElement('canvas');
    canvas.className = 'fx-network';
    canvas.setAttribute('aria-hidden', 'true');
    pin(canvas, true);
    document.body.insertBefore(canvas, document.body.firstChild);

    var W, H, ctx, nodes = [];
    var LINK = 140;          // max link distance (px)
    var REPEL_R = 150;       // cursor influence radius (px)
    var REPEL_K = 0.9;       // cursor push strength
    var RELAX = 0.035;       // how fast a pushed node returns to its own drift

    function resize() {
      W = window.innerWidth;
      H = window.innerHeight;
      ctx = setupCanvas(canvas, W, H);
      var target = Math.min(90, Math.max(28, Math.round(W * H / 16000)));
      while (nodes.length < target) {
        var a = Math.random() * Math.PI * 2, s = 0.12 + Math.random() * 0.22;
        nodes.push({
          x: Math.random() * W, y: Math.random() * H,
          vx: 0, vy: 0,
          dx: Math.cos(a) * s, dy: Math.sin(a) * s,   // natural drift
          r: 1.2 + Math.random() * 1.6
        });
      }
      nodes.length = target;
    }

    function step() {
      for (var i = 0; i < nodes.length; i++) {
        var n = nodes[i];
        if (pointer.active) {
          var ex = n.x - pointer.x, ey = n.y - pointer.y;
          var d2 = ex * ex + ey * ey;
          if (d2 < REPEL_R * REPEL_R && d2 > 0.01) {
            var d = Math.sqrt(d2), f = REPEL_K * (1 - d / REPEL_R);
            n.vx += (ex / d) * f;
            n.vy += (ey / d) * f;
          }
        }
        // velocity relaxes back toward the node's own gentle drift
        n.vx += (n.dx - n.vx) * RELAX;
        n.vy += (n.dy - n.vy) * RELAX;
        n.x += n.vx;
        n.y += n.vy;
        // wrap around the edges
        if (n.x < -20) n.x = W + 20; else if (n.x > W + 20) n.x = -20;
        if (n.y < -20) n.y = H + 20; else if (n.y > H + 20) n.y = -20;
      }
    }

    function draw() {
      ctx.clearRect(0, 0, W, H);
      ctx.lineWidth = 1;
      for (var i = 0; i < nodes.length; i++) {
        var a = nodes[i];
        for (var j = i + 1; j < nodes.length; j++) {
          var b = nodes[j], dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy;
          if (d2 < LINK * LINK) {
            ctx.strokeStyle = rgba(colors.line, colors.lineA * (1 - Math.sqrt(d2) / LINK));
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }
      ctx.fillStyle = rgba(colors.node, colors.nodeA);
      for (var k = 0; k < nodes.length; k++) {
        ctx.beginPath();
        ctx.arc(nodes[k].x, nodes[k].y, nodes[k].r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    resize();
    window.addEventListener('resize', resize);
    return { step: step, draw: draw };
  }

  /* ------------------------------------------------------------------
   * 2. Audio waveform in the masthead
   * ------------------------------------------------------------------ */
  function waveform() {
    var host = document.querySelector('.masthead');
    if (!host) return null;
    var canvas = document.createElement('canvas');
    canvas.className = 'fx-wave';
    canvas.setAttribute('aria-hidden', 'true');
    pin(canvas, false);
    host.insertBefore(canvas, host.firstChild);

    var W, H, ctx, bars = [], visible = true;
    var BAR_W = 3, GAP = 7;
    var K = 0.08, C = 0.82;  // spring stiffness, velocity retention

    function resize() {
      W = host.clientWidth;
      H = host.clientHeight;
      ctx = setupCanvas(canvas, W, H);
      var count = Math.ceil(W / (BAR_W + GAP));
      while (bars.length < count) bars.push({ h: 0.2, v: 0, p: Math.random() * Math.PI * 2 });
      bars.length = count;
    }

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) { visible = entries[0].isIntersecting; }).observe(host);
    }

    var t = 0;
    function step() {
      if (!visible) return;
      t += 0.016;
      var rect = host.getBoundingClientRect();
      var over = pointer.active && pointer.y >= rect.top - 40 && pointer.y <= rect.bottom + 40;
      var speed = Math.min(1, Math.sqrt(pointer.vx * pointer.vx + pointer.vy * pointer.vy) / 30);
      for (var i = 0; i < bars.length; i++) {
        var b = bars[i], x = i * (BAR_W + GAP);
        // "live audio" envelope: a few slow waves layered with per-bar phase
        var target = 0.10
          + 0.38 * Math.pow(0.5 + 0.5 * Math.sin(t * 1.1 + i * 0.13), 2)
          + 0.22 * (0.5 + 0.5 * Math.sin(t * 2.7 - i * 0.41 + b.p));
        if (over) {
          var dx = Math.abs(x - (pointer.x - rect.left));
          if (dx < 90) b.v += (1 - dx / 90) * (0.05 + 0.12 * speed);
        }
        b.v = (b.v + (target - b.h) * K) * C;
        b.h = Math.max(0.06, Math.min(1, b.h + b.v));
      }
      pointer.vx *= 0.8;
      pointer.vy *= 0.8;
    }

    function draw() {
      if (!visible) return;
      ctx.clearRect(0, 0, W, H);
      var grad = ctx.createLinearGradient(0, 0, W, 0);
      grad.addColorStop(0, rgba(colors.waveFrom, colors.waveA));
      grad.addColorStop(1, rgba(colors.waveTo, colors.waveA));
      ctx.fillStyle = grad;
      var mid = H / 2, maxH = H * 0.8;
      for (var i = 0; i < bars.length; i++) {
        var h = Math.max(BAR_W, bars[i].h * maxH), x = i * (BAR_W + GAP), y = mid - h / 2;
        roundRect(ctx, x, y, BAR_W, h, BAR_W / 2);
      }
    }

    resize();
    window.addEventListener('resize', resize);
    return { step: step, draw: draw };
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    ctx.fill();
  }

  /* ------------------------------------------------------------------
   * 3. Card tilt
   * ------------------------------------------------------------------ */
  function cardTilt() {
    var cards = document.querySelectorAll('.page__content > div[style*="display: flex"]');
    if (!cards.length) return null;
    root.classList.add('fx-tilt');
    var MAX = 5;               // max tilt in degrees
    var K = 0.12, C = 0.78;    // spring stiffness, velocity retention
    var state = [];

    Array.prototype.forEach.call(cards, function (el) {
      var s = { el: el, rx: 0, ry: 0, vx: 0, vy: 0, tx: 0, ty: 0, lift: 0, vl: 0, tl: 0 };
      state.push(s);
      el.addEventListener('pointermove', function (e) {
        var r = el.getBoundingClientRect();
        var px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
        s.ty = (px - 0.5) * 2 * MAX;     // rotateY follows horizontal position
        s.tx = -(py - 0.5) * 2 * MAX;    // rotateX follows vertical position
        s.tl = 1;
        el.style.setProperty('--mx', (px * 100).toFixed(1) + '%');
        el.style.setProperty('--my', (py * 100).toFixed(1) + '%');
      });
      el.addEventListener('pointerleave', function () {
        s.tx = s.ty = 0;
        s.tl = 0;
      });
    });

    function step() {
      for (var i = 0; i < state.length; i++) {
        var s = state[i];
        s.vx = (s.vx + (s.tx - s.rx) * K) * C;
        s.vy = (s.vy + (s.ty - s.ry) * K) * C;
        s.vl = (s.vl + (s.tl - s.lift) * K) * C;
        s.rx += s.vx;
        s.ry += s.vy;
        s.lift += s.vl;
      }
    }

    function draw() {
      for (var i = 0; i < state.length; i++) {
        var s = state[i];
        if (Math.abs(s.rx) < 0.01 && Math.abs(s.ry) < 0.01 && Math.abs(s.lift) < 0.005 && s.tl === 0) {
          s.el.style.transform = '';
          continue;
        }
        s.el.style.transform = 'perspective(900px) rotateX(' + s.rx.toFixed(2) + 'deg) rotateY(' +
          s.ry.toFixed(2) + 'deg) translateY(' + (-3 * s.lift).toFixed(2) + 'px)';
      }
    }

    return { step: step, draw: draw };
  }

  /* ------------------------------------------------------------------
   * Run
   * ------------------------------------------------------------------ */
  function start() {
    var effects = [networkField(), waveform()];
    if (finePointer && !reduceMotion) effects.push(cardTilt());
    effects = effects.filter(Boolean);

    if (reduceMotion) {
      // one still frame, no animation
      effects.forEach(function (fx) { fx.draw(); });
      return;
    }

    var running = true;
    function frame() {
      if (!running) return;
      for (var i = 0; i < effects.length; i++) {
        effects[i].step();
        effects[i].draw();
      }
      requestAnimationFrame(frame);
    }
    document.addEventListener('visibilitychange', function () {
      var wasRunning = running;
      running = !document.hidden;
      if (running && !wasRunning) requestAnimationFrame(frame);
    });
    requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
