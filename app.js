const state = {
  port: null,
  reader: null,
  inputDone: null,
  keepReading: false,
  demoTimer: null,
  connected: false,
  sessionActive: false,
  sessionStart: 0,
  elapsedBeforePause: 0,
  pain: 2,
  lastDataAt: 0,
  lastSampleSecond: Date.now(),
  samplesThisSecond: 0,
  sampleRate: 0,
  repPhase: "low",
  reps: 0,
  bestRom: 90,
  strengthSum: 0,
  strengthCount: 0,
  history: [],
  romHistory: [],
  serialLines: [],
  data: {
    x: 0,
    y: 0,
    z: 0,
    strength: 0,
    servo: 90
  }
};

const el = {
  baudRate: document.querySelector("#baudRate"),
  connectBtn: document.querySelector("#connectBtn"),
  demoBtn: document.querySelector("#demoBtn"),
  connectionDot: document.querySelector("#connectionDot"),
  connectionLabel: document.querySelector("#connectionLabel"),
  lastLine: document.querySelector("#lastLine"),
  signalText: document.querySelector("#signalText"),
  heroRomValue: document.querySelector("#heroRomValue"),
  servoValue: document.querySelector("#servoValue"),
  romGauge: document.querySelector("#romGauge"),
  targetValue: document.querySelector("#targetValue"),
  romStatus: document.querySelector("#romStatus"),
  repValue: document.querySelector("#repValue"),
  qualityValue: document.querySelector("#qualityValue"),
  qualityHint: document.querySelector("#qualityHint"),
  timeValue: document.querySelector("#timeValue"),
  coachText: document.querySelector("#coachText"),
  xValue: document.querySelector("#xValue"),
  yValue: document.querySelector("#yValue"),
  zValue: document.querySelector("#zValue"),
  strengthValue: document.querySelector("#strengthValue"),
  sampleRateText: document.querySelector("#sampleRateText"),
  safetyTitle: document.querySelector("#safetyTitle"),
  safetyBadge: document.querySelector("#safetyBadge"),
  streamCheck: document.querySelector("#streamCheck"),
  rangeCheck: document.querySelector("#rangeCheck"),
  motionCheck: document.querySelector("#motionCheck"),
  painCheck: document.querySelector("#painCheck"),
  painInput: document.querySelector("#painInput"),
  painValue: document.querySelector("#painValue"),
  scoreValue: document.querySelector("#scoreValue"),
  bestRomValue: document.querySelector("#bestRomValue"),
  avgStrengthValue: document.querySelector("#avgStrengthValue"),
  stabilityValue: document.querySelector("#stabilityValue"),
  serialLog: document.querySelector("#serialLog"),
  clearLogBtn: document.querySelector("#clearLogBtn"),
  startSessionBtn: document.querySelector("#startSessionBtn"),
  resetSessionBtn: document.querySelector("#resetSessionBtn"),
  motionChart: document.querySelector("#motionChart"),
  romChart: document.querySelector("#romChart")
};

const SERIAL_RE = /X=(-?\d+)\s+Y=(-?\d+)\s+Z=(-?\d+)\s+Strength=(-?\d+)\s+Servo=(-?\d+)/i;

function parseSerialLine(line) {
  const match = line.match(SERIAL_RE);
  if (!match) return null;

  return {
    x: Number(match[1]),
    y: Number(match[2]),
    z: Number(match[3]),
    strength: Number(match[4]),
    servo: Number(match[5])
  };
}

async function connectSerial() {
  if (state.connected && state.port) {
    await disconnectSerial();
    return;
  }

  if (!("serial" in navigator)) {
    setConnection("warning", "Web Serial not supported");
    appendLog("Web Serial API is not available. Use Chrome or Edge on localhost.");
    return;
  }

  stopDemoMode();

  try {
    state.port = await navigator.serial.requestPort();
    await state.port.open({ baudRate: Number(el.baudRate.value) });

    setConnection("online", "Connected");
    el.connectBtn.textContent = "Disconnect";
    state.connected = true;
    state.keepReading = true;
    readSerialLoop();
  } catch (error) {
    setConnection("warning", "Connection failed");
    appendLog(`Connection error: ${error.message}`);
  }
}

