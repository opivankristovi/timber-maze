# Timber Maze — Wooden Labyrinth

A zero-dependency, mobile-first single-page web app that uses your smartphone's IMU sensors (`deviceorientation` + `devicemotion`) to guide a steel marble through a tactile wooden labyrinth with real physical forces.

## Physics & Sensor Model

- **Gravity Tilt (`deviceorientation`)**: Inclining your phone tilts the board, applying `(5/7) * g * sin(tilt)` rolling acceleration along the birch playfield. Use **Calibrate Zero** (crosshair button) to tare any comfortable holding angle.
- **Linear Movement Inertia (`devicemotion.acceleration`)**: Lateral phone nudges, shakes, and upward flicks impart real inertial acceleration (`-a_phone`) and normal-force modulation to the marble.
- **Rotational Frame Forces (`devicemotion.rotationRate`)**: Twisting the phone around its screen normal induces centrifugal and Coriolis forces.
- **3D Hole-Rim Gravity Wells**: Approaching a hole's chamfered lip pulls the marble inward down its curved rim before dropping into the pit — allowing real rim-skims and last-second saves.

## Running on Mobile (HTTPS Required for IMU)

Modern mobile browsers (iOS Safari 13+ and Android Chrome) require **HTTPS** (or `http://localhost`) to expose `DeviceOrientationEvent` and `DeviceMotionEvent`:

```bash
# Serve locally on port 8000
python -m http.server 8000
```

To test on a physical phone over your local network, expose port `8000` over HTTPS using a tunnel such as `cloudflared tunnel --url http://localhost:8000` or `ngrok http 8000`, then open the `https://` URL on your phone and tap **Enable Motion & Play**.

## Desktop / Fallback Controls

- **Pointer / Touch Drag**: Drag on the board to tilt it; quick flicks inject transient linear inertia; **double-tap** to make the marble jump.
- **Keyboard**: `Arrow` keys or `WASD` to tilt; `Shift + Arrow/WASD` to apply a physical board nudge impulse; **`Space`** to jump.
- **Mobile Shake**: Shake your phone firmly (`> 13 m/s²`) to launch the marble into a hop/bounce over holes.
