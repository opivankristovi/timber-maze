(function (global) {
  'use strict';

  var Labyrinth = (global.Labyrinth = global.Labyrinth || {});

  var DEFAULT_LANG = 'nl';

  var DICT = {
    nl: {
      pageTitle: 'Timber Maze — Houten Doolhof',
      levelSelectorAria: 'Levelkiezer',
      prevLevel: 'Vorig level',
      nextLevel: 'Volgend level',
      lvlTag: 'LVL {n}',
      timeLabel: 'TIJD',
      bestLabel: 'BESTE',
      calibrateTitle: 'Nulpunt kalibreren (Tarra)',
      calibrateAria: 'Nulpunt kalibreren',
      muteTitle: 'Geluid aan/uit',
      muteAria: 'Geluid aan/uit',
      restartTitle: 'Level herstarten',
      restartAria: 'Level herstarten',
      settingsTitle: 'Instellingen',
      settingsAria: 'Instellingen',
      boardAria: 'Houten knikkerdoolhof',
      gaugeAria: 'Helling- en G-krachtmeter',
      tiltLabel: 'HELLING',
      forceLabel: 'KRACHT',
      attemptBadge: 'POGING {n}',
      sensorStatusTitle: 'Sensorstatus',
      modeImu: 'IMU actief',
      modeHttps: 'HTTPS voor IMU',
      modeFallback: 'Tik & toetsen',
      welcomeBadge: 'PRECISIEDOOLHOF',
      welcomeTitle: 'Timber Maze',
      welcomeCopy: 'Leid de stalen knikker door massief berkenhouten gangen. Kantel je telefoon voor zwaartekracht, en geef korte tikjes of schudbewegingen voor echte traagheidskracht.',
      featureTiltHtml: '<strong>Kantelzwaartekracht</strong> — kalibreer je natuurlijke houding',
      featureInertiaHtml: '<strong>Lineaire traagheid</strong> — echte reactie op telefoonbeweging',
      featureRimHtml: '<strong>3D-gatranden</strong> — voel de rand voordat je valt',
      httpsNoticeHtml: 'Bewegingssensoren op mobiel vereisen <strong>HTTPS</strong> (of <code>localhost</code>). Je kunt wel spelen met tikken &amp; toetsenbord.',
      btnEnableMotion: 'Sensoren inschakelen & spelen',
      btnFallbackPlay: 'Spelen met tik / toetsenbord',
      winBadgeNew: 'NIEUW RECORD!',
      winBadgeCleared: 'LEVEL VOLTOOID',
      winSaves: 'REDDINGEN',
      winKnocks: 'TIKKEN',
      btnWinNext: 'Volgend level',
      btnWinReplay: 'Opnieuw spelen',
      settingsHeader: 'Bord & sensoren',
      closeSettingsAria: 'Instellingen sluiten',
      langName: 'Taal',
      langDesc: 'Taal van de interface',
      sensitivityName: 'Kantelgevoeligheid',
      inertiaName: 'Lineaire traagheid',
      inertiaDesc: 'Knikker reageert op zijwaartse schokken & tikjes',
      rotationName: 'Draaikrachten',
      rotationDesc: 'Coriolis- & centrifugaalkracht bij draaien van bord',
      jumpName: 'Springen bij schudden',
      jumpDesc: 'Schud hard om de knikker te laten springen (spatie / dubbeltik)',
      guideName: 'Gezeefdrukte gidslijn',
      guideDesc: 'Klassieke stippellijn van Start naar Doel',
      soundName: 'Hout- & koper-audio',
      soundDesc: 'Procedureel rolgeluid & wandtikken',
      hapticsName: 'Haptische feedback',
      hapticsDesc: 'Subtiele trilling bij botsingen & vallen',
      btnSettingsCalibrate: 'Nulpunt kalibreren',
      btnSettingsFlat: 'Vlakke stand herstellen',
      boardStart: 'START',
      boardGoal: 'DOEL',
      toastSensorsCalibrated: 'Sensoren actief — houding gekalibreerd',
      toastHttpsNeeded: 'HTTPS vereist voor IMU — tik & toetsen actief',
      toastPermissionDenied: 'Sensortoegang geweigerd — tik & toetsen actief',
      toastFallbackHint: 'Sleep het bord of gebruik pijl-/WASD-toetsen (spatie = springen)',
      toastCalibratedZero: 'Nulpunt gekalibreerd op huidige hoek',
      toastBoardLeveled: 'Bord waterpas gezet',
      toastRestarted: 'Herstart',
      toastResetFlat: 'Vlakke houding hersteld',
      toastMotionEnabled: 'Bewegingssensoren ingeschakeld',
      toastUsingFallback: 'Gebruikt aanraking & pijl-/WASD-toetsen',
      toastDropped: 'Gevallen! Probeer opnieuw'
    },
    en: {
      pageTitle: 'Timber Maze — Wooden Labyrinth',
      levelSelectorAria: 'Level selector',
      prevLevel: 'Previous level',
      nextLevel: 'Next level',
      lvlTag: 'LVL {n}',
      timeLabel: 'TIME',
      bestLabel: 'BEST',
      calibrateTitle: 'Calibrate Zero (Tare)',
      calibrateAria: 'Calibrate Zero',
      muteTitle: 'Toggle Audio',
      muteAria: 'Toggle Audio',
      restartTitle: 'Restart Level',
      restartAria: 'Restart Level',
      settingsTitle: 'Settings',
      settingsAria: 'Settings',
      boardAria: 'Wooden marble labyrinth board',
      gaugeAria: 'Inclinometer and G-Force Gauge',
      tiltLabel: 'TILT',
      forceLabel: 'FORCE',
      attemptBadge: 'ATTEMPT {n}',
      sensorStatusTitle: 'Sensor Status',
      modeImu: 'IMU Active',
      modeHttps: 'HTTPS for IMU',
      modeFallback: 'Touch & Keys',
      welcomeBadge: 'PRECISION LABYRINTH',
      welcomeTitle: 'Timber Maze',
      welcomeCopy: 'Guide the steel marble through solid birch corridors. Tilt your phone to steer gravity, and flick or nudge it to impart real inertial momentum.',
      featureTiltHtml: '<strong>Gravity Tilt</strong> — smooth natural-posture calibration',
      featureInertiaHtml: '<strong>Linear Inertia</strong> — physical reaction to phone movement',
      featureRimHtml: '<strong>3D Rim Wells</strong> — feel the lip before you drop',
      httpsNoticeHtml: 'Mobile motion sensors require <strong>HTTPS</strong> (or <code>localhost</code>). You can still play with Touch &amp; Keyboard below.',
      btnEnableMotion: 'Enable Motion & Play',
      btnFallbackPlay: 'Play with Touch / Keyboard',
      winBadgeNew: 'NEW RECORD!',
      winBadgeCleared: 'COURSE CLEARED',
      winSaves: 'RIM SAVES',
      winKnocks: 'KNOCKS',
      btnWinNext: 'Next Level',
      btnWinReplay: 'Replay',
      settingsHeader: 'Board & Sensor Tuning',
      closeSettingsAria: 'Close settings',
      langName: 'Language',
      langDesc: 'Interface language',
      sensitivityName: 'Tilt Sensitivity',
      inertiaName: 'Linear Inertia Forces',
      inertiaDesc: 'Marble reacts to lateral phone shakes & nudges',
      rotationName: 'Rotational Twist Forces',
      rotationDesc: 'Coriolis & centrifugal effect when twisting board',
      jumpName: 'Shake to Jump',
      jumpDesc: 'Shake hard to make the marble jump (Space / double-tap)',
      guideName: 'Silk-Screen Guide Line',
      guideDesc: 'Classic dashed ink route from Start to Goal',
      soundName: 'Wood & Brass Audio',
      soundDesc: 'Procedural rolling resonance & wall knocks',
      hapticsName: 'Haptic Feedback',
      hapticsDesc: 'Subtle vibration on wall knocks & drops',
      btnSettingsCalibrate: 'Recalibrate Zero',
      btnSettingsFlat: 'Reset Flat Posture',
      boardStart: 'START',
      boardGoal: 'GOAL',
      toastSensorsCalibrated: 'Sensors active — posture calibrated',
      toastHttpsNeeded: 'HTTPS needed for IMU — using Touch/Keys',
      toastPermissionDenied: 'Motion permission denied — using Touch/Keys',
      toastFallbackHint: 'Drag board or use Arrow/WASD keys (Space = jump)',
      toastCalibratedZero: 'Zero calibrated to current angle',
      toastBoardLeveled: 'Board leveled',
      toastRestarted: 'Restarted',
      toastResetFlat: 'Reset to flat posture',
      toastMotionEnabled: 'Motion sensors enabled',
      toastUsingFallback: 'Using Touch drag & Arrow/WASD keys',
      toastDropped: 'Dropped! Try again'
    }
  };

  var LEVEL_NAMES = {
    nl: {
      1: 'De Werkplaats',
      2: 'Gespleten Hout',
      3: 'Schuine Nerf',
      4: 'Tweelingbruggen',
      5: 'Meesterkluis',
      6: 'Spiraalwerk',
      7: 'Flipperbos',
      8: 'Springgalerij'
    },
    en: {
      1: 'The Workshop',
      2: 'Split Timber',
      3: 'Angled Grain',
      4: 'Twin Bridges',
      5: "Master's Vault",
      6: 'Spiral Workshop',
      7: 'Pinball Grove',
      8: 'Jump Gallery'
    }
  };

  function resolveLang(lang) {
    return DICT[lang] ? lang : DEFAULT_LANG;
  }

  function t(lang, key, params) {
    var table = DICT[resolveLang(lang)];
    var str = table[key];
    if (str === undefined) {
      str = DICT[DEFAULT_LANG][key] || key;
    }
    if (params) {
      for (var k in params) {
        if (Object.prototype.hasOwnProperty.call(params, k)) {
          str = str.replace('{' + k + '}', String(params[k]));
        }
      }
    }
    return str;
  }

  function levelName(lang, level) {
    var l = resolveLang(lang);
    return (LEVEL_NAMES[l] && LEVEL_NAMES[l][level.id]) || level.name;
  }

  Labyrinth.I18n = {
    DEFAULT_LANG: DEFAULT_LANG,
    DICT: DICT,
    LEVEL_NAMES: LEVEL_NAMES,
    t: t,
    levelName: levelName
  };
})(window);