async function disconnectSerial() {
  state.keepReading = false;

  try {
    if (state.reader) {
      await state.reader.cancel();
      state.reader.releaseLock();
    }
  } catch (error) {
    appendLog(`Reader close warning: ${error.message}`);
  }

  try {
    if (state.inputDone) await state.inputDone.catch(() => {});
    if (state.port) await state.port.close();
  } catch (error) {
    appendLog(`Port close warning: ${error.message}`);
  }

  state.reader = null;
  state.inputDone = null;
  state.port = null;
  state.connected = false;
  setConnection("offline", "Disconnected");
  el.connectBtn.textContent = "Connect Device";
}

async function readSerialLoop() {
  const decoder = new TextDecoderStream();
  state.inputDone = state.port.readable.pipeTo(decoder.writable);
  state.reader = decoder.readable.getReader();
  let buffer = "";

  try {
    while (state.keepReading) {
      const { value, done } = await state.reader.read();
      if (done) break;
      buffer += value;
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || "";
      lines.forEach(handleSerialLine);
    }
  } catch (error) {
    if (state.keepReading) {
      setConnection("warning", "Serial interrupted");
      appendLog(`Read error: ${error.message}`);
    }
  }
}

function handleSerialLine(rawLine) {
  const line = rawLine.trim();
  if (!line) return;

  appendLog(line);
  el.lastLine.textContent = line;

  const parsed = parseSerialLine(line);
  if (!parsed) {
    setConnection("warning", "Waiting for valid data");
    el.signalText.textContent = "Invalid line";
    return;
  }

  state.data = parsed;
  state.lastDataAt = Date.now();
  state.samplesThisSecond += 1;
  state.history.push(parsed);
  state.romHistory.push(parsed.servo);
  if (state.history.length > 140) state.history.shift();
  if (state.romHistory.length > 120) state.romHistory.shift();

  state.bestRom = Math.max(state.bestRom, parsed.servo);
  state.strengthSum += parsed.strength;
  state.strengthCount += 1;

  detectRep(parsed.servo);
  updateDashboard();
}

function detectRep(angle) {
  if (!state.sessionActive) return;

  if (state.repPhase === "low" && angle >= 90) {
    state.repPhase = "high";
  }

  if (state.repPhase === "high" && angle <= 45) {
    state.reps += 1;
    state.repPhase = "low";
  }
}

function appendLog(line) {
  state.serialLines.push(line);
  if (state.serialLines.length > 40) state.serialLines.shift();
  el.serialLog.textContent = state.serialLines.length ? state.serialLines.join("\n") : "No serial data yet.";
  el.serialLog.scrollTop = el.serialLog.scrollHeight;
}

function setConnection(status, label) {
  el.connectionDot.classList.remove("online", "offline", "warning");
  el.connectionDot.classList.add(status);
  el.connectionLabel.textContent = label;
  el.signalText.textContent = status === "online" ? "Excellent" : label;
}

function updateDashboard() {
  const { x, y, z, strength, servo } = state.data;
  const clampedServo = clamp(servo, 0, 180);
  const degree = String.fromCharCode(176);

  el.servoValue.textContent = Math.round(clampedServo);
  if (el.heroRomValue) el.heroRomValue.textContent = `${Math.round(clampedServo)}${degree}`;
  el.romGauge.style.setProperty("--angle", `${clampedServo}deg`);
  el.xValue.textContent = x;
  el.yValue.textContent = y;
  el.zValue.textContent = z;
  el.strengthValue.textContent = strength;
  el.repValue.textContent = state.reps;
  el.bestRomValue.textContent = `${Math.round(state.bestRom)}${degree}`;

  const avgStrength = state.strengthCount ? Math.round(state.strengthSum / state.strengthCount) : 0;
  el.avgStrengthValue.textContent = avgStrength;

  const quality = calculateQuality();
  el.qualityValue.textContent = quality.label;
  el.qualityHint.textContent = quality.hint;
  el.stabilityValue.textContent = quality.stability;

  const targetDelta = Math.abs(clampedServo - 90);
  if (targetDelta <= 8) {
    el.romStatus.textContent = "On target";
  } else if (clampedServo < 90) {
    el.romStatus.textContent = "Flex a little more";
  } else {
    el.romStatus.textContent = "Ease back smoothly";
  }

  el.coachText.textContent = coachingMessage(clampedServo, strength, quality.label);

  updateSafety();
  updateScore(quality.score);
  drawMotionChart();
  drawRomChart();
}

