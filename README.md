# Timber Maze — Houten Doolhof

A zero-dependency, mobile-first single-page web app that uses your smartphone's IMU sensors (`deviceorientation` + `devicemotion`) to guide a steel marble through a tactile wooden labyrinth with real physical forces.

## Live Demo

**[Play Timber Maze Live → https://opivankristovi.github.io/timber-maze/](https://opivankristovi.github.io/timber-maze/)**

Open the HTTPS link directly on your smartphone and tap **Sensoren inschakelen & spelen** (*Enable Motion & Play*) to play with real tilt, linear inertia, rotational forces, and shake-to-jump.

## Screenshots

| Welcome & IMU Setup | Level 1 — De Werkplaats | Level 7 — Flipperbos | Instellingen / Settings |
| :---: | :---: | :---: | :---: |
| <img src="screenshots/welcome.png" alt="Timber Maze Dutch welcome screen" width="200" /> | <img src="screenshots/gameplay-workshop.png" alt="Level 1 De Werkplaats gameplay" width="200" /> | <img src="screenshots/gameplay-pinball.png" alt="Level 7 Flipperbos with brass bumpers" width="200" /> | <img src="screenshots/settings.png" alt="Board and sensor settings drawer" width="200" /> |

## Features & Physics Model

- **Gravity Tilt (`deviceorientation`)**: Inclining your phone tilts the board, applying `(5/7) * g * sin(tilt)` rolling acceleration along the birch playfield. Use **Nulpunt kalibreren** (*Calibrate Zero*, crosshair button) to tare any comfortable holding angle.
- **Linear Movement Inertia (`devicemotion.acceleration`)**: Lateral phone nudges and shakes impart real inertial acceleration (`-a_phone`) and normal-force modulation to the marble.
- **Shake-to-Jump & Bounce**: Shaking the phone firmly (`> 13 m/s²`) launches the marble into a hop (`~5–7 mm` peak height) that clears trap holes while still being blocked by wooden walls, bouncing realistically on landing.
- **Rotational Frame Forces (`devicemotion.rotationRate`)**: Twisting the phone around its screen normal induces centrifugal and Coriolis forces.
- **3D Hole-Rim Gravity Wells**: Approaching a hole's chamfered lip pulls the marble inward down its curved rim before dropping into the pit — allowing real rim-skims and last-second saves.
- **Dutch Default UI + English Switcher**: Defaults to Dutch (`nl`) with a live **Nederlands / English** language selector in Settings.

## 8 Handcrafted Levels

1. **De Werkplaats** (*The Workshop*) — Wide birch corridors and classic S-turns
2. **Gespleten Hout** (*Split Timber*) — Safe outer route vs. shortcut past brass pins
3. **Schuine Nerf** (*Angled Grain*) — Diagonal wooden deflectors and banked rebounds
4. **Tweelingbruggen** (*Twin Bridges*) — Narrow balance lanes flanked by recessed holes
5. **Meesterkluis** (*Master's Vault*) — Dense full-board switchback labyrinth
6. **Spiraalwerk** (*Spiral Workshop*) — Inward wooden spiral leading to a central goal
7. **Flipperbos** (*Pinball Grove*) — Open board packed with brass bumpers
8. **Springgalerij** (*Jump Gallery*) — Hole-guarded lanes with optional jump shortcuts

## Running Locally

Modern mobile browsers (iOS Safari 13+ and Android Chrome) require **HTTPS** (or `http://localhost`) to expose `DeviceOrientationEvent` and `DeviceMotionEvent`:

```bash
python -m http.server 8000
```

To test on a physical phone over your local network, expose port `8000` over HTTPS using a tunnel such as `cloudflared tunnel --url http://localhost:8000` or `ngrok http 8000`.

## Controls

- **Mobile IMU**: Tilt to steer, nudge/flick for linear inertia, and **shake firmly** (`> 13 m/s²`) to jump over holes.
- **Pointer / Touch Drag**: Drag on the board to tilt it; quick flicks inject transient linear inertia; **double-tap** to make the marble jump.
- **Keyboard**: `Arrow` keys or `WASD` to tilt; `Shift + Arrow/WASD` to apply a physical board nudge impulse; **`Space`** to jump.
