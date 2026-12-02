(function (global) {
  'use strict';

  var Labyrinth = (global.Labyrinth = global.Labyrinth || {});

  var FRAME_MM = 16;

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  // Rotate a 3D unit vector v by unit quaternion q = [w, x, y, z]
  function rotateVecByQuat(v, q) {
    var qw = q[0], qx = q[1], qy = q[2], qz = q[3];
    var vx = v[0], vy = v[1], vz = v[2];
    var tx = 2 * (qy * vz - qz * vy);
    var ty = 2 * (qz * vx - qx * vz);
    var tz = 2 * (qx * vy - qy * vx);
    return [
      vx + qw * tx + (qy * tz - qz * ty),
      vy + qw * ty + (qz * tx - qx * tz),
      vz + qw * tz + (qx * ty - qy * tx)
    ];
  }

  function BoardRenderer(gameCanvas, gaugeCanvas) {
    this.canvas = gameCanvas;
    this.ctx = gameCanvas.getContext('2d');
    this.gaugeCanvas = gaugeCanvas;
    this.gaugeCtx = gaugeCanvas ? gaugeCanvas.getContext('2d') : null;

    this.dpr = 1;
    this.cssW = 280;
    this.cssH = 420;
    this.scale = 1; // px per mm (CSS px)
    this.boardOffsetX = 0;
    this.boardOffsetY = 0;

    this.staticCache = document.createElement('canvas');
    this.cachedKey = '';

    this.particles = [];
    this.goalRipple = 0;
  }

  BoardRenderer.prototype.resize = function (maxW, maxH) {
    var L = Labyrinth.Levels;
    var totalW = L.BOARD_W + FRAME_MM * 2;
    var totalH = L.BOARD_H + FRAME_MM * 2;
    var aspect = totalW / totalH;

    var w = maxW;
    var h = w / aspect;
    if (h > maxH) {
      h = maxH;
      w = h * aspect;
    }

    w = Math.max(220, Math.floor(w));
    h = Math.max(320, Math.floor(h));

    this.dpr = Math.min(2.5, global.devicePixelRatio || 1);
    this.cssW = w;
    this.cssH = h;
    this.scale = w / totalW;
    this.boardOffsetX = FRAME_MM * this.scale;
    this.boardOffsetY = FRAME_MM * this.scale;

    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);

    if (this.gaugeCanvas) {
      var gSize = 42;
      this.gaugeCanvas.width = Math.round(gSize * this.dpr);
      this.gaugeCanvas.height = Math.round(gSize * this.dpr);
    }

    this.cachedKey = '';
  };

  BoardRenderer.prototype.spawnSparks = function (xM, yM, speed, isBrass) {
    var count = Math.min(8, Math.max(2, Math.floor(speed * 7)));
    var xMm = xM * 1000;
    var yMm = yM * 1000;
    for (var i = 0; i < count; i++) {
      var ang = Math.random() * Math.PI * 2;
      var spd = 12 + Math.random() * 28 * Math.min(1.5, speed);
      this.particles.push({
        x: xMm,
        y: yMm,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 1,
        color: isBrass ? '#f7d983' : '#e8c48d'
      });
    }
  };

  BoardRenderer.prototype.triggerGoalRipple = function () {
    this.goalRipple = 1;
  };

  BoardRenderer.prototype.updateEffects = function (dt) {
    for (var i = this.particles.length - 1; i >= 0; i--) {
      var p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy *= 0.92;
      p.life -= dt * 3.4;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
      }
    }
    if (this.goalRipple > 0) {
      this.goalRipple = Math.max(0, this.goalRipple - dt * 1.4);
    }
  };

  BoardRenderer.prototype._ensureStaticCache = function (level, showGuide, startLabel, goalLabel) {
    var sLbl = startLabel || 'START';
    var gLbl = goalLabel || 'DOEL';
    var key = level.id + '_' + this.canvas.width + '_' + this.canvas.height + '_' + (showGuide ? '1' : '0') + '_' + sLbl + '_' + gLbl;
    if (this.cachedKey === key) return;
    this.cachedKey = key;

    this.staticCache.width = this.canvas.width;
    this.staticCache.height = this.canvas.height;
    var c = this.staticCache.getContext('2d');
    c.save();
    c.scale(this.dpr, this.dpr);

    var L = Labyrinth.Levels;
    var s = this.scale;
    var fw = (L.BOARD_W + FRAME_MM * 2) * s;
    var fh = (L.BOARD_H + FRAME_MM * 2) * s;
    var bx = this.boardOffsetX;
    var by = this.boardOffsetY;
    var bw = L.BOARD_W * s;
    var bh = L.BOARD_H * s;

    // 1. Dark walnut outer frame
    var frameGrad = c.createLinearGradient(0, 0, fw, fh);
    frameGrad.addColorStop(0, '#4c2f1d');
    frameGrad.addColorStop(0.5, '#372013');
    frameGrad.addColorStop(1, '#26150c');
    c.fillStyle = frameGrad;
    c.fillRect(0, 0, fw, fh);

    // Subtle walnut grain lines on frame
    c.strokeStyle = 'rgba(20, 10, 5, 0.22)';
    c.lineWidth = 1;
    for (var fy = 2; fy < fh; fy += 4.5) {
      c.beginPath();
      c.moveTo(0, fy);
      c.lineTo(fw, fy + Math.sin(fy * 0.08) * 1.4);
      c.stroke();
    }

    // Mitered corner seams
    c.strokeStyle = 'rgba(18, 9, 4, 0.55)';
    c.lineWidth = 1.2;
    c.beginPath();
    c.moveTo(0, 0); c.lineTo(bx, by);
    c.moveTo(fw, 0); c.lineTo(bx + bw, by);
    c.moveTo(0, fh); c.lineTo(bx, by + bh);
    c.moveTo(fw, fh); c.lineTo(bx + bw, by + bh);
    c.stroke();

    // 4 Corner brass rivets
    var rivetOffset = FRAME_MM * 0.5 * s;
    var rivets = [
      [rivetOffset, rivetOffset],
      [fw - rivetOffset, rivetOffset],
      [rivetOffset, fh - rivetOffset],
      [fw - rivetOffset, fh - rivetOffset]
    ];
    for (var r = 0; r < rivets.length; r++) {
      var rx = rivets[r][0], ry = rivets[r][1], rr = 3.2 * (s / 1.3);
      var rg = c.createRadialGradient(rx - rr * 0.3, ry - rr * 0.3, rr * 0.1, rx, ry, rr);
      rg.addColorStop(0, '#f4d993');
      rg.addColorStop(0.65, '#c6943d');
      rg.addColorStop(1, '#6f4e19');
      c.fillStyle = rg;
      c.beginPath();
      c.arc(rx, ry, Math.max(2.5, rr), 0, Math.PI * 2);
      c.fill();
    }

    // 2. Scandinavian birch playfield
    c.save();
    c.beginPath();
    c.rect(bx, by, bw, bh);
    c.clip();

    var woodGrad = c.createLinearGradient(bx, by, bx + bw, by + bh);
    woodGrad.addColorStop(0, '#eccfa4');
    woodGrad.addColorStop(0.45, '#e2be89');
    woodGrad.addColorStop(1, '#d7ad73');
    c.fillStyle = woodGrad;
    c.fillRect(bx, by, bw, bh);

    // Organic birch grain waves
    for (var gx = 0; gx < bw; gx += 3.2) {
      var alpha = 0.035 + 0.025 * Math.sin(gx * 0.17);
      c.strokeStyle = 'rgba(130, 82, 34, ' + alpha.toFixed(3) + ')';
      c.lineWidth = 1.1;
      c.beginPath();
      for (var gy = 0; gy <= bh; gy += 18) {
        var wave = Math.sin(gy * 0.025 + gx * 0.09) * 2.2;
        if (gy === 0) c.moveTo(bx + gx + wave, by + gy);
        else c.lineTo(bx + gx + wave, by + gy);
      }
      c.stroke();
    }

    // Inner frame rabbet ambient occlusion
    var aoTop = c.createLinearGradient(0, by, 0, by + 12);
    aoTop.addColorStop(0, 'rgba(26, 13, 6, 0.45)');
    aoTop.addColorStop(1, 'rgba(26, 13, 6, 0)');
    c.fillStyle = aoTop;
    c.fillRect(bx, by, bw, 12);

    var aoLeft = c.createLinearGradient(bx, 0, bx + 10, 0);
    aoLeft.addColorStop(0, 'rgba(26, 13, 6, 0.35)');
    aoLeft.addColorStop(1, 'rgba(26, 13, 6, 0)');
    c.fillStyle = aoLeft;
    c.fillRect(bx, by, 10, bh);

    // 3. Silk-screened dashed guide path
    if (showGuide && level.guidePath && level.guidePath.length > 1) {
      c.save();
      c.strokeStyle = 'rgba(116, 68, 30, 0.42)';
      c.lineWidth = Math.max(1.5, 2.1 * s);
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.setLineDash([5 * s, 5 * s]);
      c.beginPath();
      for (var p = 0; p < level.guidePath.length; p++) {
        var pt = level.guidePath[p];
        if (p === 0) c.moveTo(bx + pt.x * s, by + pt.y * s);
        else c.lineTo(bx + pt.x * s, by + pt.y * s);
      }
      c.stroke();
      c.restore();
    }

    // 4. Start engraved ring
    var sx = bx + level.start.x * s;
    var sy = by + level.start.y * s;
    c.strokeStyle = 'rgba(110, 62, 26, 0.48)';
    c.lineWidth = 1.6 * s;
    c.beginPath();
    c.arc(sx, sy, 11.5 * s, 0, Math.PI * 2);
    c.stroke();
    c.fillStyle = 'rgba(110, 62, 26, 0.55)';
    c.font = 'bold ' + Math.max(7, Math.round(5.8 * s)) + 'px sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(sLbl, sx, sy + 16 * s);

    // 5. Countersunk beveled wooden holes
    for (var i = 0; i < level.holes.length; i++) {
      var hole = level.holes[i];
      var hx = bx + hole.x * s;
      var hy = by + hole.y * s;
      var hr = (hole.r || L.HOLE_R) * s;

      // Outer chamfer lip
      var lipGrad = c.createRadialGradient(hx - hr * 0.25, hy - hr * 0.25, hr * 0.65, hx, hy, hr * 1.24);
      lipGrad.addColorStop(0, '#5a351b');
      lipGrad.addColorStop(0.65, '#b8834b');
      lipGrad.addColorStop(1, 'rgba(226, 190, 137, 0)');
      c.fillStyle = lipGrad;
      c.beginPath();
      c.arc(hx, hy, hr * 1.24, 0, Math.PI * 2);
      c.fill();

      // Deep hole pit
      var pitGrad = c.createRadialGradient(hx - hr * 0.2, hy - hr * 0.2, hr * 0.1, hx, hy, hr);
      pitGrad.addColorStop(0, '#070403');
      pitGrad.addColorStop(0.75, '#120a06');
      pitGrad.addColorStop(1, '#2d1a0e');
      c.fillStyle = pitGrad;
      c.beginPath();
      c.arc(hx, hy, hr, 0, Math.PI * 2);
      c.fill();

      // Subtle inner rim highlight crescent
      c.strokeStyle = 'rgba(255, 224, 178, 0.25)';
      c.lineWidth = 1.1;
      c.beginPath();
      c.arc(hx, hy, hr * 0.98, Math.PI * 0.15, Math.PI * 0.65);
      c.stroke();
    }

    // 6. Inlaid Brass Goal Pocket
    var gxPos = bx + level.goal.x * s;
    var gyPos = by + level.goal.y * s;
    var gr = L.GOAL_R * s;

    var brassRing = c.createLinearGradient(gxPos - gr, gyPos - gr, gxPos + gr, gyPos + gr);
    brassRing.addColorStop(0, '#f3d485');
    brassRing.addColorStop(0.5, '#c48d33');
    brassRing.addColorStop(1, '#7a5216');
    c.fillStyle = brassRing;
    c.beginPath();
    c.arc(gxPos, gyPos, gr * 1.28, 0, Math.PI * 2);
    c.fill();

    var feltGrad = c.createRadialGradient(gxPos - gr * 0.2, gyPos - gr * 0.2, gr * 0.1, gxPos, gyPos, gr);
    feltGrad.addColorStop(0, '#277450');
    feltGrad.addColorStop(0.7, '#14442e');
    feltGrad.addColorStop(1, '#092417');
    c.fillStyle = feltGrad;
    c.beginPath();
    c.arc(gxPos, gyPos, gr, 0, Math.PI * 2);
    c.fill();

    c.fillStyle = 'rgba(24, 96, 62, 0.72)';
    c.font = 'bold ' + Math.max(7, Math.round(5.8 * s)) + 'px sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(gLbl, gxPos, gyPos - gr * 1.65);

    // 7. Static wall base AO
    c.lineCap = 'round';
    for (var k = 0; k < level.walls.length; k++) {
      var seg = level.walls[k];
      var th = (seg.thickness || L.WALL_THICKNESS) * s;
      c.strokeStyle = 'rgba(42, 22, 10, 0.22)';
      c.lineWidth = th + 4 * s;
      c.beginPath();
      c.moveTo(bx + seg.x1 * s, by + seg.y1 * s);
      c.lineTo(bx + seg.x2 * s, by + seg.y2 * s);
      c.stroke();
    }

    c.restore(); // end playfield clip
    c.restore(); // end dpr scale
  };

  BoardRenderer.prototype.render = function (physics, forces, options) {
    var level = physics.level;
    var showGuide = options && options.showGuide !== undefined ? options.showGuide : true;
    var startLabel = (options && options.startLabel) || 'START';
    var goalLabel = (options && options.goalLabel) || 'DOEL';
    this._ensureStaticCache(level, showGuide, startLabel, goalLabel);

    var ctx = this.ctx;
    var s = this.scale;
    var bx = this.boardOffsetX;
    var by = this.boardOffsetY;
    var L = Labyrinth.Levels;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.staticCache, 0, 0);
    ctx.scale(this.dpr, this.dpr);

    // Subtle tilt-shifted drop shadow offset
    var shX = clamp(Math.sin(forces.tiltX || 0) * 5.5 + 1.8, -5, 6) * s;
    var shY = clamp(Math.sin(forces.tiltY || 0) * 5.5 + 2.4, -5, 6) * s;

    // Playfield clip for dynamic shadows & walls
    ctx.save();
    ctx.beginPath();
    ctx.rect(bx, by, L.BOARD_W * s, L.BOARD_H * s);
    ctx.clip();

    // Dynamic wall shadows + raised maple planks
    ctx.lineCap = 'round';
    for (var i = 0; i < level.walls.length; i++) {
      var seg = level.walls[i];
      var x1 = bx + seg.x1 * s;
      var y1 = by + seg.y1 * s;
      var x2 = bx + seg.x2 * s;
      var y2 = by + seg.y2 * s;
      var th = (seg.thickness || L.WALL_THICKNESS) * s;

      // Tilt-shifted shadow
      ctx.strokeStyle = 'rgba(28, 14, 6, 0.34)';
      ctx.lineWidth = th;
      ctx.beginPath();
      ctx.moveTo(x1 + shX, y1 + shY);
      ctx.lineTo(x2 + shX, y2 + shY);
      ctx.stroke();

      // Side bevel / thickness base
      ctx.strokeStyle = '#6f4220';
      ctx.lineWidth = th;
      ctx.beginPath();
      ctx.moveTo(x1, y1 + 1.4 * s);
      ctx.lineTo(x2, y2 + 1.4 * s);
      ctx.stroke();

      // Main maple plank body
      ctx.strokeStyle = '#9a6337';
      ctx.lineWidth = th * 0.92;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      // Top highlight ridge
      ctx.strokeStyle = 'rgba(246, 212, 162, 0.34)';
      ctx.lineWidth = th * 0.38;
      ctx.beginPath();
      ctx.moveTo(x1, y1 - 0.6 * s);
      ctx.lineTo(x2, y2 - 0.6 * s);
      ctx.stroke();
    }

    // Brass bumper pins
    var bumpers = level.bumpers || [];
    for (var b = 0; b < bumpers.length; b++) {
      var bmp = bumpers[b];
      var px = bx + bmp.x * s;
      var py = by + bmp.y * s;
      var pr = bmp.r * s;

      // Shadow
      ctx.fillStyle = 'rgba(24, 12, 5, 0.36)';
      ctx.beginPath();
      ctx.arc(px + shX * 0.8, py + shY * 0.8, pr, 0, Math.PI * 2);
      ctx.fill();

      // Brass body
      var bg = ctx.createRadialGradient(px - pr * 0.32, py - pr * 0.32, pr * 0.1, px, py, pr);
      bg.addColorStop(0, '#fff0bc');
      bg.addColorStop(0.45, '#d4a146');
      bg.addColorStop(1, '#714c15');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Goal victory ripple
    if (this.goalRipple > 0) {
      var gRx = bx + level.goal.x * s;
      var gRy = by + level.goal.y * s;
      var rippleR = (L.GOAL_R + (1 - this.goalRipple) * 26) * s;
      ctx.strokeStyle = 'rgba(212, 168, 83, ' + (this.goalRipple * 0.8).toFixed(3) + ')';
      ctx.lineWidth = 2.5 * s;
      ctx.beginPath();
      ctx.arc(gRx, gRy, rippleR, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Chrome Steel Marble
    this._renderMarble(ctx, physics, shX, shY, s, bx, by);

    // Impact micro-sparks
    for (var p = 0; p < this.particles.length; p++) {
      var pt = this.particles[p];
      ctx.globalAlpha = clamp(pt.life, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(bx + pt.x * s, by + pt.y * s, 1.5 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.restore();
    ctx.restore();

    this._renderGauge(forces);
  };

  BoardRenderer.prototype._renderMarble = function (ctx, physics, shX, shY, s, bx, by) {
    var m = physics.marble;
    if (!m) return;

    var mx = bx + (m.x * 1000) * s;
    var my = by + (m.y * 1000) * s;
    var mr = (physics.marbleR * 1000) * s;
    var zMm = m.z * 1000;

    // Apparent scale shrinks as the marble drops into a hole, grows when jumping
    var depthScale = clamp(1 + zMm * 0.025, 0.42, 1.3);
    var drawR = mr * depthScale;

    ctx.save();

    // Clip inside hole mouth if falling or captured in goal
    if ((m.state === 'falling' || m.state === 'goal') && m.captureHole) {
      var chx = bx + (m.captureHole.x * 1000) * s;
      var chy = by + (m.captureHole.y * 1000) * s;
      var chr = (m.captureHole.r * 1000) * s;
      ctx.beginPath();
      ctx.arc(chx, chy, chr, 0, Math.PI * 2);
      ctx.clip();
    }

    // Ground shadow
    if (m.state === 'rolling') {
      var shadowScale = clamp(1 - zMm * 0.04, 0.72, 1.05);
      var hopOffset = Math.max(0, zMm) * s * 0.9;
      ctx.fillStyle = 'rgba(18, 8, 3, ' + clamp(0.42 - zMm * 0.03, 0.15, 0.55).toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(mx + shX * 0.75 + hopOffset, my + shY * 0.75 + hopOffset, drawR * shadowScale * 1.02, 0, Math.PI * 2);
      ctx.fill();
    }

    // Chrome sphere base
    var grad = ctx.createRadialGradient(
      mx - drawR * 0.34,
      my - drawR * 0.34,
      drawR * 0.08,
      mx,
      my,
      drawR
    );
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.28, '#dce2ea');
    grad.addColorStop(0.68, '#7e8896');
    grad.addColorStop(0.9, '#39414d');
    grad.addColorStop(1, '#1c2128');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(mx, my, drawR, 0, Math.PI * 2);
    ctx.fill();

    // Warm wood bounce reflection on bottom edge
    ctx.fillStyle = 'rgba(218, 164, 96, 0.22)';
    ctx.beginPath();
    ctx.arc(mx, my + drawR * 0.35, drawR * 0.55, 0, Math.PI);
    ctx.fill();

    // 3D quaternion-rotated micro-glints so rolling is visibly tactile
    var markers = [
      [0.45, 0.35, 0.82],
      [-0.55, -0.25, 0.79],
      [0.15, -0.68, 0.72]
    ];
    for (var i = 0; i < markers.length; i++) {
      var rv = rotateVecByQuat(markers[i], m.quat);
      if (rv[2] > 0.12) {
        var gx = mx + rv[0] * drawR * 0.72;
        var gy = my + rv[1] * drawR * 0.72;
        ctx.fillStyle = 'rgba(255, 255, 255, ' + (0.28 * rv[2]).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(gx, gy, drawR * (0.1 + 0.06 * rv[2]), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Crisp top-left specular highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
    ctx.beginPath();
    ctx.ellipse(mx - drawR * 0.34, my - drawR * 0.34, drawR * 0.22, drawR * 0.13, -Math.PI / 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  };

  BoardRenderer.prototype._renderGauge = function (forces) {
    if (!this.gaugeCtx) return;
    var g = this.gaugeCtx;
    var size = 42;
    var cx = size / 2;
    var cy = size / 2;
    var r = 18;

    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.gaugeCanvas.width, this.gaugeCanvas.height);
    g.scale(this.dpr, this.dpr);

    // Outer brass bezel
    g.fillStyle = '#180e08';
    g.strokeStyle = 'rgba(212, 168, 83, 0.55)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fill();
    g.stroke();

    // Crosshair & inner ring
    g.strokeStyle = 'rgba(212, 168, 83, 0.2)';
    g.lineWidth = 1;
    g.beginPath();
    g.arc(cx, cy, r * 0.45, 0, Math.PI * 2);
    g.moveTo(cx - r + 2, cy); g.lineTo(cx + r - 2, cy);
    g.moveTo(cx, cy - r + 2); g.lineTo(cx, cy + r - 2);
    g.stroke();

    // Gravity tilt vector (gold)
    var gNormX = clamp((forces.gx || 0) / 7.5, -1, 1);
    var gNormY = clamp((forces.gy || 0) / 7.5, -1, 1);
    var gxPt = cx + gNormX * (r - 4);
    var gyPt = cy + gNormY * (r - 4);

    g.strokeStyle = '#d4a853';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(gxPt, gyPt);
    g.stroke();

    g.fillStyle = '#f2cb77';
    g.beginPath();
    g.arc(gxPt, gyPt, 2.8, 0, Math.PI * 2);
    g.fill();

    // Linear inertia vector (coral)
    var ix = -(forces.ax || 0);
    var iy = -(forces.ay || 0);
    var iMag = Math.hypot(ix, iy);
    if (iMag > 0.35) {
      var iNormX = clamp(ix / 12, -1, 1);
      var iNormY = clamp(iy / 12, -1, 1);
      g.strokeStyle = '#e77c5a';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(cx, cy);
      g.lineTo(cx + iNormX * (r - 3), cy + iNormY * (r - 3));
      g.stroke();
    }

    g.restore();
  };

  Labyrinth.Renderer = {
    Board: BoardRenderer
  };
})(window);
