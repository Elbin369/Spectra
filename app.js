'use strict';

/* ═══════════════════════════════════════════════════════════════════
   SPECTRA AI — Gesture Synthesizer Application Logic
   Real-time hand tracking, AR effects, emotion analysis & audio
   ═══════════════════════════════════════════════════════════════════ */

// ── Error Handler ──────────────────────────────────────────────────
window.addEventListener('error', (event) => {
    const status = document.getElementById('viewport-status');
    if (status) {
        status.innerText = "ERR: " + event.message;
        status.style.color = "#ff3344";
    }
    console.error("Window Error Captured:", event.error || event.message);
});


/* ═══════════════════════════════════════════════════════════════════
   1. GLOBALS & CONFIGURATION
   ═══════════════════════════════════════════════════════════════════ */

// Canvas & Video Elements
const videoElement = document.querySelector('.input_video');
const bgCanvas = document.getElementById('bgCanvas');
const mainCanvas = document.getElementById('mainCanvas');
const bgCtx = bgCanvas.getContext('2d');
const ctx = mainCanvas.getContext('2d');

let width = 640;
let height = 360;

// Timing
let time = 0;
let lastTime = performance.now();
let framesThisSecond = 0;
let lastFpsTime = performance.now();
let trackingActive = true;

// Hand Tracking State
let currentHands = [];
let handVelocities = 0;

// Configurable Parameters
let configLineWidth = 3;
let configSparkIntensity = 1.0;
let configVolume = 0.5;
let configMuted = false;

// Drawing State
let configDrawTrigger = 'pinch';   // 'pinch' or 'continuous'
let configDrawMode = 'fading';     // 'fading' or 'persistent'
let configBrushSize = 6;
let strokes = [];                  // Array of strokes: { points: [{x, y, opacity}], color, width }
let currentStroke = null;

// Neon Write Mode State
let neonWriteMode = false;
let neonStrokes = [];
let neonCurrentStroke = null;
let neonGlowSize = 20;
let neonPenWidth = 4;
let neonCursorPos = null;

// Exponential Smoothing Filter (per hand)
let smoothedTips = [{x: 0, y: 0}, {x: 0, y: 0}];
let smoothedInitialized = [false, false];
const SMOOTHING_FACTOR = 0.28;

// Theme Configuration
let currentTheme = 'Rainbow';
const themes = {
    'Rainbow':   (t, index, total) => `hsl(${(t * 100 + index * (360/total)) % 360}, 100%, 60%)`,
    'Cyberpunk': (t, index, total) => (index % 2 === 0) ? '#ff003c' : '#00f0ff',
    'Lava':      (t, index, total) => `hsl(${(10 + (index * 10)) % 40}, 100%, ${50 + Math.sin(t)*10}%)`,
    'Ocean':     (t, index, total) => `hsl(${180 + (index * 20)}, 100%, 60%)`,
    'Galaxy':    (t, index, total) => `hsl(${260 + Math.sin(t*2 + index)*40}, 100%, 65%)`
};

const themeAccents = {
    'Rainbow': '0, 240, 255',
    'Cyberpunk': '255, 0, 60',
    'Lava': '255, 85, 0',
    'Ocean': '0, 210, 255',
    'Galaxy': '153, 0, 255'
};

// Physics Data
let particles = [];
let ripples = [];
const FINGER_TIPS = [4, 8, 12, 16, 20];

// Face Tracking & Emotion State
let faceMesh = null;
let currentFaceLandmarks = null;
let currentEmotion = "NEUTRAL";
let smileIndex = 0;
let mouthOpenIndex = 0;
let eyebrowRaiseIndex = 0;
let emotionMultiplier = 1.0;

// Matrix Background
let matrixColumns = [];
const fontSize = 14;
let maxColumns = 0;

// Audio Nodes
let audioCtx = null;
let humOsc = null;
let humGain = null;


/* ═══════════════════════════════════════════════════════════════════
   2. UI ELEMENT BINDINGS
   ═══════════════════════════════════════════════════════════════════ */

// Telemetry Displays
const uiHands = document.getElementById('tel-hands');
const uiFps = document.getElementById('tel-fps');
const uiSpeed = document.getElementById('tel-speed');
const viewportStatus = document.getElementById('viewport-status');
const systemBadge = document.getElementById('system-badge');

// Face UI Elements
const uiFaceStatus = document.getElementById('tel-face-status');
const uiEmotion = document.getElementById('tel-emotion');
const valSmilePct = document.getElementById('val-smile-pct');
const valOpenPct = document.getElementById('val-open-pct');
const barSmile = document.getElementById('bar-smile');
const barOpen = document.getElementById('bar-open');

// System Clock
setInterval(() => {
    const clock = document.getElementById('clock-display');
    const now = new Date();
    clock.innerText = now.toUTCString().replace('GMT', 'UTC');
}, 1000);


/* ═══════════════════════════════════════════════════════════════════
   3. INITIALIZATION & RESIZE
   ═══════════════════════════════════════════════════════════════════ */

