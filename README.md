# 🌌 Spectra AI // Gesture Synthesizer

Spectra AI is a futuristic, highly interactive, real-time creative coding and audio synthesis web application. Powered by **MediaPipe Hands** and **Face Mesh**, it translates physical hand gestures, distance parameters, and facial expressions into beautiful neon visuals, particle physics, electric lightning arcs, and modulated synthesizer audio directly in the browser.

---

## 🚀 Key Features

*   **Real-Time Hand Tracking & Gesture Recognition:** Tracks up to two hands simultaneously, recognizing open hands, closed fists, and pinch gestures.
*   **Aura Profiles & Neon Trails:** Features a dual-layered drawing brush. In standard mode, you can pinch your fingers to paint glowing, fading trails or solid lines.
*   **Cross-Hand Lightning Arcs:** Spawns crackling, dynamic electric discharges between your fingertips when using both hands, modulating frequency and intensity as your hands move closer or further apart.
*   **Interactive Audio Synthesizer:**
    *   **Continuous Dual-Hand Hum:** Uses the **Web Audio API** to generate a continuous synthesizer tone that changes its pitch and volume dynamically based on the distance between your index fingers.
    *   **Pinch Shockwave (Zap):** Triggers a high-frequency sawtooth sound wave sweep that ramps exponentially downwards upon pinching, creating an audio-visual "zap."
    *   **Frequency Visualizer:** A responsive 16-bar frequency visualizer reacting directly to your hand motion speed.
*   **Emotion Parser:** Uses face landmarks to calculate eyebrow raises, mouth opening ratios, and smile percentages. It classifies your current mood (Happy, Excited, Sad, Crying, Neutral) and adjusts the visual spark generation intensity and accent colors dynamically!
*   **Neon Write Mode:** Write text or draw sketches persistently in the air using your index finger. Curl your finger to lift the pen, and extend it to resume writing.
*   **Theming & Visual Customization:** Switch between 5 high-fidelity cyberpunk and cosmic color profiles: *Rainbow*, *Cyberpunk*, *Lava*, *Ocean*, and *Galaxy*.

---

## 🛠️ Built With

*   **Core:** HTML5, CSS3, Modern Vanilla JavaScript (ES6+).
*   **Sensing & Computer Vision:**
    *   [MediaPipe Hands](https://github.com/google/mediapipe) (v0.4 via CDN)
    *   [MediaPipe Face Mesh](https://github.com/google/mediapipe) (v0.4 via CDN)
*   **Audio Synthesis:** Web Audio API (Synthesizers, Gain Nodes, and Oscillator Nodes).
*   **Graphics & Physics:** HTML5 Canvas 2D API with dynamic compositing (`screen` blend mode), shadow-blur filters, and custom particle engines.
*   **Icons:** [Lucide Icons](https://lucide.dev/).

---

## 📖 Quick Guide

| Action | Control / Interaction | Description |
| :--- | :--- | :--- |
| **👌 Pinch Fingers** | Thumb + Index touch | Draw glowing trails or trigger shockwave ripples. |
| **🤲 Dual Hands** | Both hands in view | Spawns electric lightning arcs between matching fingertips. |
| **↕️ Distance Control** | Bring hands closer/further | Modulates synthesizer frequency and hum volume. |
| **😊 Facial Expressions** | Smile, frown, open mouth | Alters UI color accents and particle release counts (Excited = 1.75x particles, Crying = 0.55x). |
| **✍️ Neon Write** | Toggle "Enable Writing" | Write persistent air-text using your index finger (Extended = Draw, Curled = Lift). |

---

## ⚙️ How to Run Locally

Due to browser security protocols, **webcam access is restricted on raw `file://` URLs**. To run Spectra AI, you must serve it via a local HTTP server:

### Option 1: VS Code Live Server (Recommended)
1. Open the project folder in VS Code.
2. Click **Go Live** in the status bar (requires the *Live Server* extension).
3. The app will launch automatically at `http://127.0.0.1:5500/index.html`.

### Option 2: Python HTTP Server
If you have Python installed, open your command terminal in the project directory and run:
```bash
# Python 3
python -m http.server 8000
```
Then navigate to `http://localhost:8000` in your web browser.

### Option 3: Node.js (http-server)
If you have Node.js installed, run:
```bash
npx http-server .
```
Then navigate to the URL provided in your console (usually `http://localhost:8080`).

---

## 🧠 Technical Highlights

### 1. Motion Smoothing
To eliminate webcam noise and tracking jitter, Spectra AI utilizes an **Exponential Moving Average (EMA)** filter to smooth the coordinates of your fingertips:
```js
smoothedX = (smoothedX * (1 - α)) + (rawX * α); // α = 0.28
```

### 2. Dual-Layer Canvas Renderer
*   **`bgCanvas`:** Constantly captures and draws the webcam stream frame-by-frame.
*   **`mainCanvas`:** Operates on a `screen` composite operation overlaying the drawing strokes, lightning vectors, ripples, and particles with heavy CSS/Canvas shadow-blurs to yield high-luminosity neon bloom.

### 3. Dynamic Lightning Arcs
The lightning effect divides the distance between fingertips into dynamic, sine-waved segments with randomized jitter offsets relative to the speed multiplier (which itself is scaled by the face emotion analysis).

---

Developed with 💜 for interactive web experiences. Initialize sensors and start synthesizing!
