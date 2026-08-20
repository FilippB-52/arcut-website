/* =========================================================
   Cursor ribbon — a spring chain that trails the pointer.
   Vanilla port of the React `useCanvasCursor` hook, with the physics
   softened and the hue cycling replaced by the brand gradient.

   Departures from the original, all deliberate:
   - No `preventDefault` on move. The source called it on every mousemove
     and touchmove, which kills touch scrolling outright.
   - `blur` stops the loop. The source set `running = true` in both the
     focus and the blur handler, so it never actually paused.
   - Backing store is scaled by DPR, and the canvas spans the full
     viewport rather than `innerWidth - 20`, which left a dead strip.
   - Pointer-driven only: skipped entirely for coarse pointers and for
     reduced-motion, where a trailing ribbon is noise rather than polish.
   ========================================================= */
(function () {
  'use strict';

  var CFG = {
    strands: 11,          /* source used 20 — fewer reads calmer and costs less */

    /* Ribbon length is mostly `nodes`: the chain hands motion down one link
       per frame, so a long chain keeps drawing a path the pointer left long
       ago. Source used 50. Friction and spring set how fast the tail catches
       up and stops — lower friction bleeds velocity sooner, higher spring
       pulls each node onto its leader harder. Together these three are the
       "how long does it linger" dial. */
    nodes: 14,
    spring: 0.38,
    friction: 0.42,
    dampening: 0.18,
    tension: 0.99,

    /* Both ends of the brand gradient. Each strand takes a fixed mix of the
       two by its index, so the ribbon reads as one cyan-to-indigo sweep
       instead of the original's cycling hue. */
    from: [0, 229, 255],
    to:   [99, 102, 241],

    /* The ribbon is driven by pointer speed: parked, it settles to almost
       nothing; moving, it blooms. That is what keeps it from reading as a
       permanent decoration stuck to the cursor. */
    idle: 0.02,
    peak: 0.16,
    fullSpeed: 34,        /* px per frame that counts as "moving fast" */
    ease: 0.075           /* how quickly it wakes and settles */
  };

  /* Each strand is stroked three times off one path: a wide faint halo, a
     mid pass, then a narrow bright core. Summed under `lighter` they read as
     a soft-edged glowing line. This is deliberately not `ctx.filter` or a
     canvas-wide CSS blur — both re-rasterise the whole surface every frame,
     where three extra strokes on an already-built path cost almost nothing. */
  var GLOW = [
    { width: 5.5, alpha: 0.15 },
    { width: 2.6, alpha: 0.33 },
    { width: 1.0, alpha: 1 }
  ];

  var root = document.getElementById('cursorTrail');
  if (!root) return;

  var fine = window.matchMedia('(pointer: fine)').matches;
  var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!fine || still) return;

  var ctx = root.getContext('2d');
  var pointer = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  var previous = { x: pointer.x, y: pointer.y };
  var strands = [];
  var energy = 0;
  var running = false;
  var seeded = false;
  var raf = null;

  function mix(a, b, t) {
    return 'rgba(' + Math.round(a[0] + (b[0] - a[0]) * t) + ',' +
                     Math.round(a[1] + (b[1] - a[1]) * t) + ',' +
                     Math.round(a[2] + (b[2] - a[2]) * t) + ',';
  }

  function Node() { this.x = 0; this.y = 0; this.vx = 0; this.vy = 0; }

  function Strand(index) {
    var t = CFG.strands > 1 ? index / (CFG.strands - 1) : 0;
    /* A little per-strand variance, or every strand traces the same path and
       the ribbon collapses into one thick line. */
    this.spring = CFG.spring * (0.86 + t * 0.28) + Math.random() * 0.008;
    this.friction = CFG.friction + Math.random() * 0.008;
    this.tint = mix(CFG.from, CFG.to, t);
    this.width = 1.25 - t * 0.5;      /* indigo strands ride thinner underneath */
    this.nodes = [];
    for (var i = 0; i < CFG.nodes; i++) {
      var n = new Node();
      n.x = pointer.x; n.y = pointer.y;
      this.nodes.push(n);
    }
  }

  Strand.prototype.update = function () {
    var spring = this.spring;
    var node = this.nodes[0];
    node.vx += (pointer.x - node.x) * spring;
    node.vy += (pointer.y - node.y) * spring;
    for (var i = 0, len = this.nodes.length; i < len; i++) {
      node = this.nodes[i];
      if (i > 0) {
        var lead = this.nodes[i - 1];
        node.vx += (lead.x - node.x) * spring;
        node.vy += (lead.y - node.y) * spring;
        node.vx += lead.vx * CFG.dampening;
        node.vy += lead.vy * CFG.dampening;
      }
      node.vx *= this.friction;
      node.vy *= this.friction;
      node.x += node.vx;
      node.y += node.vy;
      spring *= CFG.tension;
    }
  };

  Strand.prototype.draw = function (alpha) {
    var nodes = this.nodes, a, b, x, y;
    ctx.beginPath();
    ctx.moveTo(nodes[0].x, nodes[0].y);
    var i = 1, last = nodes.length - 2;
    for (; i < last; i++) {
      a = nodes[i]; b = nodes[i + 1];
      x = (a.x + b.x) * 0.5;
      y = (a.y + b.y) * 0.5;
      ctx.quadraticCurveTo(a.x, a.y, x, y);
    }
    a = nodes[i]; b = nodes[i + 1];
    ctx.quadraticCurveTo(a.x, a.y, b.x, b.y);
    /* The path is built once and stroked per glow pass — canvas keeps the
       current path across stroke() calls, so only the rasterising repeats. */
    for (var p = 0; p < GLOW.length; p++) {
      ctx.strokeStyle = this.tint + (alpha * GLOW[p].alpha).toFixed(3) + ')';
      ctx.lineWidth = this.width * GLOW[p].width;
      ctx.stroke();
    }
  };

  function resize() {
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var w = window.innerWidth, h = window.innerHeight;
    root.width = Math.round(w * dpr);
    root.height = Math.round(h * dpr);
    root.style.width = w + 'px';
    root.style.height = h + 'px';
    /* Sizing the canvas resets context state, so the DPR transform has to be
       re-applied here — after which everything below draws in CSS pixels. */
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }

  function frame() {
    var dx = pointer.x - previous.x;
    var dy = pointer.y - previous.y;
    previous.x = pointer.x;
    previous.y = pointer.y;

    var speed = Math.sqrt(dx * dx + dy * dy) / CFG.fullSpeed;
    energy += (Math.min(1, speed) - energy) * CFG.ease;

    var alpha = CFG.idle + (CFG.peak - CFG.idle) * energy;

    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    /* Additive, so crossing strands build light rather than stacking opacity
       into a flat slab. */
    ctx.globalCompositeOperation = 'lighter';

    for (var i = 0; i < strands.length; i++) {
      strands[i].update();
      strands[i].draw(alpha);
    }
    raf = window.requestAnimationFrame(frame);
  }

  function start() {
    if (running || document.hidden) return;
    running = true;
    previous.x = pointer.x;
    previous.y = pointer.y;
    raf = window.requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
    if (raf) { window.cancelAnimationFrame(raf); raf = null; }
  }

  function track(e) {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    if (!seeded) {
      /* Build the strands where the pointer actually is, so the ribbon never
         whips in from a corner on the first move. */
      seeded = true;
      for (var i = 0; i < CFG.strands; i++) strands.push(new Strand(i));
      start();
    }
  }

  document.addEventListener('mousemove', track, { passive: true });
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) stop(); else if (seeded) start();
  });
  window.addEventListener('blur', stop);
  window.addEventListener('focus', function () { if (seeded) start(); });

  resize();
})();