function resize() {
    const parent = mainCanvas.parentElement;
    width = parent.clientWidth || 640;
    height = parent.clientHeight || 360;

    bgCanvas.width = width;
    bgCanvas.height = height;
    mainCanvas.width = width;
    mainCanvas.height = height;

    maxColumns = Math.floor(width / fontSize);
    matrixColumns = new Array(maxColumns).fill(1).map(() => Math.random() * height / fontSize);
}
window.addEventListener('resize', resize);


/* ═══════════════════════════════════════════════════════════════════
   4. UI CONTROL BINDINGS — Sliders, Buttons, Toggles
   ═══════════════════════════════════════════════════════════════════ */

// ── Configuration Sliders ──────────────────────────────────────────
const sliderLinewidth = document.getElementById('slider-linewidth');
const valLinewidth = document.getElementById('val-linewidth');
sliderLinewidth.addEventListener('input', (e) => {
    configLineWidth = parseInt(e.target.value);
    valLinewidth.innerText = configLineWidth + 'px';
});

const sliderParticles = document.getElementById('slider-particles');
const valParticles = document.getElementById('val-particles');
sliderParticles.addEventListener('input', (e) => {
    configSparkIntensity = parseFloat(e.target.value) / 10;
    valParticles.innerText = configSparkIntensity.toFixed(1) + 'x';
});

const sliderVolume = document.getElementById('slider-volume');
const valVolume = document.getElementById('val-volume');
sliderVolume.addEventListener('input', (e) => {
    configVolume = parseFloat(e.target.value) / 100;
    valVolume.innerText = Math.round(configVolume * 100) + '%';
    if (humGain && !configMuted) {
        updateHum(currentHands);
    }
});

// ── Brush Setting Controls ─────────────────────────────────────────
const btnTriggerPinch = document.getElementById('btn-trigger-pinch');
const btnTriggerContinuous = document.getElementById('btn-trigger-continuous');
const btnModeFading = document.getElementById('btn-mode-fading');
const btnModePersistent = document.getElementById('btn-mode-persistent');
const sliderBrushSize = document.getElementById('slider-brushsize');
const valBrushSize = document.getElementById('val-brushsize');
const btnClear = document.getElementById('btn-clear');

btnTriggerPinch.addEventListener('click', () => {
    configDrawTrigger = 'pinch';
    btnTriggerPinch.classList.add('active-btn');
    btnTriggerContinuous.classList.remove('active-btn');
    currentStroke = null;
});

btnTriggerContinuous.addEventListener('click', () => {
    configDrawTrigger = 'continuous';
    btnTriggerContinuous.classList.add('active-btn');
    btnTriggerPinch.classList.remove('active-btn');
    currentStroke = null;
});

btnModeFading.addEventListener('click', () => {
    configDrawMode = 'fading';
    btnModeFading.classList.add('active-btn');
    btnModePersistent.classList.remove('active-btn');
});

btnModePersistent.addEventListener('click', () => {
    configDrawMode = 'persistent';
    btnModePersistent.classList.add('active-btn');
    btnModeFading.classList.remove('active-btn');
});

sliderBrushSize.addEventListener('input', (e) => {
    configBrushSize = parseInt(e.target.value);
    valBrushSize.innerText = configBrushSize + 'px';
});

btnClear.addEventListener('click', () => {
    strokes = [];
    currentStroke = null;
});

// ── Neon Write Controls ────────────────────────────────────────────
const btnNeonToggle = document.getElementById('btn-neonwrite-toggle');
const btnNeonClear = document.getElementById('btn-neonwrite-clear');
const sliderNeonGlow = document.getElementById('slider-neon-glow');
const valNeonGlow = document.getElementById('val-neon-glow');
const sliderNeonPen = document.getElementById('slider-neon-pen');
const valNeonPen = document.getElementById('val-neon-pen');
const neonWriteStatus = document.getElementById('neon-write-status');
const neonWriteCard = document.getElementById('neon-write-card');

btnNeonToggle.addEventListener('click', () => {
    neonWriteMode = !neonWriteMode;
    if (neonWriteMode) {
        btnNeonToggle.innerText = 'Disable Writing';
        btnNeonToggle.classList.add('active-btn');
        neonWriteStatus.innerText = 'ACTIVE';
        neonWriteStatus.style.color = '#00ff80';
        neonWriteCard.style.borderColor = 'rgba(0, 255, 128, 0.3)';
        neonWriteCard.style.boxShadow = '0 0 20px rgba(0, 255, 128, 0.08)';
    } else {
        btnNeonToggle.innerText = 'Enable Writing';
        btnNeonToggle.classList.remove('active-btn');
        neonWriteStatus.innerText = 'OFF';
        neonWriteStatus.style.color = '#6b7394';
        neonWriteCard.style.borderColor = '';
        neonWriteCard.style.boxShadow = '';
        neonCurrentStroke = null;
        neonCursorPos = null;
    }
});

btnNeonClear.addEventListener('click', () => {
    neonStrokes = [];
    neonCurrentStroke = null;
});

sliderNeonGlow.addEventListener('input', (e) => {
    neonGlowSize = parseInt(e.target.value);
    valNeonGlow.innerText = neonGlowSize + 'px';
});

sliderNeonPen.addEventListener('input', (e) => {
    neonPenWidth = parseInt(e.target.value);
    valNeonPen.innerText = neonPenWidth + 'px';
});

