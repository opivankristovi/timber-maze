(function (global) {
  'use strict';

  var Labyrinth = (global.Labyrinth = global.Labyrinth || {});

  var MM_TO_M = 0.001;
  var FIXED_DT = 1 / 240;
  var MAX_FRAME_DT = 0.05;
  var GRAVITY = 9.81;
  var ROLLING_FACTOR = 5 / 7; // Solid uniform sphere: a_cm = (5/7) * a_drive
  var MU_ROLL = 0.012;
  var MU_STATIC = 0.018;
  var VISCOUS_DRAG = 0.18;
  var WALL_RESTITUTION = 0.36;
  var MAX_INERTIA = 25;
  var JUMP_THRESHOLD = 13;
  var JUMP_GAIN = 0.03;
  var MAX_JUMP_VZ = 0.38;
  var LAND_RESTITUTION = 0.42;
  var LAND_SETTLE_VZ = 0.05;

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function quatIdentity() {
    return [1, 0, 0, 0];
  }

  // Multiply two unit quaternions: a * b
  function quatMul(a, b) {
    return [
      a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
      a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
      a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
      a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]
    ];
  }

  function quatNormalize(q) {
    var len = Math.hypot(q[0], q[1], q[2], q[3]);
    if (len < 1e-12) return [1, 0, 0, 0];
    var inv = 1 / len;
    return [q[0] * inv, q[1] * inv, q[2] * inv, q[3] * inv];
  }

  function closestPointOnSegment(px, py, x1, y1, x2, y2) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    var lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-12) return { x: x1, y: y1 };
    var t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
    return {
      x: x1 + t * dx,
      y: y1 + t * dy
    };
  }

  function PhysicsEngine() {
    this.level = null;
    this.boardW = 0.28;
    this.boardH = 0.42;
    this.marbleR = 0.0085;
    this.wallsM = [];
    this.bumpersM = [];
    this.holesM = [];
    this.goalM = { x: 0.24, y: 0.38, r: 0.0118 };
    this.accumulator = 0;
    this.marble = null;
    this.rimSavedIds = {};
    this.reset(Labyrinth.Levels.get(0));
  }

  PhysicsEngine.prototype.reset = function (level) {
    this.level = level;
    var L = Labyrinth.Levels;
    this.boardW = L.BOARD_W * MM_TO_M;
    this.boardH = L.BOARD_H * MM_TO_M;
    this.marbleR = L.MARBLE_R * MM_TO_M;

    this.wallsM = level.walls.map(function (seg) {
      return {
        x1: seg.x1 * MM_TO_M,
        y1: seg.y1 * MM_TO_M,
        x2: seg.x2 * MM_TO_M,
        y2: seg.y2 * MM_TO_M,
        halfT: (seg.thickness || L.WALL_THICKNESS) * 0.5 * MM_TO_M
      };
    });

    this.bumpersM = (level.bumpers || []).map(function (bmp) {
      return {
        x: bmp.x * MM_TO_M,
        y: bmp.y * MM_TO_M,
        r: bmp.r * MM_TO_M,
        restitution: bmp.restitution || 0.68
      };
    });

    this.holesM = level.holes.map(function (hole, idx) {
      return {
        id: idx,
        x: hole.x * MM_TO_M,
        y: hole.y * MM_TO_M,
        r: (hole.r || L.HOLE_R) * MM_TO_M
      };
    });

    this.goalM = {
      x: level.goal.x * MM_TO_M,
      y: level.goal.y * MM_TO_M,
      r: L.GOAL_R * MM_TO_M
    };

    this.spawnAtStart();
  };

  PhysicsEngine.prototype.spawnAtStart = function () {
    this.accumulator = 0;
    this.rimSavedIds = {};
    this.marble = {
      x: this.level.start.x * MM_TO_M,
      y: this.level.start.y * MM_TO_M,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      quat: quatIdentity(),
      state: 'rolling', // 'rolling' | 'falling' | 'goal'
      captureHole: null,
      captureTimer: 0,
      jumpCooldown: 0
    };
  };

  PhysicsEngine.prototype.step = function (frameDt, inputForces, options) {
    var events = [];
    if (!this.marble) return events;

    var dt = clamp(frameDt, 0, MAX_FRAME_DT);
    this.accumulator += dt;

    var opts = options || {};
    var sensitivity = opts.sensitivity !== undefined ? opts.sensitivity : 1.0;
    var enableInertia = opts.enableInertia !== undefined ? opts.enableInertia : true;
    var enableRotation = opts.enableRotation !== undefined ? opts.enableRotation : true;
    var enableJump = opts.enableJump !== undefined ? opts.enableJump : true;

    while (this.accumulator >= FIXED_DT) {
      this._substep(FIXED_DT, inputForces, sensitivity, enableInertia, enableRotation, enableJump, events);
      this.accumulator -= FIXED_DT;
    }

    return events;
  };

  PhysicsEngine.prototype._substep = function (dt, forces, sensitivity, enableInertia, enableRotation, enableJump, events) {
    var m = this.marble;
    var R = this.marbleR;

    if (m.state === 'falling' || m.state === 'goal') {
      m.captureTimer += dt;
      var hole = m.captureHole;
      if (hole) {
        var dxH = hole.x - m.x;
        var dyH = hole.y - m.y;
        m.vx = m.vx * 0.92 + dxH * 18 * dt;
        m.vy = m.vy * 0.92 + dyH * 18 * dt;
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        // Constrain inside the hole mouth
        var maxOffset = Math.max(0.001, hole.r - R * 0.45);
        var distH = Math.hypot(m.x - hole.x, m.y - hole.y);
        if (distH > maxOffset) {
          var s = maxOffset / distH;
          m.x = hole.x + (m.x - hole.x) * s;
          m.y = hole.y + (m.y - hole.y) * s;
          m.vx *= 0.4;
          m.vy *= 0.4;
        }
      }
      m.vz -= GRAVITY * 1.35 * dt;
      m.z += m.vz * dt;
      this._rollQuaternion(m.vx * dt, m.vy * dt);

      if (m.captureTimer >= 0.56) {
        events.push({ type: m.state === 'goal' ? 'goal_complete' : 'fall_complete' });
      }
      return;
    }

    // 1. Gravity from board inclination
    var gx = (forces.gx || 0) * sensitivity;
    var gy = (forces.gy || 0) * sensitivity;
    var gz = forces.gz !== undefined ? forces.gz : GRAVITY;

    // 2. Linear phone movement inertia (-a_phone)
    var ix = 0;
    var iy = 0;
    var azPhone = 0;
    if (enableInertia) {
      ix = clamp(-(forces.ax || 0), -MAX_INERTIA, MAX_INERTIA);
      iy = clamp(-(forces.ay || 0), -MAX_INERTIA, MAX_INERTIA);
      azPhone = clamp(forces.az || 0, -MAX_INERTIA, MAX_INERTIA);
    }

    // 3. Rotational frame forces from phone yaw rate omega_z
    var rx = 0;
    var ry = 0;
    if (enableRotation && forces.omegaZ) {
      var wz = clamp(forces.omegaZ, -12, 12);
      var cx = this.boardW * 0.5;
      var cy = this.boardH * 0.5;
      // Centrifugal: wz^2 * (p - c), Coriolis: 2 * wz * (vy, -vx)
      rx = wz * wz * (m.x - cx) + 2 * wz * m.vy;
      ry = wz * wz * (m.y - cy) - 2 * wz * m.vx;
    }

    // Total planar drive acceleration
    var driveX = gx + ix + rx;
    var driveY = gy + iy + ry;

    // Solid-sphere rolling-without-slipping factor (5/7)
    var ax = ROLLING_FACTOR * driveX;
    var ay = ROLLING_FACTOR * driveY;

    // 4. 3D Hole-Rim Gravity Well & Drop Detection (skipped while airborne)
    m.jumpCooldown = Math.max(0, (m.jumpCooldown || 0) - dt);
    var minDip = 0;
    var insideAnyTrap = false;
    var isAirborne = m.z > 0.0005;

    if (!isAirborne) {
      for (var i = 0; i < this.holesM.length; i++) {
        var hole = this.holesM[i];
        var dx = hole.x - m.x;
        var dy = hole.y - m.y;
        var d = Math.hypot(dx, dy);

        if (d < hole.r) {
          insideAnyTrap = true;
          var u = hole.r - d;
          var underRoot = Math.max(0, R * R - u * u);
          var dip = R - Math.sqrt(underRoot);
          if (-dip < minDip) minDip = -dip;

          if (d < hole.r - 0.48 * R || u >= 0.72 * R) {
            m.state = 'falling';
            m.captureHole = hole;
            m.captureTimer = 0;
            m.vz = -0.06;
            events.push({ type: 'hole_drop', hole: hole });
            return;
          }

          if (d < hole.r * 0.92) {
            this.rimSavedIds[hole.id] = true;
          }

          if (d > 1e-6) {
            var slopeDen = Math.max(0.002, Math.sqrt(underRoot));
            var aRim = clamp(ROLLING_FACTOR * GRAVITY * (u / slopeDen), 0, 22);
            ax += aRim * (dx / d);
            ay += aRim * (dy / d);
          }
        } else if (this.rimSavedIds[hole.id] && d > hole.r * 1.08) {
          delete this.rimSavedIds[hole.id];
          events.push({ type: 'rim_save', hole: hole });
        }
      }

      // Goal hole rim check
      var gDx = this.goalM.x - m.x;
      var gDy = this.goalM.y - m.y;
      var gDist = Math.hypot(gDx, gDy);
      if (gDist < this.goalM.r) {
        var gU = this.goalM.r - gDist;
        var gRoot = Math.max(0, R * R - gU * gU);
        var gDip = R - Math.sqrt(gRoot);
        if (-gDip < minDip) minDip = -gDip;

        if (gDist < this.goalM.r - 0.45 * R || gU >= 0.68 * R) {
          m.state = 'goal';
          m.captureHole = this.goalM;
          m.captureTimer = 0;
          m.vz = -0.05;
          events.push({ type: 'goal_enter', hole: this.goalM });
          return;
        }

        if (gDist > 1e-6) {
          var gDen = Math.max(0.002, Math.sqrt(gRoot));
          var gRim = clamp(ROLLING_FACTOR * GRAVITY * (gU / gDen), 0, 22);
          ax += gRim * (gDx / gDist);
          ay += gRim * (gDy / gDist);
        }
      }
    }

    // Shake-to-jump / fallback jump impulse
    var rawShake = Math.hypot(forces.ax || 0, forces.ay || 0, forces.az || 0);
    if (enableJump && m.z <= 0.0002 && m.vz <= 0 && !insideAnyTrap && m.jumpCooldown <= 0) {
      var launchVz = 0;
      if ((forces.jumpImpulse || 0) > 0) {
        launchVz = Math.min(MAX_JUMP_VZ, forces.jumpImpulse);
        forces.jumpImpulse = 0;
      } else if (rawShake > JUMP_THRESHOLD) {
        launchVz = Math.min(MAX_JUMP_VZ, 0.12 + JUMP_GAIN * (rawShake - JUMP_THRESHOLD));
      }
      if (launchVz > 0) {
        m.vz = launchVz;
        m.jumpCooldown = 0.25;
        events.push({ type: 'jump', strength: launchVz });
      }
    }

    // Vertical motion & landing bounce
    var aNormal = Math.max(0, gz + azPhone);
    var aNormalBase = Math.max(1, gz);
    if (m.z > 0 || m.vz > 0) {
      m.vz -= aNormalBase * dt;
      m.z += m.vz * dt;
      if (m.z <= 0) {
        m.z = 0;
        if (-m.vz > LAND_SETTLE_VZ) {
          events.push({ type: 'land', speed: -m.vz });
          m.vz = -m.vz * LAND_RESTITUTION;
        } else {
          m.vz = 0;
        }
      }
    } else {
      m.z = minDip;
      m.vz = 0;
    }

    // 5. Rolling resistance, static breakaway & viscous drag (skipped while airborne)
    var airborneNow = m.z > 0.0005 || m.vz > 0;
    if (airborneNow) {
      m.vx += ax * dt;
      m.vy += ay * dt;
    } else {
      var speed = Math.hypot(m.vx, m.vy);
      var driveMag = Math.hypot(driveX, driveY);

      if (speed < 0.004 && driveMag < MU_STATIC * aNormal && !insideAnyTrap) {
        m.vx = 0;
        m.vy = 0;
      } else {
        m.vx += ax * dt;
        m.vy += ay * dt;

        var postSpeed = Math.hypot(m.vx, m.vy);
        if (postSpeed > 1e-6) {
          var decel = (MU_ROLL * aNormal + VISCOUS_DRAG * postSpeed) * dt;
          var newSpeed = Math.max(0, postSpeed - decel);
          var ratio = newSpeed / postSpeed;
          m.vx *= ratio;
          m.vy *= ratio;
        }
      }
    }

    var prevX = m.x;
    var prevY = m.y;
    m.x += m.vx * dt;
    m.y += m.vy * dt;

    // 6. Collisions (2 iterations for crisp corners)
    for (var iter = 0; iter < 2; iter++) {
      this._resolveCollisions(events);
    }

    this._rollQuaternion(m.x - prevX, m.y - prevY);
  };

  PhysicsEngine.prototype._resolveCollisions = function (events) {
    var m = this.marble;
    var R = this.marbleR;
    var maxX = this.boardW - R;
    var maxY = this.boardH - R;

    // Outer wooden frame bounds
    if (m.x < R) {
      this._applyBounce(1, 0, R - m.x, WALL_RESTITUTION, 'wall_hit', events);
    } else if (m.x > maxX) {
      this._applyBounce(-1, 0, m.x - maxX, WALL_RESTITUTION, 'wall_hit', events);
    }

    if (m.y < R) {
      this._applyBounce(0, 1, R - m.y, WALL_RESTITUTION, 'wall_hit', events);
    } else if (m.y > maxY) {
      this._applyBounce(0, -1, m.y - maxY, WALL_RESTITUTION, 'wall_hit', events);
    }

    // Interior capsule wall segments
    for (var i = 0; i < this.wallsM.length; i++) {
      var seg = this.wallsM[i];
      var cp = closestPointOnSegment(m.x, m.y, seg.x1, seg.y1, seg.x2, seg.y2);
      var dx = m.x - cp.x;
      var dy = m.y - cp.y;
      var dist = Math.hypot(dx, dy);
      var minDist = R + seg.halfT;
      if (dist < minDist) {
        var nx = dist > 1e-7 ? dx / dist : 0;
        var ny = dist > 1e-7 ? dy / dist : -1;
        this._applyBounce(nx, ny, minDist - dist, WALL_RESTITUTION, 'wall_hit', events);
      }
    }

    // Brass bumper pins
    for (var j = 0; j < this.bumpersM.length; j++) {
      var bmp = this.bumpersM[j];
      var bdx = m.x - bmp.x;
      var bdy = m.y - bmp.y;
      var bdist = Math.hypot(bdx, bdy);
      var bMin = R + bmp.r;
      if (bdist < bMin) {
        var bnx = bdist > 1e-7 ? bdx / bdist : 0;
        var bny = bdist > 1e-7 ? bdy / bdist : -1;
        this._applyBounce(bnx, bny, bMin - bdist, bmp.restitution, 'bumper_hit', events);
      }
    }
  };

  PhysicsEngine.prototype._applyBounce = function (nx, ny, penetration, restitution, eventType, events) {
    var m = this.marble;
    m.x += nx * penetration;
    m.y += ny * penetration;

    var vn = m.vx * nx + m.vy * ny;
    if (vn < 0) {
      var impactSpeed = -vn;
      var e = impactSpeed < 0.04 ? 0 : restitution;
      m.vx -= (1 + e) * vn * nx;
      m.vy -= (1 + e) * vn * ny;

      if (impactSpeed > 0.045) {
        events.push({
          type: eventType,
          speed: impactSpeed,
          x: m.x - nx * this.marbleR,
          y: m.y - ny * this.marbleR,
          nx: nx,
          ny: ny
        });
      }
    }
  };

  PhysicsEngine.prototype._rollQuaternion = function (dx, dy) {
    var ds = Math.hypot(dx, dy);
    if (ds < 1e-9) return;
    var angle = ds / this.marbleR;
    // Rolling axis perpendicular to displacement on XY plane: (-dy, dx, 0)
    var ax = -dy / ds;
    var ay = dx / ds;
    var half = angle * 0.5;
    var s = Math.sin(half);
    var dq = [Math.cos(half), ax * s, ay * s, 0];
    this.marble.quat = quatNormalize(quatMul(dq, this.marble.quat));
  };

  Labyrinth.Physics = {
    MM_TO_M: MM_TO_M,
    FIXED_DT: FIXED_DT,
    GRAVITY: GRAVITY,
    ROLLING_FACTOR: ROLLING_FACTOR,
    Engine: PhysicsEngine
  };
})(window);
