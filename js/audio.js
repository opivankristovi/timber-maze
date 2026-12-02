(function (global) {
  'use strict';

  var Labyrinth = (global.Labyrinth = global.Labyrinth || {});

  function AudioEngine() {
    this.ctx = null;
    this.muted = false;
    this.hapticsEnabled = true;
    this.rollGain = null;
    this.rollFilter = null;
    this.rollStarted = false;
    this.lastHitMs = 0;
  }

  AudioEngine.prototype.unlock = function () {
    var AudioCtx = global.AudioContext || global.webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(function () {});
    }
    if (!this.rollStarted) {
      this._initRollLoop();
    }
  };

  AudioEngine.prototype._initRollLoop = function () {
    if (!this.ctx || this.rollStarted) return;
    this.rollStarted = true;

    // 1.5-second brown/pink filtered noise buffer for wooden rolling resonance
    var sampleRate = this.ctx.sampleRate;
    var length = Math.floor(sampleRate * 1.5);
    var buffer = this.ctx.createBuffer(1, length, sampleRate);
    var data = buffer.getChannelData(0);
    var lastOut = 0;
    for (var i = 0; i < length; i++) {
      var white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.04 * white) / 1.04;
      data[i] = lastOut * 2.8;
    }

    var src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    this.rollFilter = this.ctx.createBiquadFilter();
    this.rollFilter.type = 'bandpass';
    this.rollFilter.frequency.value = 180;
    this.rollFilter.Q.value = 1.6;

    this.rollGain = this.ctx.createGain();
    this.rollGain.gain.value = 0;

    src.connect(this.rollFilter);
    this.rollFilter.connect(this.rollGain);
    this.rollGain.connect(this.ctx.destination);
    src.start(0);
  };

  AudioEngine.prototype.setMuted = function (muted) {
    this.muted = !!muted;
    if (this.muted && this.rollGain && this.ctx) {
      this.rollGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03);
    }
  };

  AudioEngine.prototype.updateRoll = function (speed, isRolling) {
    if (!this.ctx || !this.rollGain || !this.rollFilter) return;
    var now = this.ctx.currentTime;

    if (this.muted || !isRolling || speed < 0.012) {
      this.rollGain.gain.setTargetAtTime(0, now, 0.04);
      return;
    }

    var norm = Math.min(1, speed / 0.85);
    var targetGain = 0.02 + norm * 0.14;
    var targetFreq = 140 + norm * 380;
    this.rollGain.gain.setTargetAtTime(targetGain, now, 0.05);
    this.rollFilter.frequency.setTargetAtTime(targetFreq, now, 0.05);
  };

  AudioEngine.prototype.playWallHit = function (speed) {
    var nowMs = performance.now();
    if (nowMs - this.lastHitMs < 35) return;
    this.lastHitMs = nowMs;

    var intensity = Math.min(1, Math.max(0.08, (speed - 0.04) / 1.1));
    this.vibrate(Math.round(8 + intensity * 18));

    if (this.muted || !this.ctx) return;
    var t = this.ctx.currentTime;

    // Resonant wooden knock body
    var osc = this.ctx.createOscillator();
    var gain = this.ctx.createGain();
    osc.type = 'triangle';
    var baseFreq = 200 + Math.random() * 55 + intensity * 70;
    osc.frequency.setValueAtTime(baseFreq, t);
    osc.frequency.exponentialRampToValueAtTime(95, t + 0.075);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.24 * intensity, t + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.085);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.09);
  };

  AudioEngine.prototype.playBumperHit = function (speed) {
    var nowMs = performance.now();
    if (nowMs - this.lastHitMs < 30) return;
    this.lastHitMs = nowMs;

    var intensity = Math.min(1, Math.max(0.12, speed / 0.9));
    this.vibrate(Math.round(12 + intensity * 20));

    if (this.muted || !this.ctx) return;
    var t = this.ctx.currentTime;

    var freqs = [880, 2340];
    for (var i = 0; i < freqs.length; i++) {
      var osc = this.ctx.createOscillator();
      var gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freqs[i], t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime((i === 0 ? 0.16 : 0.07) * intensity, t + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.2);
    }
  };

  AudioEngine.prototype.playHoleDrop = function () {
    this.vibrate([25, 30, 45]);
    if (this.muted || !this.ctx) return;
    var t = this.ctx.currentTime;

    var osc = this.ctx.createOscillator();
    var gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, t);
    osc.frequency.exponentialRampToValueAtTime(62, t + 0.28);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.24, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.32);
  };

  AudioEngine.prototype.playJump = function (strength) {
    var intensity = Math.min(1, Math.max(0.25, (strength || 0.25) / 0.38));
    this.vibrate(Math.round(10 + intensity * 12));
    if (this.muted || !this.ctx) return;
    var t = this.ctx.currentTime;

    var osc = this.ctx.createOscillator();
    var gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(300, t);
    osc.frequency.exponentialRampToValueAtTime(600, t + 0.058);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.14 * intensity, t + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.062);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.065);
  };

  AudioEngine.prototype.playLand = function (speed) {
    var intensity = Math.min(1, Math.max(0.1, (speed || 0.1) / 0.45));
    this.vibrate(Math.round(8 + intensity * 14));
    if (this.muted || !this.ctx) return;
    var t = this.ctx.currentTime;

    var osc = this.ctx.createOscillator();
    var gain = this.ctx.createGain();
    osc.type = 'triangle';
    var baseFreq = 120 + Math.random() * 60;
    osc.frequency.setValueAtTime(baseFreq, t);
    osc.frequency.exponentialRampToValueAtTime(68, t + 0.08);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.22 * intensity, t + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.095);
  };

  AudioEngine.prototype.playGoalWin = function () {
    this.vibrate([18, 25, 18, 25, 40]);
    if (this.muted || !this.ctx) return;
    var t = this.ctx.currentTime;
    var notes = [523.25, 659.25, 783.99, 1046.5];

    for (var i = 0; i < notes.length; i++) {
      var start = t + i * 0.075;
      var osc = this.ctx.createOscillator();
      var gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(notes[i], start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.18, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.34);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(start);
      osc.stop(start + 0.36);
    }
  };

  AudioEngine.prototype.vibrate = function (pattern) {
    if (!this.hapticsEnabled) return;
    if (global.navigator && typeof global.navigator.vibrate === 'function') {
      try {
        global.navigator.vibrate(pattern);
      } catch (_) {}
    }
  };

  Labyrinth.Audio = {
    Engine: AudioEngine
  };
})(window);