// ── System Badge (click to retry camera if denied) ─────────────────
systemBadge.addEventListener('click', () => {
    if (systemBadge.innerText.includes("DENIED")) {
        systemBadge.innerText = "RETRYING...";
        initMediaPipe();
        initFaceMesh();
    }
});

// ── Theme Switcher ─────────────────────────────────────────────────
document.querySelectorAll('.theme-card').forEach(card => {
    card.addEventListener('click', (e) => {
        const targetCard = e.currentTarget;
        document.querySelectorAll('.theme-card').forEach(c => c.classList.remove('active-theme'));
        targetCard.classList.add('active-theme');
        currentTheme = targetCard.getAttribute('data-theme');

        // Update CSS accent color dynamically
        const newRGB = themeAccents[currentTheme] || '0, 220, 255';
        document.documentElement.style.setProperty('--accent-rgb', newRGB);
    });
});

// ── Start Button ───────────────────────────────────────────────────
document.getElementById('startBtn').addEventListener('click', () => {
    document.getElementById('startOverlay').classList.add('hidden');
    viewportStatus.innerText = "STREAM ACTIVE";
    systemBadge.innerText = "ACTIVE";
    systemBadge.style.background = "rgba(0, 240, 255, 0.08)";
    systemBadge.style.borderColor = "rgba(0, 240, 255, 0.2)";
    systemBadge.style.color = "var(--accent)";

    resize();
    initAudio();
    initMediaPipe();
    initFaceMesh();
    requestAnimationFrame(renderLoop);
});

// ── Viewport Control Buttons ───────────────────────────────────────
const btnPause = document.getElementById('btn-pause');
btnPause.addEventListener('click', () => {
    trackingActive = !trackingActive;
    if (trackingActive) {
        btnPause.innerText = "Pause";
        btnPause.classList.remove('active-btn');
        viewportStatus.innerText = "STREAM ACTIVE";
        videoElement.play();
    } else {
        btnPause.innerText = "Resume";
        btnPause.classList.add('active-btn');
        viewportStatus.innerText = "STREAM PAUSED";
        videoElement.pause();
    }
});

const btnMute = document.getElementById('btn-mute');
btnMute.addEventListener('click', () => {
    configMuted = !configMuted;
    if (configMuted) {
        btnMute.innerText = "Unmute";
        btnMute.classList.add('active-btn');
        if (humGain) humGain.gain.setValueAtTime(0, audioCtx.currentTime);
    } else {
        btnMute.innerText = "Mute";
        btnMute.classList.remove('active-btn');
        updateHum(currentHands);
    }
});

const btnFullscreen = document.getElementById('btn-fullscreen');
btnFullscreen.addEventListener('click', () => {
    const container = document.querySelector('.viewport-screen');
    if (!document.fullscreenElement) {
        container.requestFullscreen().then(() => {
            resize();
        }).catch(err => {
            console.error(`Fullscreen request failed: ${err.message}`);
        });
    } else {
        document.exitFullscreen();
    }
});

document.addEventListener('fullscreenchange', () => {
    setTimeout(resize, 100);
});

// ── Audio Frequency Visualizer Bars ────────────────────────────────
const visualizer = document.getElementById('visualizer');
const numBars = 16;
const bars = [];
for (let i = 0; i < numBars; i++) {
    const bar = document.createElement('div');
    bar.className = 'visualizer-bar';
    bar.style.height = '4px';
    visualizer.appendChild(bar);
    bars.push(bar);
}

function updateVisualizer() {
    bars.forEach((bar, idx) => {
        let h = 4;
        if (currentHands.length > 0) {
            const factor = Math.sin(time * 5 + idx * 0.3) * 18 + 22;
            const motionFactor = (handVelocities * 120);
            h = Math.max(4, Math.min(40, factor + motionFactor * (idx % 3 + 1)));
        } else {
            h = Math.max(4, 4 + Math.sin(time * 2 + idx * 0.5) * 5);
        }
        bar.style.height = `${h}px`;
    });
}


/* ═══════════════════════════════════════════════════════════════════
   5. AUDIO ENGINE
   ═══════════════════════════════════════════════════════════════════ */

function initAudio() {
    try {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();

        // Continuous background hum
        humOsc = audioCtx.createOscillator();
        humGain = audioCtx.createGain();

        humOsc.type = 'sine';
        humOsc.frequency.value = 100;
        humGain.gain.value = 0; // Silent until hands detected

        humOsc.connect(humGain);
        humGain.connect(audioCtx.destination);
        humOsc.start();
    } catch(e) {
        console.error("Web Audio API failed", e);
    }
}

function triggerZap() {
    if (!audioCtx || configMuted) return;
    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(800, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(40, audioCtx.currentTime + 0.1);

    gainNode.gain.setValueAtTime(0.5 * configVolume, audioCtx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.1);

    osc.connect(gainNode);
    gainNode.connect(audioCtx.destination);

    osc.start();
    osc.stop(audioCtx.currentTime + 0.15);
}

function updateHum(activeHands) {
    if (!audioCtx || !humGain || configMuted) return;
    if (activeHands.length < 2) {
        humGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.1);
        return;
    }

    // Modulate hum based on index finger distance between hands
    const p1 = activeHands[0][8];
    const p2 = activeHands[1][8];
    const dx = p1.x - p2.x;
    const dy = p1.y - p2.y;
    const dist = Math.sqrt(dx*dx + dy*dy);

    const targetFreq = 100 + (1 - Math.min(dist, 1)) * 300;
    const targetVolume = (0.05 + (1 - Math.min(dist, 1)) * 0.15) * configVolume;

    humOsc.frequency.setTargetAtTime(targetFreq, audioCtx.currentTime, 0.1);
    humGain.gain.setTargetAtTime(targetVolume, audioCtx.currentTime, 0.1);
}


