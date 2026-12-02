(function (global) {
  'use strict';

  var Labyrinth = (global.Labyrinth = global.Labyrinth || {});

  var DEG2RAD = Math.PI / 180;
  var GRAVITY = 9.81;
  var MAX_TILT_RAD = 55 * DEG2RAD;
  var LINEAR_DEADZONE = 0.18;

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function getScreenAngle() {
    if (global.screen && global.screen.orientation && typeof global.screen.orientation.angle === 'number') {
      return global.screen.orientation.angle;
    }
    if (typeof global.orientation === 'number') {
      return global.orientation;
    }
    return 0;
  }

  function remapForScreen(x, y, angle) {
    var a = ((angle % 360) + 360) % 360;
    if (a === 90) return { x: -y, y: x };
    if (a === 180) return { x: -x, y: -y };
    if (a === 270) return { x: y, y: -x };
    return { x: x, y: y };
  }

  function IMUController() {
    this.imuActive = false;
    this.imuSupported = !!(global.DeviceOrientationEvent || global.DeviceMotionEvent);
    this.isSecure = !!global.isSecureContext;
    this.permissionState = 'prompt'; // 'prompt' | 'granted' | 'denied' | 'unsupported' | 'insecure'
    this.listenersAttached = false;

    // Raw & calibrated orientation (degrees in screen frame)
    this.rawTiltXDeg = 0; // left-right (+ right)
    this.rawTiltYDeg = 0; // front-back (+ down/forward)
    this.zeroTiltXDeg = 0;
    this.zeroTiltYDeg = 0;
    this.hasOrientationSample = false;

    // Platform acceleration sign (+1 for W3C Android, -1 for iOS Safari inverted)
    this.accelSign = 1;
    this.accelSignLocked = false;

    // Filtered IMU accelerations (m/s^2) and yaw rate (rad/s)
    this.imuAx = 0;
    this.imuAy = 0;
    this.imuAz = 0;
    this.imuOmegaZ = 0;

    // Fallback virtual tilt (radians) & transient impulse
    this.keys = {};
    this.vTiltX = 0;
    this.vTiltY = 0;
    this.pointerActive = false;
    this.pointerOriginX = 0;
    this.pointerOriginY = 0;
    this.pointerLastX = 0;
    this.pointerLastY = 0;
    this.pointerLastT = 0;
    this.impulseAx = 0;
    this.impulseAy = 0;
    this.jumpImpulse = 0;
    this.lastTapMs = 0;

    this._onOrientation = this._handleOrientation.bind(this);
    this._onMotion = this._handleMotion.bind(this);
    this._onKeyDown = this._handleKeyDown.bind(this);
    this._onKeyUp = this._handleKeyUp.bind(this);

    global.addEventListener('keydown', this._onKeyDown);
    global.addEventListener('keyup', this._onKeyUp);

    if (!this.isSecure) {
      this.permissionState = 'insecure';
    } else if (!this.imuSupported) {
      this.permissionState = 'unsupported';
    }
  }

  IMUController.prototype.requestPermission = function () {
    var self = this;

    if (!this.isSecure) {
      this.permissionState = 'insecure';
      return Promise.resolve({ ok: false, reason: 'insecure' });
    }

    var tasks = [];

    try {
      if (global.DeviceOrientationEvent && typeof global.DeviceOrientationEvent.requestPermission === 'function') {
        tasks.push(global.DeviceOrientationEvent.requestPermission());
      }
      if (global.DeviceMotionEvent && typeof global.DeviceMotionEvent.requestPermission === 'function') {
        tasks.push(global.DeviceMotionEvent.requestPermission());
      }
    } catch (err) {
      this.permissionState = 'denied';
      return Promise.resolve({ ok: false, reason: 'denied', error: err });
    }

    if (tasks.length === 0) {
      this.attachListeners();
      this.permissionState = 'granted';
      return Promise.resolve({ ok: true, reason: 'granted' });
    }

    return Promise.all(tasks)
      .then(function (results) {
        var allGranted = results.every(function (r) {
          return r === 'granted';
        });
        if (allGranted) {
          self.attachListeners();
          self.permissionState = 'granted';
          return { ok: true, reason: 'granted' };
        }
        self.permissionState = 'denied';
        return { ok: false, reason: 'denied' };
      })
      .catch(function (err) {
        self.permissionState = 'denied';
        return { ok: false, reason: 'denied', error: err };
      });
  };

  IMUController.prototype.attachListeners = function () {
    if (this.listenersAttached) return;
    global.addEventListener('deviceorientation', this._onOrientation, true);
    global.addEventListener('devicemotion', this._onMotion, true);
    this.listenersAttached = true;
  };

  IMUController.prototype.bindCanvasFallback = function (canvas) {
    var self = this;
    if (!canvas) return;

    canvas.addEventListener('pointerdown', function (e) {
      var nowTap = performance.now();
      if (nowTap - self.lastTapMs < 300) {
        self.jumpImpulse = 0.32;
        self.lastTapMs = 0;
      } else {
        self.lastTapMs = nowTap;
      }
      self.pointerActive = true;
      self.pointerOriginX = e.clientX;
      self.pointerOriginY = e.clientY;
      self.pointerLastX = e.clientX;
      self.pointerLastY = e.clientY;
      self.pointerLastT = performance.now();
      if (canvas.setPointerCapture) {
        try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
      }
    });

    canvas.addEventListener('pointermove', function (e) {
      if (!self.pointerActive) return;
      var now = performance.now();
      var dxOrigin = e.clientX - self.pointerOriginX;
      var dyOrigin = e.clientY - self.pointerOriginY;
      var maxDrag = 110;
      self.vTiltX = clamp(dxOrigin / maxDrag, -1, 1) * (32 * DEG2RAD);
      self.vTiltY = clamp(dyOrigin / maxDrag, -1, 1) * (32 * DEG2RAD);

      // Rapid pointer flicks inject real transient linear inertia
      var dt = Math.max(0.008, (now - self.pointerLastT) * 0.001);
      var vx = (e.clientX - self.pointerLastX) / dt;
      var vy = (e.clientY - self.pointerLastY) / dt;
      if (Math.hypot(vx, vy) > 420) {
        self.impulseAx = clamp(-vx * 0.012, -16, 16);
        self.impulseAy = clamp(-vy * 0.012, -16, 16);
      }
      self.pointerLastX = e.clientX;
      self.pointerLastY = e.clientY;
      self.pointerLastT = now;
    });

    var endPointer = function () {
      self.pointerActive = false;
    };
    canvas.addEventListener('pointerup', endPointer);
    canvas.addEventListener('pointercancel', endPointer);
  };

  IMUController.prototype._handleKeyDown = function (e) {
    var code = e.code || e.key;
    this.keys[code] = true;

    // Space triggers a jump; Shift + Arrow/WASD triggers a sharp physical board nudge impulse
    if (code === 'Space') {
      this.jumpImpulse = 0.32;
    } else if (e.shiftKey) {
      if (code === 'ArrowLeft' || code === 'KeyA') this.impulseAx = 9.0;
      if (code === 'ArrowRight' || code === 'KeyD') this.impulseAx = -9.0;
      if (code === 'ArrowUp' || code === 'KeyW') this.impulseAy = 9.0;
      if (code === 'ArrowDown' || code === 'KeyS') this.impulseAy = -9.0;
    }
  };

  IMUController.prototype._handleKeyUp = function (e) {
    var code = e.code || e.key;
    this.keys[code] = false;
  };

  IMUController.prototype._handleOrientation = function (e) {
    if (e.beta === null || e.gamma === null) return;
    if (Math.abs(e.beta) < 1e-4 && Math.abs(e.gamma) < 1e-4 && !this.hasOrientationSample) {
      // Some desktop browsers fire a single 0,0 event without real sensors
      return;
    }

    var angle = getScreenAngle();
    // Standard portrait: gamma = left-right, beta = front-back
    var mapped = remapForScreen(e.gamma, e.beta, angle);
    this.rawTiltXDeg = clamp(mapped.x, -85, 85);
    this.rawTiltYDeg = clamp(mapped.y, -85, 85);
    this.hasOrientationSample = true;
    this.imuActive = true;
  };

  IMUController.prototype._handleMotion = function (e) {
    var acc = e.acceleration;
    var accG = e.accelerationIncludingGravity;
    var rot = e.rotationRate;
    var angle = getScreenAngle();

    // Auto-detect iOS vs W3C sign convention using gravity Z
    if (!this.accelSignLocked && accG && typeof accG.z === 'number' && this.hasOrientationSample) {
      var cosApprox = Math.cos(this.rawTiltXDeg * DEG2RAD) * Math.cos(this.rawTiltYDeg * DEG2RAD);
      if (Math.abs(cosApprox) > 0.45 && Math.abs(accG.z) > 2.0) {
        // W3C positive Z points out of screen (+9.81 when flat face-up)
        // iOS Safari reports -9.81 when flat face-up
        this.accelSign = (accG.z * cosApprox) < 0 ? -1 : 1;
        this.accelSignLocked = true;
      }
    }

    if (acc && typeof acc.x === 'number' && typeof acc.y === 'number') {
      var hasRealSample = Math.abs(acc.x) > 1e-5 || Math.abs(acc.y) > 1e-5 || Math.abs(acc.z || 0) > 1e-5;
      if (hasRealSample) {
        this.imuActive = true;
      }

      var sx = acc.x * this.accelSign;
      var sy = acc.y * this.accelSign;
      var sz = (acc.z || 0) * this.accelSign;

      // Device coordinates: +X right, +Y top-of-phone (opposite screen +Y)
      // Screen coordinates: +X right, +Y down
      var screenAcc = remapForScreen(sx, -sy, angle);

      var ax = Math.abs(screenAcc.x) < LINEAR_DEADZONE ? 0 : screenAcc.x;
      var ay = Math.abs(screenAcc.y) < LINEAR_DEADZONE ? 0 : screenAcc.y;
      var az = Math.abs(sz) < LINEAR_DEADZONE ? 0 : sz;

      // Light exponential smoothing: preserves sharp shakes while suppressing MEMS jitter
      var alpha = 0.42;
      this.imuAx += (ax - this.imuAx) * alpha;
      this.imuAy += (ay - this.imuAy) * alpha;
      this.imuAz += (az - this.imuAz) * alpha;
    }

    if (rot && typeof rot.alpha === 'number') {
      // W3C rotationRate.alpha is in deg/s around screen normal Z
      var wz = rot.alpha * DEG2RAD * this.accelSign;
      if (Math.abs(wz) < 0.08) wz = 0;
      this.imuOmegaZ += (wz - this.imuOmegaZ) * 0.35;
    }
  };

  IMUController.prototype.calibrateZero = function () {
    if (this.hasOrientationSample) {
      // Clamp baseline so extreme angles don't lock the board awkwardly
      this.zeroTiltXDeg = clamp(this.rawTiltXDeg, -35, 35);
      this.zeroTiltYDeg = clamp(this.rawTiltYDeg, -50, 50);
      return true;
    }
    this.vTiltX = 0;
    this.vTiltY = 0;
    return false;
  };

  IMUController.prototype.resetFlat = function () {
    this.zeroTiltXDeg = 0;
    this.zeroTiltYDeg = 0;
    this.vTiltX = 0;
    this.vTiltY = 0;
  };

  IMUController.prototype.getForces = function (dt) {
    // Decay fallback transient impulses
    var decay = Math.exp(-12 * (dt || 0.016));
    this.impulseAx *= decay;
    this.impulseAy *= decay;
    if (Math.abs(this.impulseAx) < 0.02) this.impulseAx = 0;
    if (Math.abs(this.impulseAy) < 0.02) this.impulseAy = 0;

    var tiltX = 0;
    var tiltY = 0;
    var ax = 0;
    var ay = 0;
    var az = 0;
    var omegaZ = 0;

    if (this.imuActive && this.hasOrientationSample) {
      tiltX = clamp((this.rawTiltXDeg - this.zeroTiltXDeg) * DEG2RAD, -MAX_TILT_RAD, MAX_TILT_RAD);
      tiltY = clamp((this.rawTiltYDeg - this.zeroTiltYDeg) * DEG2RAD, -MAX_TILT_RAD, MAX_TILT_RAD);
      ax = this.imuAx;
      ay = this.imuAy;
      az = this.imuAz;
      omegaZ = this.imuOmegaZ;
    } else {
      // Keyboard fallback
      var kx = 0;
      var ky = 0;
      if (this.keys.ArrowLeft || this.keys.KeyA) kx -= 1;
      if (this.keys.ArrowRight || this.keys.KeyD) kx += 1;
      if (this.keys.ArrowUp || this.keys.KeyW) ky -= 1;
      if (this.keys.ArrowDown || this.keys.KeyS) ky += 1;

      if (kx !== 0 || ky !== 0) {
        var mag = Math.hypot(kx, ky);
        var targetX = (kx / mag) * (28 * DEG2RAD);
        var targetY = (ky / mag) * (28 * DEG2RAD);
        var blend = 1 - Math.exp(-10 * (dt || 0.016));
        this.vTiltX += (targetX - this.vTiltX) * blend;
        this.vTiltY += (targetY - this.vTiltY) * blend;
      } else if (!this.pointerActive) {
        var recenter = Math.exp(-7 * (dt || 0.016));
        this.vTiltX *= recenter;
        this.vTiltY *= recenter;
      }

      tiltX = clamp(this.vTiltX, -MAX_TILT_RAD, MAX_TILT_RAD);
      tiltY = clamp(this.vTiltY, -MAX_TILT_RAD, MAX_TILT_RAD);
      ax = this.impulseAx;
      ay = this.impulseAy;
    }

    var gx = GRAVITY * Math.sin(tiltX);
    var gy = GRAVITY * Math.sin(tiltY);
    var gz = GRAVITY * Math.cos(tiltX) * Math.cos(tiltY);

    var jumpImp = this.jumpImpulse;
    this.jumpImpulse = 0;

    return {
      tiltX: tiltX,
      tiltY: tiltY,
      gx: gx,
      gy: gy,
      gz: gz,
      ax: ax,
      ay: ay,
      az: az,
      omegaZ: omegaZ,
      jumpImpulse: jumpImp,
      source: this.imuActive ? 'imu' : 'fallback'
    };
  };

  Labyrinth.IMU = {
    Controller: IMUController
  };
})(window);
