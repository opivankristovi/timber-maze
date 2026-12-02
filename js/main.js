(function (global) {
  'use strict';

  var Labyrinth = (global.Labyrinth = global.Labyrinth || {});

  var STORAGE_KEY = 'timber_maze_v1';

  function loadState() {
    try {
      var raw = global.localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return {};
  }

  function saveState(data) {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (_) {}
  }

  function formatTime(sec) {
    var clamped = Math.max(0, sec);
    var mins = Math.floor(clamped / 60);
    var rem = clamped - mins * 60;
    var mm = mins < 10 ? '0' + mins : '' + mins;
    var ss = rem < 10 ? '0' + rem.toFixed(1) : rem.toFixed(1);
    return mm + ':' + ss;
  }

  function App() {
    var saved = loadState();
    this.bestTimes = saved.bestTimes || {};
    this.settings = Object.assign(
      {
        lang: Labyrinth.I18n.DEFAULT_LANG,
        sensitivity: 1.0,
        enableInertia: true,
        enableRotation: true,
        enableJump: true,
        showGuide: true,
        sound: true,
        haptics: true
      },
      saved.settings || {}
    );

    this.levelIndex = 0;
    this.gameState = 'menu'; // 'menu' | 'playing' | 'won'
    this.elapsedSec = 0;
    this.attempts = 1;
    this.rimSaves = 0;
    this.knocks = 0;
    this.lastWinIsNewBest = false;
    this.lastFrameMs = 0;
    this.toastTimer = null;
    this.wakeLock = null;

    this.physics = new Labyrinth.Physics.Engine();
    this.imu = new Labyrinth.IMU.Controller();
    this.audio = new Labyrinth.Audio.Engine();
    this.renderer = null;

    this.els = {};
    this._bindDOM();
    this._syncSettingsUI();
    this._loadLevel(0, false);
    this._applyLanguage();
    this._resizeBoard();

    var self = this;
    global.addEventListener('resize', function () {
      self._resizeBoard();
    });

    this.lastFrameMs = performance.now();
    requestAnimationFrame(function (ts) {
      self._loop(ts);
    });
  }

  App.prototype.t = function (key, params) {
    return Labyrinth.I18n.t(this.settings.lang, key, params);
  };

  App.prototype._bindDOM = function () {
    var self = this;
    var $ = function (id) { return document.getElementById(id); };

    this.els = {
      boardWrap: $('boardWrap'),
      gameCanvas: $('gameCanvas'),
      gaugeCanvas: $('gaugeCanvas'),
      levelNumber: $('levelNumber'),
      levelName: $('levelName'),
      timerValue: $('timerValue'),
      bestValue: $('bestValue'),
      tiltReadout: $('tiltReadout'),
      forceReadout: $('forceReadout'),
      attemptsBadge: $('attemptsBadge'),
      btnInputMode: $('btnInputMode'),
      modeLabel: $('modeLabel'),
      toastBanner: $('toastBanner'),
      welcomeOverlay: $('welcomeOverlay'),
      httpsNotice: $('httpsNotice'),
      winOverlay: $('winOverlay'),
      winBadge: $('winBadge'),
      winTitle: $('winTitle'),
      winTime: $('winTime'),
      winBest: $('winBest'),
      winSaves: $('winSaves'),
      winKnocks: $('winKnocks'),
      settingsOverlay: $('settingsOverlay'),
      iconSoundOn: $('iconSoundOn'),
      iconSoundOff: $('iconSoundOff'),
      optLanguage: $('optLanguage'),
      optSensitivity: $('optSensitivity'),
      sensitivityVal: $('sensitivityVal'),
      optInertia: $('optInertia'),
      optRotation: $('optRotation'),
      optJump: $('optJump'),
      optGuide: $('optGuide'),
      optSound: $('optSound'),
      optHaptics: $('optHaptics')
    };

    this.renderer = new Labyrinth.Renderer.Board(this.els.gameCanvas, this.els.gaugeCanvas);
    this.imu.bindCanvasFallback(this.els.gameCanvas);

    if (!this.imu.isSecure) {
      this.els.httpsNotice.classList.remove('hidden');
    }

    $('btnEnableMotion').addEventListener('click', function () {
      self.audio.unlock();
      self.imu.requestPermission().then(function (res) {
        self.els.welcomeOverlay.classList.add('hidden');
        self.gameState = 'playing';
        self._requestWakeLock();
        if (res.ok) {
          setTimeout(function () {
            if (self.imu.calibrateZero()) {
              self.showToast(self.t('toastSensorsCalibrated'));
            }
          }, 180);
        } else if (res.reason === 'insecure') {
          self.showToast(self.t('toastHttpsNeeded'));
        } else {
          self.showToast(self.t('toastPermissionDenied'));
        }
      });
    });

    $('btnFallbackPlay').addEventListener('click', function () {
      self.audio.unlock();
      self.els.welcomeOverlay.classList.add('hidden');
      self.gameState = 'playing';
      self.showToast(self.t('toastFallbackHint'));
    });

    $('btnPrevLevel').addEventListener('click', function () {
      self.audio.unlock();
      self._loadLevel(self.levelIndex - 1, true);
    });

    $('btnNextLevel').addEventListener('click', function () {
      self.audio.unlock();
      self._loadLevel(self.levelIndex + 1, true);
    });

    $('btnCalibrate').addEventListener('click', function () {
      self.audio.unlock();
      if (self.imu.calibrateZero()) {
        self.showToast(self.t('toastCalibratedZero'));
      } else {
        self.showToast(self.t('toastBoardLeveled'));
      }
    });

    $('btnMute').addEventListener('click', function () {
      self.audio.unlock();
      self.settings.sound = !self.settings.sound;
      self._syncSettingsUI();
      self._persist();
    });

    $('btnRestart').addEventListener('click', function () {
      self.audio.unlock();
      self._loadLevel(self.levelIndex, true);
      self.showToast(self.t('toastRestarted'));
    });

    $('btnSettings').addEventListener('click', function () {
      self.audio.unlock();
      self.els.settingsOverlay.classList.remove('hidden');
    });

    $('btnCloseSettings').addEventListener('click', function () {
      self.els.settingsOverlay.classList.add('hidden');
    });

    $('btnSettingsCalibrate').addEventListener('click', function () {
      self.imu.calibrateZero();
      self.showToast(self.t('toastCalibratedZero'));
    });

    $('btnSettingsFlat').addEventListener('click', function () {
      self.imu.resetFlat();
      self.showToast(self.t('toastResetFlat'));
    });

    $('btnWinNext').addEventListener('click', function () {
      self.audio.unlock();
      self.els.winOverlay.classList.add('hidden');
      self._loadLevel(self.levelIndex + 1, true);
      self.gameState = 'playing';
    });

    $('btnWinReplay').addEventListener('click', function () {
      self.audio.unlock();
      self.els.winOverlay.classList.add('hidden');
      self._loadLevel(self.levelIndex, true);
      self.gameState = 'playing';
    });

    this.els.btnInputMode.addEventListener('click', function () {
      self.audio.unlock();
      if (!self.imu.imuActive) {
        self.imu.requestPermission().then(function (res) {
          if (res.ok) {
            self.showToast(self.t('toastMotionEnabled'));
          } else {
            self.showToast(self.t('toastUsingFallback'));
          }
        });
      } else {
        self.imu.calibrateZero();
        self.showToast(self.t('toastCalibratedZero'));
      }
    });

    // Settings inputs
    this.els.optLanguage.addEventListener('change', function (e) {
      self.settings.lang = e.target.value;
      self._persist();
      self._applyLanguage();
    });

    this.els.optSensitivity.addEventListener('input', function (e) {
      self.settings.sensitivity = parseFloat(e.target.value);
      self.els.sensitivityVal.textContent = self.settings.sensitivity.toFixed(2).replace(/0$/, '') + 'x';
      self._persist();
    });

    this.els.optInertia.addEventListener('change', function (e) {
      self.settings.enableInertia = !!e.target.checked;
      self._persist();
    });

    this.els.optRotation.addEventListener('change', function (e) {
      self.settings.enableRotation = !!e.target.checked;
      self._persist();
    });

    this.els.optJump.addEventListener('change', function (e) {
      self.settings.enableJump = !!e.target.checked;
      self._persist();
    });

    this.els.optGuide.addEventListener('change', function (e) {
      self.settings.showGuide = !!e.target.checked;
      self._persist();
    });

    this.els.optSound.addEventListener('change', function (e) {
      self.settings.sound = !!e.target.checked;
      self._syncSettingsUI();
      self._persist();
    });

    this.els.optHaptics.addEventListener('change', function (e) {
      self.settings.haptics = !!e.target.checked;
      self.audio.hapticsEnabled = self.settings.haptics;
      self._persist();
    });
  };

  App.prototype._applyLanguage = function () {
    var lang = this.settings.lang;
    var I18n = Labyrinth.I18n;
    document.documentElement.lang = lang;
    document.title = I18n.t(lang, 'pageTitle');

    var textEls = document.querySelectorAll('[data-i18n]');
    for (var i = 0; i < textEls.length; i++) {
      var el = textEls[i];
      el.textContent = I18n.t(lang, el.getAttribute('data-i18n'));
    }

    var htmlEls = document.querySelectorAll('[data-i18n-html]');
    for (var j = 0; j < htmlEls.length; j++) {
      var hEl = htmlEls[j];
      hEl.innerHTML = I18n.t(lang, hEl.getAttribute('data-i18n-html'));
    }

    var titleEls = document.querySelectorAll('[data-i18n-title]');
    for (var k = 0; k < titleEls.length; k++) {
      var tEl = titleEls[k];
      tEl.setAttribute('title', I18n.t(lang, tEl.getAttribute('data-i18n-title')));
    }

    var ariaEls = document.querySelectorAll('[data-i18n-aria]');
    for (var m = 0; m < ariaEls.length; m++) {
      var aEl = ariaEls[m];
      aEl.setAttribute('aria-label', I18n.t(lang, aEl.getAttribute('data-i18n-aria')));
    }

    if (this.gameState === 'won') {
      this.els.winBadge.textContent = this.t(this.lastWinIsNewBest ? 'winBadgeNew' : 'winBadgeCleared');
      this.els.winTitle.textContent = I18n.levelName(lang, this.physics.level);
    }

    this._updateHUD();
  };

  App.prototype._syncSettingsUI = function () {
    this.els.optLanguage.value = this.settings.lang;
    this.els.optSensitivity.value = String(this.settings.sensitivity);
    this.els.sensitivityVal.textContent = this.settings.sensitivity.toFixed(2).replace(/0$/, '') + 'x';
    this.els.optInertia.checked = this.settings.enableInertia;
    this.els.optRotation.checked = this.settings.enableRotation;
    this.els.optJump.checked = this.settings.enableJump;
    this.els.optGuide.checked = this.settings.showGuide;
    this.els.optSound.checked = this.settings.sound;
    this.els.optHaptics.checked = this.settings.haptics;

    this.audio.setMuted(!this.settings.sound);
    this.audio.hapticsEnabled = this.settings.haptics;
    this.els.iconSoundOn.classList.toggle('hidden', !this.settings.sound);
    this.els.iconSoundOff.classList.toggle('hidden', this.settings.sound);
  };

  App.prototype._persist = function () {
    saveState({
      bestTimes: this.bestTimes,
      settings: this.settings
    });
  };

  App.prototype._resizeBoard = function () {
    var rect = this.els.boardWrap.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      this.renderer.resize(rect.width, rect.height);
    }
  };

  App.prototype._loadLevel = function (idx, keepPlaying) {
    var total = Labyrinth.Levels.list.length;
    this.levelIndex = ((idx % total) + total) % total;
    var level = Labyrinth.Levels.get(this.levelIndex);
    this.physics.reset(level);
    this.elapsedSec = 0;
    this.attempts = 1;
    this.rimSaves = 0;
    this.knocks = 0;
    if (keepPlaying && this.gameState !== 'menu') {
      this.gameState = 'playing';
    }
    this._updateHUD();
  };

  App.prototype._updateHUD = function () {
    var level = this.physics.level;
    this.els.levelNumber.textContent = this.t('lvlTag', { n: level.id });
    this.els.levelName.textContent = Labyrinth.I18n.levelName(this.settings.lang, level);
    this.els.timerValue.textContent = formatTime(this.elapsedSec);
    var best = this.bestTimes[level.id];
    this.els.bestValue.textContent = best !== undefined ? formatTime(best) : '--:--.-';
    this.els.attemptsBadge.textContent = this.t('attemptBadge', { n: this.attempts });
  };

  App.prototype.showToast = function (msg) {
    var el = this.els.toastBanner;
    el.textContent = msg;
    el.classList.add('visible');
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(function () {
      el.classList.remove('visible');
    }, 2000);
  };

  App.prototype._requestWakeLock = function () {
    var self = this;
    if (global.navigator && global.navigator.wakeLock && typeof global.navigator.wakeLock.request === 'function') {
      global.navigator.wakeLock.request('screen').then(function (lock) {
        self.wakeLock = lock;
      }).catch(function () {});
    }
  };

  App.prototype._loop = function (ts) {
    var self = this;
    var dt = Math.min(0.05, Math.max(0.001, (ts - this.lastFrameMs) * 0.001));
    this.lastFrameMs = ts;

    var forces = this.imu.getForces(dt);

    if (this.gameState === 'playing') {
      if (this.physics.marble.state === 'rolling') {
        this.elapsedSec += dt;
      }

      var events = this.physics.step(dt, forces, {
        sensitivity: this.settings.sensitivity,
        enableInertia: this.settings.enableInertia,
        enableRotation: this.settings.enableRotation,
        enableJump: this.settings.enableJump
      });

      this._handleEvents(events);

      var m = this.physics.marble;
      var speed = Math.hypot(m.vx, m.vy);
      this.audio.updateRoll(speed, m.state === 'rolling');
    } else {
      this.audio.updateRoll(0, false);
    }

    this.renderer.updateEffects(dt);
    this.renderer.render(this.physics, forces, {
      showGuide: this.settings.showGuide,
      startLabel: this.t('boardStart'),
      goalLabel: this.t('boardGoal')
    });

    // Update live readouts
    var degX = (forces.tiltX * 180 / Math.PI).toFixed(1);
    var degY = (forces.tiltY * 180 / Math.PI).toFixed(1);
    this.els.tiltReadout.textContent = degX + '°, ' + degY + '°';

    var totalAcc = Math.hypot(forces.gx - forces.ax, forces.gy - forces.ay);
    this.els.forceReadout.textContent = (totalAcc / 9.81).toFixed(2) + ' G';
    this.els.timerValue.textContent = formatTime(this.elapsedSec);

    if (this.imu.imuActive) {
      this.els.modeLabel.textContent = this.t('modeImu');
      this.els.btnInputMode.classList.add('mode-pill--imu');
      this.els.btnInputMode.classList.remove('mode-pill--warn');
    } else if (!this.imu.isSecure) {
      this.els.modeLabel.textContent = this.t('modeHttps');
      this.els.btnInputMode.classList.remove('mode-pill--imu');
      this.els.btnInputMode.classList.add('mode-pill--warn');
    } else {
      this.els.modeLabel.textContent = this.t('modeFallback');
      this.els.btnInputMode.classList.remove('mode-pill--imu', 'mode-pill--warn');
    }

    requestAnimationFrame(function (nextTs) {
      self._loop(nextTs);
    });
  };

  App.prototype._handleEvents = function (events) {
    for (var i = 0; i < events.length; i++) {
      var ev = events[i];
      if (ev.type === 'wall_hit') {
        this.knocks += 1;
        this.audio.playWallHit(ev.speed);
        if (ev.speed > 0.25) {
          this.renderer.spawnSparks(ev.x, ev.y, ev.speed, false);
        }
      } else if (ev.type === 'bumper_hit') {
        this.knocks += 1;
        this.audio.playBumperHit(ev.speed);
        this.renderer.spawnSparks(ev.x, ev.y, ev.speed, true);
      } else if (ev.type === 'jump') {
        this.audio.playJump(ev.strength);
      } else if (ev.type === 'land') {
        this.audio.playLand(ev.speed);
        if (ev.speed > 0.2) {
          var mmX = this.physics.marble.x;
          var mmY = this.physics.marble.y;
          this.renderer.spawnSparks(mmX, mmY, ev.speed * 1.4, false);
        }
      } else if (ev.type === 'rim_save') {
        this.rimSaves += 1;
      } else if (ev.type === 'hole_drop') {
        this.audio.playHoleDrop();
      } else if (ev.type === 'fall_complete') {
        this.attempts += 1;
        this.physics.spawnAtStart();
        this.els.attemptsBadge.textContent = this.t('attemptBadge', { n: this.attempts });
        this.showToast(this.t('toastDropped'));
      } else if (ev.type === 'goal_enter') {
        this.audio.playGoalWin();
        this.renderer.triggerGoalRipple();
      } else if (ev.type === 'goal_complete') {
        this._onWin();
      }
    }
  };

  App.prototype._onWin = function () {
    this.gameState = 'won';
    var level = this.physics.level;
    var prevBest = this.bestTimes[level.id];
    var isNewBest = prevBest === undefined || this.elapsedSec < prevBest;
    this.lastWinIsNewBest = isNewBest;
    if (isNewBest) {
      this.bestTimes[level.id] = this.elapsedSec;
      this._persist();
    }

    this.els.winBadge.textContent = this.t(isNewBest ? 'winBadgeNew' : 'winBadgeCleared');
    this.els.winTitle.textContent = Labyrinth.I18n.levelName(this.settings.lang, level);
    this.els.winTime.textContent = formatTime(this.elapsedSec);
    this.els.winBest.textContent = formatTime(this.bestTimes[level.id]);
    this.els.winSaves.textContent = String(this.rimSaves);
    this.els.winKnocks.textContent = String(this.knocks);
    this.els.winOverlay.classList.remove('hidden');
    this._updateHUD();
  };

  document.addEventListener('DOMContentLoaded', function () {
    Labyrinth.app = new App();
  });
})(window);