/* ═══════════════════════════════════════════════════════════════════
   6. MATH & STATE LOGIC
   ═══════════════════════════════════════════════════════════════════ */

function getDist(p1, p2) {
    return Math.hypot(p1.x - p2.x, p1.y - p2.y);
}

function mapToCanvas(point) {
    return { x: point.x * width, y: point.y * height };
}

let lastPinchState = [false, false];

function detectGestures() {
    const listFist = document.getElementById('gesture-fist');
    const listOpen = document.getElementById('gesture-open');
    const listPinch = document.getElementById('gesture-pinch');

    if (!currentHands.length) {
        listFist.classList.remove('gesture-detected');
        listOpen.classList.remove('gesture-detected');
        listPinch.classList.remove('gesture-detected');
        return;
    }

    let pinchingDetected = false;
    currentHands.forEach((hand, idx) => {
        const thumb = hand[4];
        const index = hand[8];
        const dist = getDist(thumb, index);
        const isPinching = dist < 0.05;

        if (isPinching) {
            pinchingDetected = true;
            if (!lastPinchState[idx]) {
                const midpoint = {
                    x: (thumb.x + index.x) / 2,
                    y: (thumb.y + index.y) / 2
                };
                const canvasMidpoint = mapToCanvas(midpoint);
                createShockwave(canvasMidpoint, themes[currentTheme](time, 1, 1));
                createParticles(canvasMidpoint, themes[currentTheme](time, 1, 1), 15);
                triggerZap();
            }
        }
        lastPinchState[idx] = isPinching;
    });

    if (pinchingDetected) {
        listPinch.classList.add('gesture-detected');
        listFist.classList.remove('gesture-detected');
        listOpen.classList.remove('gesture-detected');
    } else {
        listPinch.classList.remove('gesture-detected');

        const spread = getDist(currentHands[0][8], currentHands[0][20]);
        let spreadPct = Math.min(Math.round(spread * 300), 100);

        if (spreadPct > 50) {
            listOpen.classList.add('gesture-detected');
            listFist.classList.remove('gesture-detected');
        } else {
            listFist.classList.add('gesture-detected');
            listOpen.classList.remove('gesture-detected');
        }
    }
}


/* ═══════════════════════════════════════════════════════════════════
   7. EFFECTS & PHYSICS ENGINE
   ═══════════════════════════════════════════════════════════════════ */

function createParticles(pos, color, count = 3) {
    const multiplier = (typeof emotionMultiplier !== 'undefined') ? emotionMultiplier : 1.0;
    const finalCount = Math.max(1, Math.round(count * configSparkIntensity * multiplier));
    for (let i = 0; i < finalCount; i++) {
        particles.push({
            x: pos.x,
            y: pos.y,
            vx: (Math.random() - 0.5) * 8 * multiplier,
            vy: (Math.random() - 0.5) * 8 * multiplier,
            life: 1.0,
            color: color,
            size: Math.random() * 3 + 1
        });
    }
}

function drawBackground() {
    bgCtx.clearRect(0, 0, width, height);
    if (videoElement && videoElement.readyState >= 2) {
        bgCtx.drawImage(videoElement, 0, 0, width, height);
    }
}

function drawStrokes() {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    strokes.forEach((stroke) => {
        if (stroke.points.length < 2) return;

        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.shadowBlur = 10;
        ctx.shadowColor = stroke.color;

        for (let i = 0; i < stroke.points.length - 1; i++) {
            const p1 = stroke.points[i];
            const p2 = stroke.points[i+1];

            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);

            ctx.strokeStyle = stroke.color;
            ctx.lineWidth = stroke.width;

            if (configDrawMode === 'fading') {
                ctx.globalAlpha = (p1.opacity + p2.opacity) / 2;
            } else {
                ctx.globalAlpha = 1.0;
            }

            ctx.stroke();
        }
    });

    ctx.restore();
}