function calculateQuality() {
  if (state.history.length < 4) {
    return { label: "Good", hint: "Collecting samples", stability: "--", score: 84 };
  }

  const recent = state.history.slice(-12);
  const strengths = recent.map((item) => item.strength);
  const angles = recent.map((item) => item.servo);
  const strengthSpread = max(strengths) - min(strengths);
  const angleSpread = max(angles) - min(angles);

  let score = 92;
  if (strengthSpread > 650) score -= 18;
  if (strengthSpread > 1000) score -= 14;
  if (angleSpread > 55) score -= 8;
  if (state.pain >= 6) score -= 20;
  score = clamp(score, 45, 98);

  if (score >= 84) {
    return { label: "Good", hint: "Smooth movement", stability: `${score}%`, score };
  }

  if (score >= 68) {
    return { label: "Fair", hint: "Slow down slightly", stability: `${score}%`, score };
  }

  return { label: "Caution", hint: "Pause and reassess", stability: `${score}%`, score };
}

function coachingMessage(angle, strength, quality) {
  if (!state.connected && !state.demoTimer) return "Connect the device to begin live coaching.";
  if (!state.sessionActive) return "Press Start when the device is fitted and the user is ready.";
  if (state.pain >= 7) return "Pain score is high. Stop the set and review symptoms.";
  if (strength > 1800) return "Motion spike detected. Reduce speed and keep the knee controlled.";
  if (angle < 55) return "Begin extension phase, then flex toward the target range.";
  if (angle > 120) return "Great flexion range. Return slowly to protect the joint.";
  if (quality === "Caution") return "Movement is uneven. Use a slower tempo for the next rep.";
  return "Increase smoothly and keep breathing. Target zone is close.";
}

function updateSafety() {
  const now = Date.now();
  const streamOk = now - state.lastDataAt < 1500 && (state.connected || state.demoTimer);
  const rangeOk = state.data.servo >= 0 && state.data.servo <= 180;
  const motionWarn = state.data.strength > 1550;
  const motionFail = state.data.strength > 2200;
  const painWarn = state.pain >= 6;
  const painFail = state.pain >= 8;

  setCheck(el.streamCheck, streamOk ? "pass" : "warn", streamOk ? "Stable data stream" : "No recent serial data");
  setCheck(el.rangeCheck, rangeOk ? "pass" : "fail", rangeOk ? "Servo within 0-180 degrees" : "Servo outside safe range");
  setCheck(el.motionCheck, motionFail ? "fail" : motionWarn ? "warn" : "pass", motionFail ? "High acceleration spike" : motionWarn ? "Elevated motion load" : "Acceleration within safe zone");
  setCheck(el.painCheck, painFail ? "fail" : painWarn ? "warn" : "pass", painFail ? "Stop threshold reached" : painWarn ? "Near configured threshold" : "Configured at 6 / 10");

  const hasFail = !rangeOk || motionFail || painFail;
  const hasWarn = !streamOk || motionWarn || painWarn;

  el.safetyBadge.classList.remove("safe", "warn", "stop");
  if (hasFail) {
    el.safetyTitle.textContent = "Stop & Review";
    el.safetyBadge.textContent = "Stop";
    el.safetyBadge.classList.add("stop");
  } else if (hasWarn) {
    el.safetyTitle.textContent = "Proceed Carefully";
    el.safetyBadge.textContent = "Caution";
    el.safetyBadge.classList.add("warn");
  } else {
    el.safetyTitle.textContent = "Safe to Start";
    el.safetyBadge.textContent = "Safe";
    el.safetyBadge.classList.add("safe");
  }
}

