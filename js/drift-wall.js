/* =========================================================
   Drift wall — columns of tiles drifting on a tilted 3D plane.
   Vanilla port of the React Bits <DriftWall /> component, keeping its
   DOM shape and CSS contract so the upstream styles apply unchanged.
   ========================================================= */
(function () {
  'use strict';

  var SHOTS = [
    ['gallery-01.jpg', 'Gameplay on the main monitor'],
    ['gallery-02.jpg', 'Streamer on camera'],
    ['gallery-03.jpg', 'Mic and headphones'],
    ['gallery-04.jpg', 'Lit battlestation'],
    ['gallery-05.jpg', 'Live dashboard and chat'],
    ['gallery-06.jpg', 'OBS scene setup'],
    ['gallery-07.jpg', 'Twitch chat running'],
    ['gallery-08.jpg', 'Multi-monitor stream rig'],
    ['gallery-09.jpg', 'Phone stream to desktop']
  ];

  /* Four columns of three want twelve tiles out of nine shots, so three of
     them do double duty. Naming which ones puts the repeat on the dark, busy
     UI frames, where a second look reads as more of the same stream. The two
     frames with a face in them and the bright purple chat are all left to
     appear exactly once — seen twice, any of those three reads as a mistake
     rather than as more footage. */
  var REPEATS = ['gallery-08.jpg', 'gallery-06.jpg', 'gallery-07.jpg'];

  var ITEMS = SHOTS.concat(REPEATS.map(function (file) {
    var shot = SHOTS.filter(function (s) { return s[0] === file; })[0];
    if (!shot) throw new Error('drift wall: repeat names no such shot — ' + file);
    return shot;
  })).map(function (shot) {
    return { image: 'assets/gallery/' + shot[0], title: shot[1] };
  });

  /* A column shorter than this repeats itself inside the visible slice. */
  var MIN_PER_COL = 3;

  function holdsImage(col, item) {
    for (var i = 0; i < col.length; i++) {
      if (col[i].image === item.image) return true;
    }
    return false;
  }

  /* Deal the deck round-robin into columns, wrapping only if it is shorter
     than the wall. The scan skips any image the column already holds — which
     is why the deck's deliberate repeats land in *different* columns rather
     than stacking inside one, and why a shot can never sit twice in the same
     drifting track. */
  function dealColumns(items, columns) {
    var perCol = Math.max(MIN_PER_COL, Math.ceil(items.length / columns));
    var cols = [];
    for (var c = 0; c < columns; c++) cols.push([]);
    for (var i = 0; i < perCol * columns; i++) {
      var col = cols[i % columns], n = 0;
      while (n < items.length && holdsImage(col, items[(i + n) % items.length])) n++;
      col.push(items[(i + n) % items.length]);
    }
    return cols;
  }

  var CFG = {
    columns: 4,
    tileWidth: 200, tileHeight: 132, gap: 18, radius: 14,
    tilt: 16, turn: -14, roll: 0, perspective: 1200, depth: 120,
    speed: 42, direction: 'up', variance: 0.45, parallax: 0.6,
    pauseOnHover: false, lift: 64, fade: 0.6, dim: 0.82,
    grayscale: false, overlayColor: '#060010'
  };

  /* Golden-ratio walk, so per-column speeds look scattered but stay stable. */
  function columnFactor(index, variance) {
    var pseudo = ((index * 0.6180339887 + 0.35) % 1) * 2 - 1;
    return 1 + variance * pseudo;
  }

  /* Upstream ships fixed pixel tiles. This site is fluid, so the tile box is
     scaled to the viewport here and still handed to CSS as plain px — the
     stylesheet does arithmetic on these vars, and a clamp()/calc() value
     would leave `height: calc(var(--dw-tile-h) + var(--dw-gap))` unresolved. */
  function tileBox() {
    var span = window.innerWidth / (CFG.columns * 0.92);   // columns overflow the frame slightly
    var w = Math.round(Math.min(430, Math.max(190, span)));
    return { w: w, h: Math.round(w * (CFG.tileHeight / CFG.tileWidth)) };
  }

  function build(root) {
    var plane = root.querySelector('[data-drift-plane]');
    var motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    var raf = null;

    function mount() {
      if (raf) { cancelAnimationFrame(raf); raf = null; }
      plane.innerHTML = '';

      var box = tileBox();
      root.style.setProperty('--dw-tile-w', box.w + 'px');
      root.style.setProperty('--dw-tile-h', box.h + 'px');
      root.style.setProperty('--dw-gap', CFG.gap + 'px');
      root.style.setProperty('--dw-radius', CFG.radius + 'px');
      root.style.setProperty('--dw-perspective', CFG.perspective + 'px');
      root.style.setProperty('--dw-lift', CFG.lift + 'px');
      root.style.setProperty('--dw-dim', CFG.dim);
      root.style.setProperty('--dw-gray', CFG.grayscale ? 1 : 0);
      root.style.setProperty('--dw-overlay', CFG.overlayColor);
      root.style.setProperty('--dw-edge', Math.max(0, (1 - CFG.fade) * 100) + '%');

      var cols = dealColumns(ITEMS, CFG.columns);

      var unit = box.h + CFG.gap;
      var containerHeight = root.clientHeight || 600;
      var tracks = [], meta = [], offsets = [], velocities = [];

      cols.forEach(function (col, c) {
        var copyHeight = Math.max(unit, col.length * unit);
        var copies = Math.max(2, Math.ceil((containerHeight * 1.6) / copyHeight) + 1);
        meta.push({ copyHeight: copyHeight, copies: copies });
        offsets.push(copyHeight * ((c * 0.37) % 1));
        velocities.push(0);

        var colEl = document.createElement('div');
        colEl.className = 'drift-wall__col';
        var track = document.createElement('div');
        track.className = 'drift-wall__track';

        for (var k = 0; k < copies; k++) {
          col.forEach(function (item, itemIndex) {
            var tile = document.createElement('div');
            tile.className = 'drift-wall__tile';
            tile.tabIndex = 0;
            tile.setAttribute('role', 'button');
            tile.setAttribute('aria-label', item.title);
            tile.dataset.col = c;
            tile.dataset.tileId = c + '-' + k + '-' + itemIndex;
            tile.innerHTML =
              '<span class="drift-wall__inner">' +
                '<img src="' + item.image + '" alt="" loading="lazy" decoding="async" draggable="false">' +
                '<span class="drift-wall__overlay" aria-hidden="true"></span>' +
              '</span>';
            track.appendChild(tile);
          });
        }
        colEl.appendChild(track);
        plane.appendChild(colEl);
        tracks.push(track);
      });

      var pointer = { x: 0, y: 0 }, damped = { x: 0, y: 0 };
      var hoveredCol = -1, wallHovered = false, activeId = null, activeEl = null, last = null;

      function applyPlane(px, py) {
        plane.style.transform =
          'translate(-50%, -50%) scale(1.18) ' +
          'rotateX(' + (CFG.tilt + py) + 'deg) rotateY(' + (CFG.turn + px) + 'deg) rotateZ(' + CFG.roll + 'deg) ' +
          'translateZ(' + -CFG.depth + 'px)';
      }
      applyPlane(0, 0);

      var dirSign = CFG.direction === 'up' ? 1 : -1;
      var baseVel = cols.map(function (_, c) {
        var altSign = c % 2 === 0 ? 1 : -1;
        return CFG.speed * columnFactor(c, CFG.variance) * dirSign * altSign;
      });

      function frame(ts) {
        if (last === null) last = ts;
        var dt = Math.min(0.05, Math.max(0, ts - last) / 1000);
        last = ts;

        var maxTilt = CFG.parallax * 8;
        var damp = 1 - Math.exp(-dt / 0.12);
        damped.x += (pointer.x * maxTilt - damped.x) * damp;
        damped.y += (-pointer.y * maxTilt - damped.y) * damp;
        applyPlane(damped.x, damped.y);

        if (!motionQuery.matches) {
          for (var c = 0; c < tracks.length; c++) {
            var m = meta[c];
            var paused = wallHovered && CFG.pauseOnHover;
            var target = (paused || hoveredCol === c) ? 0 : baseVel[c];
            var ease = 1 - Math.exp(-dt / (target === 0 ? 0.16 : 0.28));
            velocities[c] += (target - velocities[c]) * ease;
            var next = offsets[c] + velocities[c] * dt;
            offsets[c] = ((next % m.copyHeight) + m.copyHeight) % m.copyHeight;
            tracks[c].style.transform = 'translate3d(0,' + -offsets[c] + 'px,0)';
          }
        }
        raf = requestAnimationFrame(frame);
      }
      raf = requestAnimationFrame(frame);

      function release() {
        hoveredCol = -1; activeId = null;
        if (activeEl) activeEl.classList.remove('is-active');
        activeEl = null;
      }

      root.onpointerenter = function () { wallHovered = true; };
      root.onpointerleave = function () {
        wallHovered = false; pointer.x = 0; pointer.y = 0; release();
      };
      /* Tiles slide under a still cursor, so hit-testing beats mouseover. */
      root.onpointermove = function (e) {
        var rect = root.getBoundingClientRect();
        if (CFG.parallax > 0 && !motionQuery.matches) {
          pointer.x = (e.clientX - rect.left) / rect.width - 0.5;
          pointer.y = (e.clientY - rect.top) / rect.height - 0.5;
        }
        var hit = document.elementFromPoint(e.clientX, e.clientY);
        var tile = hit && hit.closest ? hit.closest('[data-tile-id]') : null;
        if (!tile || tile.dataset.tileId === activeId) return;
        if (activeEl) activeEl.classList.remove('is-active');
        activeEl = tile;
        activeId = tile.dataset.tileId;
        hoveredCol = Number(tile.dataset.col);
        tile.classList.add('is-active');
      };
    }

    mount();

    var t = null, lastW = window.innerWidth;
    window.addEventListener('resize', function () {
      if (window.innerWidth === lastW) return;   // ignore iOS toolbar height changes
      lastW = window.innerWidth;
      clearTimeout(t);
      t = setTimeout(mount, 200);
    });
  }

  document.querySelectorAll('[data-drift-wall]').forEach(build);
})();