function drawNeonStrokes() {
    if (neonStrokes.length === 0 && !neonCursorPos) return;

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Draw all neon strokes with heavy glow
    neonStrokes.forEach((stroke) => {
        if (stroke.points.length < 2) return;

        // Outer glow layer
        ctx.shadowBlur = neonGlowSize;
        ctx.shadowColor = stroke.color;
        ctx.strokeStyle = stroke.color;
        ctx.lineWidth = stroke.width + 2;
        ctx.globalAlpha = 0.4;

        ctx.beginPath();
        ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
        for (let i = 1; i < stroke.points.length; i++) {
            ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
        }
        ctx.stroke();

        // Core bright line
        ctx.shadowBlur = neonGlowSize / 2;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = stroke.width;
        ctx.globalAlpha = 0.9;

        ctx.beginPath();
        ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
        for (let i = 1; i < stroke.points.length; i++) {
            ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
        }
        ctx.stroke();
    });

    // Draw glowing cursor at index finger position
    if (neonCursorPos && neonWriteMode) {
        const cursorColor = themes[currentTheme](time, 0, 1);
        const pulse = 1 + Math.sin(time * 6) * 0.3;

        // Outer glow
        ctx.globalAlpha = 0.3;
        ctx.beginPath();
        ctx.arc(neonCursorPos.x, neonCursorPos.y, (12 + neonGlowSize * 0.3) * pulse, 0, Math.PI * 2);
        ctx.fillStyle = cursorColor;
        ctx.shadowBlur = neonGlowSize * 1.5;
        ctx.shadowColor = cursorColor;
        ctx.fill();

        // Inner bright dot
        ctx.globalAlpha = 0.95;
        ctx.beginPath();
        ctx.arc(neonCursorPos.x, neonCursorPos.y, 5 * pulse, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.shadowBlur = neonGlowSize;
        ctx.shadowColor = cursorColor;
        ctx.fill();
    }

    ctx.restore();
}

function updateStrokes() {
    const decayRate = 0.007;

    for (let s = strokes.length - 1; s >= 0; s--) {
        const stroke = strokes[s];

        if (configDrawMode === 'fading') {
            for (let p = stroke.points.length - 1; p >= 0; p--) {
                stroke.points[p].opacity -= decayRate;
                if (stroke.points[p].opacity <= 0) {
                    stroke.points.splice(p, 1);
                }
            }
        }

        if (stroke.points.length === 0) {
            strokes.splice(s, 1);
        }
    }
}

function createShockwave(pos, color) {
    ripples.push({
        x: pos.x,
        y: pos.y,
        radius: 0,
        maxRadius: 150 + Math.random() * 100,
        life: 1.0,
        color: color
    });
}

function updatePhysics() {
    // Particles
    for (let i = particles.length - 1; i >= 0; i--) {
        let p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.97;
        p.vy *= 0.97;
        p.life -= 0.02;

        if (p.life <= 0) {
            particles.splice(i, 1);
        } else {
            ctx.save();
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
            ctx.fillStyle = p.color;
            ctx.shadowBlur = 10;
            ctx.shadowColor = p.color;
            ctx.globalAlpha = p.life;
            ctx.fill();
            ctx.restore();
        }
    }

    // Shockwave Ripples
    for (let i = ripples.length - 1; i >= 0; i--) {
        let r = ripples[i];
        r.radius += (r.maxRadius - r.radius) * 0.1;
        r.life -= 0.03;

        if (r.life <= 0) {
            ripples.splice(i, 1);
        } else {
            ctx.save();
            ctx.beginPath();
            ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
            ctx.strokeStyle = r.color;
            ctx.lineWidth = 4 * r.life;
            ctx.globalAlpha = r.life;
            ctx.stroke();
            ctx.restore();
        }
    }
    ctx.globalAlpha = 1.0;
}


/* ═══════════════════════════════════════════════════════════════════
   8. LIGHTNING ARC RENDERER
   ═══════════════════════════════════════════════════════════════════ */

function drawLightning(ctx, p1, p2, baseColor, baseWidth, time, idx) {
    const dist = getDist(p1, p2);
    if (dist < 10) return;

    const segments = Math.max(8, Math.floor(dist / 20));

    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy);

    const nx = dx / len;
    const ny = dy / len;
    const px = -ny;
    const py = nx;

    const points = [p1];

    // Proximity factor: closer hands = stronger arcs
    const proximity = Math.max(0.1, 1 - Math.min(1, Math.max(0, dist - 150) / 350));
    const maxDisplacement = Math.min(45, dist * 0.25) * proximity;

    for (let i = 1; i < segments; i++) {
        const t = i / segments;
        const bx = p1.x + dx * t;
        const by = p1.y + dy * t;

        const envelope = Math.sin(t * Math.PI);

        const speedMult = (typeof emotionMultiplier !== 'undefined') ? emotionMultiplier : 1.0;
        const wave = Math.sin(time * (35 * speedMult) + t * 15) * (maxDisplacement * 0.45);
        const jitter = (Math.random() - 0.5) * (maxDisplacement * 0.7);

        const displacement = (wave + jitter) * envelope;

        points.push({
            x: bx + px * displacement,
            y: by + py * displacement
        });
    }
    points.push(p2);

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Gradient along the arc
    let grad = ctx.createLinearGradient(p1.x, p1.y, p2.x, p2.y);
    grad.addColorStop(0, themes[currentTheme](time, idx, 5));
    grad.addColorStop(0.5, themes[currentTheme](time, idx + 1, 5));
    grad.addColorStop(1, themes[currentTheme](time, idx + 2, 5));

    // 1. Wide neon glow sheath
    ctx.shadowBlur = 15 + proximity * 20;
    ctx.shadowColor = baseColor;
    ctx.strokeStyle = grad;
    ctx.lineWidth = baseWidth * (2.5 + proximity * 2.5);
    ctx.globalAlpha = 0.12 + proximity * 0.18;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
        ctx.lineTo(points[i].x, points[i].y);
    }
    ctx.stroke();

    // 2. Tighter glowing stroke
    ctx.lineWidth = baseWidth * (1.2 + proximity * 1.0);
    ctx.globalAlpha = 0.55 + proximity * 0.3;
    ctx.stroke();

    // 3. Hot white inner core
    ctx.shadowBlur = 4;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1.2, baseWidth * (0.4 + proximity * 0.5));
    ctx.globalAlpha = 0.95;
    ctx.stroke();

    // 4. Electric discharge branches
    if (proximity > 0.35 && Math.random() < 0.12 * proximity) {
        const branchStartIdx = Math.floor(Math.random() * (points.length - 2)) + 1;
        const startPt = points[branchStartIdx];

        const angle = Math.atan2(dy, dx) + (Math.random() - 0.5) * Math.PI * 0.8;
        const branchLength = (15 + Math.random() * 30) * proximity;

        const bx = startPt.x + Math.cos(angle) * branchLength;
        const by = startPt.y + Math.sin(angle) * branchLength;

        ctx.beginPath();
        ctx.moveTo(startPt.x, startPt.y);
        ctx.lineTo(bx, by);
        ctx.strokeStyle = baseColor;
        ctx.lineWidth = baseWidth * 0.8;
        ctx.globalAlpha = 0.5;
        ctx.stroke();

        ctx.lineWidth = baseWidth * 0.25;
        ctx.strokeStyle = '#ffffff';
        ctx.globalAlpha = 0.85;
        ctx.stroke();
    }

    // 5. Energy charge packets flowing along the arc
    const numPackets = 1 + Math.floor(proximity * 2);
    for (let p = 0; p < numPackets; p++) {
        const phaseOffset = p * (1 / numPackets);
        const progress = (time * (1.0 + proximity * 1.0) + phaseOffset) % 1.0;

        const particleIndex = Math.floor(progress * (points.length - 1));
        const nextIndex = Math.min(particleIndex + 1, points.length - 1);
        const subT = (progress * (points.length - 1)) - particleIndex;

        const pX = points[particleIndex].x + (points[nextIndex].x - points[particleIndex].x) * subT;
        const pY = points[particleIndex].y + (points[nextIndex].y - points[particleIndex].y) * subT;

        ctx.beginPath();
        ctx.arc(pX, pY, baseWidth * (1.2 + proximity * 1.8) + Math.sin(time * 12 + p) * 1.5, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.shadowBlur = 10 + proximity * 12;
        ctx.shadowColor = baseColor;
        ctx.globalAlpha = 0.85 + proximity * 0.15;
        ctx.fill();

        // Emit sparks from charge packets
        if (Math.random() < 0.18 * configSparkIntensity) {
            particles.push({
                x: pX,
                y: pY,
                vx: (Math.random() - 0.5) * 6,
                vy: (Math.random() - 0.5) * 6,
                life: 0.8,
                color: baseColor,
                size: Math.random() * 2 + 1
            });
        }
    }

    ctx.restore();
}