function setCheck(node, status, message) {
  node.classList.remove("pass", "warn", "fail");
  node.classList.add(status);
  node.querySelector("small").textContent = message;
}

function updateScore(qualityScore) {
  const repBonus = Math.min(state.reps * 2, 8);
  const painPenalty = state.pain * 2;
  const score = clamp(Math.round(qualityScore + repBonus - painPenalty), 0, 100);
  el.scoreValue.textContent = score;
}

function drawMotionChart() {
  const canvas = el.motionChart;
  const ctx = prepareCanvas(canvas);
  const width = canvas.width;
  const height = canvas.height;
  const padding = 20;
  const series = state.history.slice(-80);

  drawGrid(ctx, width, height, padding);
  drawLine(ctx, series.map((item) => item.x), "#0c63ce", -1800, 1800, padding, width, height);
  drawLine(ctx, series.map((item) => item.y), "#0aa858", -1800, 1800, padding, width, height);
  drawLine(ctx, series.map((item) => item.z), "#d90416", -1800, 1800, padding, width, height);
  drawLegend(ctx, [
    ["X", "#0c63ce"],
    ["Y", "#0aa858"],
    ["Z", "#d90416"]
  ], width);
}

function drawRomChart() {
  const canvas = el.romChart;
  const ctx = prepareCanvas(canvas);
  const width = canvas.width;
  const height = canvas.height;
  const padding = 20;

  drawGrid(ctx, width, height, padding);
  drawLine(ctx, state.romHistory.slice(-80), "#d90416", 0, 180, padding, width, height, 3);

  ctx.strokeStyle = "rgba(10, 168, 88, 0.35)";
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  const y = valueToY(90, 0, 180, padding, height);
  ctx.moveTo(padding, y);
  ctx.lineTo(width - padding, y);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = "#66748a";
  ctx.font = "12px Segoe UI, Arial";
  ctx.fillText("Target 90°", padding + 6, y - 7);
}

function prepareCanvas(canvas) {
  const rect = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, Math.floor(rect.width * ratio));
  canvas.height = Math.max(1, Math.floor(rect.height * ratio));
  const ctx = canvas.getContext("2d");
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  canvas.width = rect.width;
  canvas.height = rect.height;
  return canvas.getContext("2d");
}

function drawGrid(ctx, width, height, padding) {
  ctx.clearRect(0, 0, width, height);
  ctx.strokeStyle = "rgba(102, 116, 138, 0.16)";
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i += 1) {
    const y = padding + ((height - padding * 2) / 4) * i;
    ctx.beginPath();
    ctx.moveTo(padding, y);
    ctx.lineTo(width - padding, y);
    ctx.stroke();
  }
}

function drawLine(ctx, values, color, minValue, maxValue, padding, width, height, lineWidth = 2) {
  if (values.length < 2) return;

  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.beginPath();

  values.forEach((value, index) => {
    const x = padding + ((width - padding * 2) * index) / Math.max(values.length - 1, 1);
    const y = valueToY(value, minValue, maxValue, padding, height);
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });

  ctx.stroke();
}

function drawLegend(ctx, items, width) {
  ctx.font = "12px Segoe UI, Arial";
  items.forEach(([label, color], index) => {
    const x = width - 104 + index * 32;
    ctx.fillStyle = color;
    ctx.fillRect(x, 12, 9, 9);
    ctx.fillStyle = "#66748a";
    ctx.fillText(label, x + 13, 21);
  });
}

function valueToY(value, minValue, maxValue, padding, height) {
  const safeValue = clamp(value, minValue, maxValue);
  const percent = (safeValue - minValue) / (maxValue - minValue);
  return height - padding - percent * (height - padding * 2);
}