/* ═══════════════════════════════════════════════════════════════════
   9. MAIN RENDER PIPELINE
   ═══════════════════════════════════════════════════════════════════ */

function renderLoop(timestamp) {
    requestAnimationFrame(renderLoop);
    if (!trackingActive) return;

    let dt = (timestamp - lastTime) / 1000;
    lastTime = timestamp;
    time += dt;

    // FPS Counter
    framesThisSecond++;
    if (timestamp > lastFpsTime + 1000) {
        uiFps.innerText = framesThisSecond;
        framesThisSecond = 0;
        lastFpsTime = timestamp;
    }

    drawBackground();
    updateVisualizer();
    updateStrokes();

    // Motion blur trail
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
    ctx.fillRect(0, 0, width, height);

    ctx.globalCompositeOperation = 'screen';
    updatePhysics();
    drawStrokes();
    drawNeonStrokes();

    if (currentHands.length > 0) {
        currentHands.forEach((hand, handIndex) => {
            const glowColor = themes[currentTheme](time, handIndex, 2);

            // Draw skeleton connectors
            drawConnectors(ctx, hand, HAND_CONNECTIONS, {
                color: glowColor,
                lineWidth: configLineWidth
            });

            // Draw fingertip landmarks with neon bloom
            ctx.shadowBlur = 15;
            ctx.shadowColor = glowColor;

            FINGER_TIPS.forEach((tipIndex, idx) => {
                const pt = mapToCanvas(hand[tipIndex]);
                const tipCol = themes[currentTheme](time, idx, FINGER_TIPS.length);

                ctx.beginPath();
                ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
                ctx.fillStyle = '#fff';
                ctx.fill();
            });
            ctx.shadowBlur = 0;
        });

        // Cross-hand lightning arcs
        if (currentHands.length >= 2) {
            const h1 = currentHands[0];
            const h2 = currentHands[1];

            FINGER_TIPS.forEach((tipIndex, idx) => {
                const pt1 = mapToCanvas(h1[tipIndex]);
                const pt2 = mapToCanvas(h2[tipIndex]);
                const col = themes[currentTheme](time, idx, FINGER_TIPS.length);

                drawLightning(ctx, pt1, pt2, col, configLineWidth, time, idx);
            });
        }
        detectGestures();
    } else {
        detectGestures();
    }

    ctx.globalCompositeOperation = 'source-over';
}


/* ═══════════════════════════════════════════════════════════════════
   10. FACE MESH & EMOTION DETECTION
   ═══════════════════════════════════════════════════════════════════ */

function initFaceMesh() {
    const status = document.getElementById('viewport-status');
    if (typeof FaceMesh === 'undefined') {
        console.error("FaceMesh is undefined in global scope!");
        if (status) {
            status.innerText = "ERR: FaceMesh lib missing";
            status.style.color = "#ff3344";
        }
        uiFaceStatus.innerText = "LIB ERROR";
        uiFaceStatus.style.color = "#ff3344";
        return;
    }

    try {
        faceMesh = new FaceMesh({locateFile: (file) => {
            return `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh@0.4/${file}`;
        }});

        faceMesh.setOptions({
            maxNumFaces: 1,
            refineLandmarks: true,
            minDetectionConfidence: 0.5,
            minTrackingConfidence: 0.5
        });

        faceMesh.onResults((results) => {
            if (!trackingActive) return;

            if (results.multiFaceLandmarks && results.multiFaceLandmarks.length > 0) {
                currentFaceLandmarks = results.multiFaceLandmarks[0];
                uiFaceStatus.innerText = "ACTIVE";
                uiFaceStatus.style.color = "#00ff80";

                analyzeEmotion(currentFaceLandmarks);
            } else {
                currentFaceLandmarks = null;
                uiFaceStatus.innerText = "OFFLINE";
                uiFaceStatus.style.color = "#6b7394";
                currentEmotion = "NEUTRAL";
                smileIndex = 0;
                mouthOpenIndex = 0;
                eyebrowRaiseIndex = 0;
                emotionMultiplier = 1.0;
                updateFaceUI();
            }
        });
    } catch (e) {
        console.error("Error creating FaceMesh:", e);
        if (status) {
            status.innerText = "ERR: " + e.message;
            status.style.color = "#ff3344";
        }
    }
}

function analyzeEmotion(landmarks) {
    const eyeDist = getDist(landmarks[33], landmarks[263]);
    if (eyeDist === 0) return;

    // Mouth dimensions
    const mouthWidth = getDist(landmarks[61], landmarks[291]);
    const mouthHeight = getDist(landmarks[13], landmarks[14]);

    // Smile calculation
    const lipY = (landmarks[13].y + landmarks[14].y) / 2;
    const cornerY = (landmarks[61].y + landmarks[291].y) / 2;
    const smileValue = (lipY - cornerY) / eyeDist;

    // Open mouth calculation
    const openValue = mouthHeight / eyeDist;

    // Eyebrow raise calculation
    const browDist = (getDist(landmarks[70], landmarks[159]) + getDist(landmarks[300], landmarks[386])) / 2;
    const browValue = browDist / eyeDist;

    // Eye open/squint calculation
    const eyeHeight = (getDist(landmarks[159], landmarks[145]) + getDist(landmarks[386], landmarks[374])) / 2;
    const eyeOpenValue = eyeHeight / eyeDist;

    // Map metrics to percentages
    smileIndex = Math.max(0, Math.min(100, Math.round((smileValue - 0.015) * 650)));

    // Frown calculation
    const frownValue = (cornerY - lipY) / eyeDist;
    const frownIndex = Math.max(0, Math.min(100, Math.round((frownValue - 0.005) * 650)));

    mouthOpenIndex = Math.max(0, Math.min(100, Math.round((openValue - 0.02) * 400)));
    eyebrowRaiseIndex = Math.max(0, Math.min(100, Math.round((browValue - 0.32) * 850)));

    // Emotion Classification
    if (smileIndex > 45 && mouthOpenIndex > 30) {
        currentEmotion = "EXCITED";
    } else if (smileIndex > 35) {
        currentEmotion = "HAPPY";
    } else if (frownIndex > 25 && eyeOpenValue < 0.09) {
        currentEmotion = "CRYING";
    } else if (frownIndex > 20) {
        currentEmotion = "SAD";
    } else {
        currentEmotion = "NEUTRAL";
    }

    updateFaceUI();
}

function updateFaceUI() {
    if (!uiEmotion) return;
    uiEmotion.innerText = currentEmotion;
    valSmilePct.innerText = smileIndex + "%";
    valOpenPct.innerText = mouthOpenIndex + "%";
    barSmile.style.width = smileIndex + "%";
    barOpen.style.width = mouthOpenIndex + "%";

    // Emotion-reactive color and intensity
    if (currentEmotion === "HAPPY") {
        uiEmotion.style.color = "#ffe600";
        emotionMultiplier = 1.35;
    } else if (currentEmotion === "EXCITED") {
        uiEmotion.style.color = "#ff00e0";
        emotionMultiplier = 1.75;
    } else if (currentEmotion === "SAD") {
        uiEmotion.style.color = "#00d2ff";
        emotionMultiplier = 0.7;
    } else if (currentEmotion === "CRYING") {
        uiEmotion.style.color = "#0055ff";
        emotionMultiplier = 0.55;
    } else {
        uiEmotion.style.color = "var(--accent)";
        emotionMultiplier = 1.0;
    }
}


/* ═══════════════════════════════════════════════════════════════════
   11. MEDIAPIPE INITIALIZATION
   ═══════════════════════════════════════════════════════════════════ */