function toggleSession() {
  if (state.sessionActive) {
    state.elapsedBeforePause += Date.now() - state.sessionStart;
    state.sessionActive = false;
    el.startSessionBtn.textContent = "Start";
    return;
  }

  state.sessionActive = true;
  state.sessionStart = Date.now();
  el.startSessionBtn.textContent = "Pause";
}

function resetSession() {
  state.sessionActive = false;
  state.sessionStart = 0;
  state.elapsedBeforePause = 0;
  state.reps = 0;
  state.repPhase = "low";
  state.bestRom = state.data.servo;
  state.strengthSum = 0;
  state.strengthCount = 0;
  state.history = [];
  state.romHistory = [];
  el.startSessionBtn.textContent = "Start";
  updateDashboard();
}

function startDemoMode() {
  if (state.demoTimer) {
    stopDemoMode();
    return;
  }

  if (state.connected) disconnectSerial();

  setConnection("online", "Demo stream");
  el.demoBtn.textContent = "Stop Demo";
  let tick = 0;
  state.demoTimer = window.setInterval(() => {
    tick += 1;
    const angle = Math.round(82 + Math.sin(tick / 7) * 42 + Math.sin(tick / 17) * 9);
    const x = Math.round(Math.sin(tick / 4) * 310 + Math.random() * 24);
    const y = Math.round(Math.cos(tick / 5) * 220 + Math.random() * 18);
    const z = Math.round(920 + Math.sin(tick / 8) * 130 + Math.random() * 20);
    const strength = Math.round(Math.sqrt(x * x + y * y + z * z));
    handleSerialLine(`X=${x} Y=${y} Z=${z} Strength=${strength} Servo=${angle}`);
  }, 200);
}

function stopDemoMode() {
  if (!state.demoTimer) return;
  window.clearInterval(state.demoTimer);
  state.demoTimer = null;
  el.demoBtn.textContent = "Demo Mode";
  if (!state.connected) setConnection("offline", "Disconnected");
}

function updateClock() {
  const activeElapsed = state.sessionActive ? Date.now() - state.sessionStart : 0;
  const total = state.elapsedBeforePause + activeElapsed;
  const seconds = Math.floor(total / 1000);
  const minutes = Math.floor(seconds / 60);
  el.timeValue.textContent = `${String(minutes).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

  const now = Date.now();
  if (now - state.lastSampleSecond >= 1000) {
    state.sampleRate = state.samplesThisSecond;
    state.samplesThisSecond = 0;
    state.lastSampleSecond = now;
    el.sampleRateText.textContent = `${state.sampleRate} Hz`;
  }

  updateSafety();
  requestAnimationFrame(updateClock);
}

function clamp(value, minValue, maxValue) {
  return Math.min(maxValue, Math.max(minValue, value));
}

function max(values) {
  return values.reduce((best, value) => Math.max(best, value), -Infinity);
}

function min(values) {
  return values.reduce((best, value) => Math.min(best, value), Infinity);
}

el.connectBtn.addEventListener("click", connectSerial);
el.demoBtn.addEventListener("click", startDemoMode);
el.startSessionBtn.addEventListener("click", toggleSession);
el.resetSessionBtn.addEventListener("click", resetSession);
el.clearLogBtn.addEventListener("click", () => {
  state.serialLines = [];
  el.serialLog.textContent = "No serial data yet.";
});

el.painInput.addEventListener("input", (event) => {
  state.pain = Number(event.target.value);
  el.painValue.textContent = state.pain;
  updateDashboard();
});

document.querySelectorAll(".flow-nav button").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".flow-nav button").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
    const target = document.querySelector(`#${button.dataset.section}`);
    target?.scrollIntoView({ behavior: "smooth", block: "start" });
  });
});

window.addEventListener("beforeunload", () => {
  if (state.port) disconnectSerial();
});

updateDashboard();
requestAnimationFrame(updateClock);