function initMediaPipe() {
    const hands = new Hands({locateFile: (file) => {
        return `https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4/${file}`;
    }});

    hands.setOptions({
        maxNumHands: 2,
        modelComplexity: 1,
        minDetectionConfidence: 0.75,
        minTrackingConfidence: 0.75
    });

    hands.onResults((results) => {
        if (!audioCtx) return;

        uiHands.innerText = results.multiHandLandmarks ? results.multiHandLandmarks.length : 0;

        // Calculate hand velocity
        if (currentHands.length > 0 && results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
            let vSum = 0;
            const oldP = currentHands[0][8];
            const newP = results.multiHandLandmarks[0][8];
            if (oldP && newP) {
                vSum += getDist(oldP, newP);
                handVelocities = vSum;
                uiSpeed.innerText = (handVelocities * 100).toFixed(2);
            }
        } else {
            handVelocities = 0;
            uiSpeed.innerText = "0.00";
        }

        currentHands = results.multiHandLandmarks || [];
        updateHum(currentHands);

        // Process drawing strokes
        if (currentHands.length > 0) {
            currentHands.forEach((hand, handIndex) => {
                const tipPoint = mapToCanvas(hand[8]);

                // Exponential moving average smoothing
                if (!smoothedInitialized[handIndex]) {
                    smoothedTips[handIndex].x = tipPoint.x;
                    smoothedTips[handIndex].y = tipPoint.y;
                    smoothedInitialized[handIndex] = true;
                } else {
                    smoothedTips[handIndex].x = smoothedTips[handIndex].x * (1 - SMOOTHING_FACTOR) + tipPoint.x * SMOOTHING_FACTOR;
                    smoothedTips[handIndex].y = smoothedTips[handIndex].y * (1 - SMOOTHING_FACTOR) + tipPoint.y * SMOOTHING_FACTOR;
                }

                // Neon Write mode: index finger draws continuously
                if (neonWriteMode && handIndex === 0) {
                    neonCursorPos = { x: smoothedTips[0].x, y: smoothedTips[0].y };

                    const indexTip = hand[8];
                    const indexPIP = hand[6];
                    const indexFingerExtended = indexTip.y < indexPIP.y;

                    if (indexFingerExtended) {
                        if (!neonCurrentStroke) {
                            neonCurrentStroke = {
                                points: [],
                                color: themes[currentTheme](time, 0, 1),
                                width: neonPenWidth
                            };
                            neonStrokes.push(neonCurrentStroke);
                        }
                        neonCurrentStroke.points.push({
                            x: smoothedTips[0].x,
                            y: smoothedTips[0].y
                        });
                    } else {
                        // Finger curled — lift pen
                        neonCurrentStroke = null;
                    }
                }

                // Normal drawing (only when neon write is off)
                if (!neonWriteMode) {
                    let isDrawing = false;
                    if (configDrawTrigger === 'continuous') {
                        isDrawing = true;
                    } else if (configDrawTrigger === 'pinch') {
                        const dist = getDist(hand[4], hand[8]);
                        isDrawing = dist < 0.05;
                    }

                    if (isDrawing) {
                        if (!currentStroke) {
                            currentStroke = {
                                points: [],
                                color: themes[currentTheme](time, handIndex, 2),
                                width: configBrushSize
                            };
                            strokes.push(currentStroke);
                        }
                        currentStroke.points.push({
                            x: smoothedTips[handIndex].x,
                            y: smoothedTips[handIndex].y,
                            opacity: 1.0
                        });

                        // Emit drawing sparks
                        if (Math.random() < 0.3) {
                            createParticles(smoothedTips[handIndex], themes[currentTheme](time, handIndex, 2), 2);
                        }
                    } else {
                        currentStroke = null;
                    }
                }
            });
        } else {
            smoothedInitialized[0] = false;
            smoothedInitialized[1] = false;
            currentStroke = null;
            neonCurrentStroke = null;
            neonCursorPos = null;
        }
    });

    // Start Camera
    const camera = new Camera(videoElement, {
        onFrame: async () => {
            if (trackingActive) {
                try {
                    await hands.send({image: videoElement});
                } catch (e) {
                    console.error("Hands detection error:", e);
                }

                try {
                    if (faceMesh) {
                        await faceMesh.send({image: videoElement});
                    }
                } catch (e) {
                    console.error("FaceMesh detection error:", e);
                }
            }
        },
        width: 1280,
        height: 720,
        facingMode: 'user'
    });

    camera.start().then(() => {
        viewportStatus.innerText = "STREAM ACTIVE";
        systemBadge.innerText = "ACTIVE";
        systemBadge.style.background = "rgba(0, 255, 128, 0.08)";
        systemBadge.style.borderColor = "rgba(0, 255, 128, 0.2)";
        systemBadge.style.color = "#00ff80";
    }).catch((err) => {
        console.error("Camera access failed:", err);
        viewportStatus.innerText = "CAMERA BLOCKED";
        systemBadge.innerText = "DENIED";
        systemBadge.style.background = "rgba(255, 60, 0, 0.08)";
        systemBadge.style.borderColor = "rgba(255, 60, 0, 0.2)";
        systemBadge.style.color = "#ff3344";
    });
}
