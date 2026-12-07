"use strict";

const $ = id => document.getElementById(id);
const TAU = Math.PI * 2;
const N = 256;
const EXPORT_SIZE = 256;

const drawCanvas = $("drawCanvas");
const resultCanvas = $("resultCanvas");
const drawCtx = drawCanvas.getContext("2d");
const resultCtx = resultCanvas.getContext("2d");

let layers = [];
let activeLayer = 0;
let activeKeyframe = 0;
let rawPoints = [];
let previousDrawing = [];
let undoStack = [];
let drawing = false;
let animating = false;
let animationId = null;
let animationStart = 0;
let selectedFrequencies = [];
let showEpicycles = false;
let loopAnimation = true;
let previewSpeed = 1;
let epicyclePhase = 0;
let epicycleAnimation = null;
let referenceEnabled = true;
let referenceOpacity = 0.25;

const $status = $("status");

function setStatus(message) {
  $status.textContent = message;
}

function activeLayerData() {
  return layers[activeLayer];
}

function activeFrameData() {
  return activeLayerData()?.keyframes[activeKeyframe];
}

function createLayer(name, fill = "#f5d329") {
  return {
    name,
    fill,
    fillColor: fill,
    fillEnabled: true,
    stroke: "#171717",
    strokeWidth: 2,
    visible: true,
    opacity: 1,
    keyframes: [{ points: [], coefficients: [] }]
  };
}

function makeButton(text, callback) {
  const button = document.createElement("button");
  button.textContent = text;
  button.addEventListener("click", callback);
  return button;
}

function createEditorControls() {
  const section = document.createElement("section");
  section.id = "assetControls";

  section.innerHTML = `
    <hr>
    <h2>Layers and colours</h2>

    <p>
      <select id="layerSelect"></select>
      <button id="addLayerBtn">+ Layer</button>
      <button id="deleteLayerBtn">Delete</button>
      <button id="duplicateLayerBtn">Duplicate</button>
    </p>

    <p>
      <button id="renameLayerBtn">Rename</button>
      <button id="moveLayerUpBtn">Move up ↑</button>
      <button id="moveLayerDownBtn">Move down ↓</button>
    </p>

    <p>
      <label><input type="checkbox" id="layerVisible" checked> Visible</label>
      <label><input type="checkbox" id="fillEnabled" checked> Fill enabled</label>
    </p>

    <p>
      Fill: <input type="color" id="fillColor" value="#f5d329">
      Stroke: <input type="color" id="strokeColor" value="#171717">
    </p>

    <p>
      Stroke width:
      <input type="number" id="strokeWidth" min="0" max="20"
        step="0.5" value="2">
    </p>

    <p>
      Layer opacity:
      <input type="range" id="layerOpacity" min="0" max="100" value="100">
      <b id="layerOpacityValue">100%</b>
    </p>

    <h3>Saved custom colours</h3>
    <div id="customSwatches" class="colour-swatches"></div>
    <button id="saveColourBtn">Save current fill colour</button>

    <hr>
    <h2>Drawing reference</h2>
    <p>
      <label><input type="checkbox" id="referenceEnabled" checked>
      Show previous layer while drawing</label>
    </p>
    <p>
      Reference opacity:
      <input type="range" id="referenceOpacity" min="5" max="70" value="25">
      <b id="referenceOpacityValue">25%</b>
    </p>
    <p id="referenceStatus">Reference ready.</p>

    <hr>
    <h2>Layer keyframes</h2>
    <p><span id="keyframeLabel">Keyframe 1 / 1</span></p>
    <p>
      <button id="previousKeyframeBtn">← Previous</button>
      <button id="nextKeyframeBtn">Next →</button>
      <button id="addKeyframeBtn">+ Add pose</button>
      <button id="deleteKeyframeBtn">Delete pose</button>
    </p>

    <hr>
    <h2>Animation options</h2>
    <p>
      <label><input type="checkbox" id="epicycleToggle">
      Show epicycles</label>
      <br>
      <label><input type="checkbox" id="loopToggle" checked>
      Loop animation</label>
    </p>
    <p>
      Speed: <b id="speedValue">1.00x</b><br>
      <input id="speedSlider" type="range"
        min="25" max="250" value="100">
    </p>
    <p>
      Epicycle phase:
      <input id="phaseSlider" type="range" min="0" max="359" value="0">
      <b id="phaseValue">0°</b>
    </p>
    <p>
      <button id="animateEpicyclesBtn">Animate epicycles</button>
      <button id="pauseEpicyclesBtn">Pause epicycles</button>
    </p>
  `;

  $("animationMode").closest("p").after(section);

  $("layerSelect").addEventListener("change", event => {
    activeLayer = Number(event.target.value);
    activeKeyframe = 0;
    loadActiveKeyframe();
  });

  $("addLayerBtn").addEventListener("click", addLayer);
  $("deleteLayerBtn").addEventListener("click", deleteLayer);
  $("duplicateLayerBtn").addEventListener("click", duplicateLayer);
  $("renameLayerBtn").addEventListener("click", renameLayer);
  $("moveLayerUpBtn").addEventListener("click", () => moveLayer(-1));
  $("moveLayerDownBtn").addEventListener("click", () => moveLayer(1));

  $("fillColor").addEventListener("input", updateLayerStyle);
  $("strokeColor").addEventListener("input", updateLayerStyle);
  $("strokeWidth").addEventListener("change", updateLayerStyle);
  $("fillEnabled").addEventListener("change", updateLayerStyle);
  $("layerVisible").addEventListener("change", updateLayerStyle);

  $("layerOpacity").addEventListener("input", () => {
    const layer = activeLayerData();
    layer.opacity = Number($("layerOpacity").value) / 100;
    $("layerOpacityValue").textContent = $("layerOpacity").value + "%";
    renderPreview();
  });

  $("saveColourBtn").addEventListener("click", saveColour);

  $("referenceEnabled").addEventListener("change", () => {
    referenceEnabled = $("referenceEnabled").checked;
    redrawOriginal();
  });

  $("referenceOpacity").addEventListener("input", () => {
    referenceOpacity = Number($("referenceOpacity").value) / 100;
    $("referenceOpacityValue").textContent =
      $("referenceOpacity").value + "%";
    redrawOriginal();
  });

  $("previousKeyframeBtn").addEventListener("click", previousKeyframe);
  $("nextKeyframeBtn").addEventListener("click", nextKeyframe);
  $("addKeyframeBtn").addEventListener("click", addKeyframe);
  $("deleteKeyframeBtn").addEventListener("click", deleteKeyframe);

  $("epicycleToggle").addEventListener("change", event => {
    showEpicycles = event.target.checked;
    renderPreview();
  });

  $("loopToggle").addEventListener("change", event => {
    loopAnimation = event.target.checked;
  });

  $("speedSlider").addEventListener("input", event => {
    previewSpeed = Number(event.target.value) / 100;
    $("speedValue").textContent = previewSpeed.toFixed(2) + "x";
  });

  $("phaseSlider").addEventListener("input", event => {
    epicyclePhase = Number(event.target.value) / 360;
    $("phaseValue").textContent = event.target.value + "°";
    renderPreview();
  });

  $("animateEpicyclesBtn").addEventListener("click", animateEpicycles);
  $("pauseEpicyclesBtn").addEventListener("click", pauseEpicycles);

  renderSavedColours();
}

function updateLayerSelect() {
  const select = $("layerSelect");
  select.innerHTML = "";

  layers.forEach((layer, index) => {
    const option = document.createElement("option");
    option.value = index;
    option.textContent = layer.name;
    select.appendChild(option);
  });

  select.value = activeLayer;
}

function updateLayerControls() {
  const layer = activeLayerData();
  if (!layer) return;

  $("fillColor").value = layer.fillColor || layer.fill || "#f5d329";
  $("strokeColor").value = layer.stroke || "#171717";
  $("strokeWidth").value = layer.strokeWidth ?? 2;
  $("fillEnabled").checked = layer.fillEnabled !== false;
  $("layerVisible").checked = layer.visible !== false;

  const opacity = Math.round((layer.opacity ?? 1) * 100);
  $("layerOpacity").value = opacity;
  $("layerOpacityValue").textContent = opacity + "%";

  $("keyframeLabel").textContent =
    `Keyframe ${activeKeyframe + 1} / ${layer.keyframes.length}`;

  updateLayerSelect();
}

function updateLayerStyle() {
  const layer = activeLayerData();
  if (!layer) return;

  layer.fillColor = $("fillColor").value;
  layer.fillEnabled = $("fillEnabled").checked;
  layer.fill = layer.fillEnabled ? layer.fillColor : "transparent";
  layer.stroke = $("strokeColor").value;
  layer.strokeWidth = Math.max(
    0, Math.min(20, Number($("strokeWidth").value) || 0)
  );
  layer.visible = $("layerVisible").checked;

  renderPreview();
  redrawOriginal();
}

// --------------------------------------------------
// Custom saved colours
// --------------------------------------------------

const COLOUR_STORAGE = "your-sine-to-start-custom-colours";
let savedColours = [];

try {
  savedColours = JSON.parse(localStorage.getItem(COLOUR_STORAGE) || "[]");
  if (!Array.isArray(savedColours)) savedColours = [];
} catch {
  savedColours = [];
}

function renderSavedColours() {
  const container = $("customSwatches");
  if (!container) return;

  container.innerHTML = "";

  savedColours.forEach((colour, index) => {
    const wrapper = document.createElement("span");
    wrapper.className = "swatch-wrapper";

    const button = document.createElement("button");
    button.className = "colour-swatch";
    button.style.backgroundColor = colour;
    button.title = colour;

    button.addEventListener("click", () => {
      $("fillColor").value = colour;
      updateLayerStyle();
    });

    const remove = document.createElement("button");
    remove.className = "remove-swatch";
    remove.textContent = "×";
    remove.title = "Remove colour";

    remove.addEventListener("click", () => {
      savedColours.splice(index, 1);
      localStorage.setItem(COLOUR_STORAGE, JSON.stringify(savedColours));
      renderSavedColours();
    });

    wrapper.append(button, remove);
    container.appendChild(wrapper);
  });
}

function saveColour() {
  const colour = $("fillColor").value;
  if (savedColours.includes(colour)) {
    setStatus("Colour already saved.");
    return;
  }

  savedColours.push(colour);
  localStorage.setItem(COLOUR_STORAGE, JSON.stringify(savedColours));
  renderSavedColours();
  setStatus("Custom colour saved.");
}

// --------------------------------------------------
// Canvas
// --------------------------------------------------

function clearCanvas(ctx, width, height) {
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = "#eeeeee";
  ctx.lineWidth = 1;

  for (let x = 0; x < width; x += 25) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }

  for (let y = 0; y < height; y += 25) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }
}

function setupCanvas(canvas, ctx) {
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;

  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  clearCanvas(ctx, rect.width, rect.height);
}

function resizeCanvases() {
  const oldWidth = drawCanvas.clientWidth;
  const oldHeight = drawCanvas.clientHeight;

  setupCanvas(drawCanvas, drawCtx);
  setupCanvas(resultCanvas, resultCtx);

  const sx = oldWidth ? drawCanvas.clientWidth / oldWidth : 1;
  const sy = oldHeight ? drawCanvas.clientHeight / oldHeight : 1;

  for (const layer of layers) {
    for (const frame of layer.keyframes) {
      frame.points = frame.points.map(p => ({
        x: p.x * sx,
        y: p.y * sy
      }));

      if (frame.points.length >= 5) calculateFrame(frame);
    }
  }

  loadActiveKeyframe();
  updateFrequencies();
}

function getPosition(event) {
  const rect = drawCanvas.getBoundingClientRect();
  return {
    x: event.clientX - rect.left,
    y: event.clientY - rect.top
  };
}

drawCanvas.addEventListener("pointerdown", event => {
  event.preventDefault();
  stopAnimation();

  undoStack.push(rawPoints.map(p => ({ ...p })));
  if (undoStack.length > 50) undoStack.shift();

  previousDrawing = rawPoints.map(p => ({ ...p }));
  rawPoints = [];
  drawing = true;

  drawCanvas.setPointerCapture(event.pointerId);
  addPoint(event);
});

drawCanvas.addEventListener("pointermove", event => {
  if (!drawing) return;
  event.preventDefault();
  addPoint(event);
});

drawCanvas.addEventListener("pointerup", finishDrawing);
drawCanvas.addEventListener("pointercancel", finishDrawing);

function addPoint(event) {
  rawPoints.push(getPosition(event));
  redrawOriginal();
}

function finishDrawing() {
  if (!drawing) return;
  drawing = false;

  if (rawPoints.length < 5) {
    setStatus("Draw a bigger shape.");
    return;
  }

  const frame = activeFrameData();
  frame.points = rawPoints.map(p => ({ ...p }));
  calculateFrame(frame);
  updateFrequencies();

  $("pointCount").textContent = rawPoints.length;
  $("state").textContent = "ready";

  redrawOriginal();
  renderPreview();
  setStatus("Shape transformed.");
}

function drawRawPath(ctx, points, colour, width, dashed = false) {
  if (!points || points.length < 2) return;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);

  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i].x, points[i].y);
  }

  ctx.closePath();
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.setLineDash(dashed ? [6, 4] : []);
  ctx.stroke();
  ctx.restore();
}

function redrawOriginal() {
  const width = drawCanvas.clientWidth;
  const height = drawCanvas.clientHeight;
  clearCanvas(drawCtx, width, height);

  if (referenceEnabled && activeLayer > 0) {
    const previousLayer = layers[activeLayer - 1];
    const frame = previousLayer?.keyframes[0];

    if (previousLayer?.visible !== false && frame) {
      let points = frame.points || [];

      if (
        points.length < 2 &&
        frame.coefficients?.length === N
      ) {
        points = reconstruct(frame.coefficients).map(p => ({
          x: (p.x + 0.5) * width,
          y: (0.5 - p.y) * height
        }));
      }

      drawCtx.save();
      drawCtx.globalAlpha = referenceOpacity;
      drawRawPath(
        drawCtx,
        points,
        previousLayer.stroke || "#555",
        2,
        true
      );
      drawCtx.restore();

      $("referenceStatus").textContent =
        "Reference: " + previousLayer.name;
    } else {
      $("referenceStatus").textContent = "Previous layer is empty or hidden.";
    }
  } else {
    $("referenceStatus").textContent = "No previous layer to reference.";
  }

  drawRawPath(
    drawCtx,
    rawPoints,
    activeLayerData()?.stroke || "#171717",
    3
  );
}

// --------------------------------------------------
// Fourier transform
// --------------------------------------------------

function resample(points, count) {
  if (points.length < 2) return [];

  const path = [...points, points[0]];
  const distances = [0];
  let total = 0;

  for (let i = 1; i < path.length; i++) {
    total += Math.hypot(
      path[i].x - path[i - 1].x,
      path[i].y - path[i - 1].y
    );
    distances.push(total);
  }

  if (!total) return [];

  const output = [];
  let segment = 1;

  for (let i = 0; i < count; i++) {
    const target = i / count * total;

    while (
      segment < distances.length - 1 &&
      distances[segment] < target
    ) segment++;

    const a = path[segment - 1];
    const b = path[segment];
    const length = distances[segment] - distances[segment - 1];
    const f = length ? (target - distances[segment - 1]) / length : 0;

    output.push({
      x: a.x + (b.x - a.x) * f,
      y: a.y + (b.y - a.y) * f
    });
  }

  return output;
}

function fft(real, imag) {
  const n = real.length;
  let j = 0;

  for (let i = 1; i < n; i++) {
    let bit = n >> 1;

    while (j & bit) {
      j ^= bit;
      bit >>= 1;
    }

    j ^= bit;

    if (i < j) {
      [real[i], real[j]] = [real[j], real[i]];
      [imag[i], imag[j]] = [imag[j], imag[i]];
    }
  }

  for (let size = 2; size <= n; size *= 2) {
    const half = size / 2;
    const angle = -TAU / size;
    const stepCos = Math.cos(angle);
    const stepSin = Math.sin(angle);

    for (let start = 0; start < n; start += size) {
      let wr = 1;
      let wi = 0;

      for (let k = 0; k < half; k++) {
        const even = start + k;
        const odd = even + half;

        const tr = wr * real[odd] - wi * imag[odd];
        const ti = wr * imag[odd] + wi * real[odd];
        const er = real[even];
        const ei = imag[even];

        real[even] = er + tr;
        imag[even] = ei + ti;
        real[odd] = er - tr;
        imag[odd] = ei - ti;

        const nextWr = wr * stepCos - wi * stepSin;
        wi = wr * stepSin + wi * stepCos;
        wr = nextWr;
      }
    }
  }

  for (let i = 0; i < n; i++) {
    real[i] /= n;
    imag[i] /= n;
  }
}

function calculateFrame(frame) {
  if (frame.points.length < 5) {
    frame.coefficients = [];
    return;
  }

  const samples = resample(frame.points, N);
  if (samples.length !== N) return;

  const width = drawCanvas.clientWidth;
  const height = drawCanvas.clientHeight;
  if (!width || !height) return;

  const real = new Float64Array(N);
  const imag = new Float64Array(N);

  samples.forEach((p, i) => {
    real[i] = p.x / width - 0.5;
    imag[i] = 0.5 - p.y / height;
  });

  fft(real, imag);

  frame.coefficients = [];

  for (let k = 0; k < N; k++) {
    frame.coefficients.push({
      frequency: k <= N / 2 ? k : k - N,
      re: real[k],
      im: imag[k],
      amplitude: Math.hypot(real[k], imag[k])
    });
  }
}

function updateFrequencies() {
  const frames = layers.flatMap(layer =>
    layer.keyframes.filter(frame => frame.coefficients.length === N)
  );

  if (!frames.length) {
    selectedFrequencies = [];
    $("coefficientCount").textContent = 0;
    return;
  }

  const averages = [];

  for (let k = 0; k < N; k++) {
    let total = 0;
    for (const frame of frames) total += frame.coefficients[k].amplitude;

    averages.push({
      frequency: frames[0].coefficients[k].frequency,
      amplitude: total / frames.length
    });
  }

  const count = Math.min(N, Math.max(1, Number($("terms").value)));

  selectedFrequencies = averages
    .sort((a, b) => b.amplitude - a.amplitude)
    .slice(0, count)
    .map(item => item.frequency)
    .sort((a, b) => a - b);

  $("coefficientCount").textContent = selectedFrequencies.length;
}

function getCoefficient(frame, frequency) {
  return frame.coefficients.find(c => c.frequency === frequency);
}

function interpolateCoefficients(a, b, amount) {
  const result = [];

  for (const frequency of selectedFrequencies) {
    const ca = getCoefficient(a, frequency);
    const cb = getCoefficient(b, frequency);
    if (!ca || !cb) continue;

    result.push({
      frequency,
      re: ca.re + (cb.re - ca.re) * amount,
      im: ca.im + (cb.im - ca.im) * amount
    });
  }

  return result;
}

function evaluate(coefficients, t) {
  let x = 0;
  let y = 0;

  for (const c of coefficients) {
    const angle = TAU * c.frequency * t;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    x += c.re * cos - c.im * sin;
    y += c.re * sin + c.im * cos;
  }

  return { x, y };
}

function reconstruct(coefficients) {
  const points = [];

  for (let i = 0; i < N; i++) {
    points.push(evaluate(coefficients, i / N));
  }

  return points;
}

// --------------------------------------------------
// Rendering
// --------------------------------------------------

function drawLayer(ctx, layer, progress, width, height) {
  if (layer.visible === false) return;

  const valid = layer.keyframes.filter(
    frame => frame.coefficients.length === N
  );

  if (!valid.length) return;

  let points;

  if (valid.length === 1) {
    points = reconstruct(
      interpolateCoefficients(valid[0], valid[0], 0)
    );
  } else {
    const scaled = progress * valid.length;
    const index = Math.min(Math.floor(scaled), valid.length - 1);
    const amount = scaled - index;

    points = reconstruct(
      interpolateCoefficients(
        valid[index],
        valid[(index + 1) % valid.length],
        amount
      )
    );
  }

  if (!points.length) return;

  ctx.save();
  ctx.globalAlpha *= layer.opacity ?? 1;
  ctx.beginPath();

  points.forEach((p, i) => {
    const x = (p.x + 0.5) * width;
    const y = (0.5 - p.y) * height;

    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });

  ctx.closePath();

  if (layer.fillEnabled !== false && layer.fill !== "transparent") {
    ctx.fillStyle = layer.fillColor || layer.fill;
    ctx.fill();
  }

  if (layer.strokeWidth > 0) {
    ctx.strokeStyle = layer.stroke;
    ctx.lineWidth = layer.strokeWidth * width / EXPORT_SIZE;
    ctx.lineJoin = "round";
    ctx.stroke();
  }

  ctx.restore();
}

function renderScene(ctx, progress, width, height) {
  for (const layer of layers) {
    drawLayer(ctx, layer, progress, width, height);
  }
}

function drawActiveEpicycles(time = epicyclePhase) {
  const frame = activeFrameData();
  if (!frame || frame.coefficients.length !== N) return;

  const width = resultCanvas.clientWidth;
  const height = resultCanvas.clientHeight;

  const coefficients = frame.coefficients
    .filter(c => selectedFrequencies.includes(c.frequency))
    .sort((a, b) => a.frequency - b.frequency);

  let x = 0;
  let y = 0;

  for (const c of coefficients) {
    const angle = TAU * c.frequency * time;
    const vx = c.re * Math.cos(angle) - c.im * Math.sin(angle);
    const vy = c.re * Math.sin(angle) + c.im * Math.cos(angle);

    const oldX = x;
    const oldY = y;
    x += vx;
    y += vy;

    const radius = Math.hypot(c.re, c.im);

    resultCtx.beginPath();
    resultCtx.arc(
      (oldX + 0.5) * width,
      (0.5 - oldY) * height,
      radius * width,
      0,
      TAU
    );
    resultCtx.strokeStyle = "#aaa";
    resultCtx.lineWidth = 1;
    resultCtx.stroke();

    resultCtx.beginPath();
    resultCtx.moveTo(
      (oldX + 0.5) * width,
      (0.5 - oldY) * height
    );
    resultCtx.lineTo(
      (x + 0.5) * width,
      (0.5 - y) * height
    );
    resultCtx.strokeStyle = "#d33";
    resultCtx.lineWidth = 1.5;
    resultCtx.stroke();
  }

  resultCtx.beginPath();
  resultCtx.arc(
    (x + 0.5) * width,
    (0.5 - y) * height,
    4,
    0,
    TAU
  );
  resultCtx.fillStyle = "#111";
  resultCtx.fill();
}

function renderPreview() {
  const width = resultCanvas.clientWidth;
  const height = resultCanvas.clientHeight;

  clearCanvas(resultCtx, width, height);

  if (showEpicycles && !animating) {
    drawActiveEpicycles();
    return;
  }

  renderScene(resultCtx, 0, width, height);
}

// --------------------------------------------------
// Layers
// --------------------------------------------------

function addLayer() {
  stopAnimation();

  layers.push(createLayer(`layer ${layers.length + 1}`));
  activeLayer = layers.length - 1;
  activeKeyframe = 0;

  loadActiveKeyframe();
  updateFrequencies();

  setStatus("New layer added. Previous layer is visible as a reference.");
}

function deleteLayer() {
  if (layers.length <= 1) {
    setStatus("You need at least one layer.");
    return;
  }

  stopAnimation();
  layers.splice(activeLayer, 1);
  activeLayer = Math.min(activeLayer, layers.length - 1);
  activeKeyframe = 0;

  loadActiveKeyframe();
  updateFrequencies();
  setStatus("Layer deleted.");
}

function duplicateLayer() {
  stopAnimation();

  const source = activeLayerData();
  const copy = {
    ...source,
    name: source.name + " copy",
    keyframes: source.keyframes.map(frame => ({
      points: frame.points.map(p => ({ ...p })),
      coefficients: frame.coefficients.map(c => ({ ...c }))
    }))
  };

  layers.splice(activeLayer + 1, 0, copy);
  activeLayer++;
  activeKeyframe = 0;

  loadActiveKeyframe();
  updateFrequencies();
  setStatus("Layer duplicated.");
}

function renameLayer() {
  const layer = activeLayerData();
  const name = prompt("Layer name:", layer.name);

  if (name === null) return;
  if (!name.trim()) {
    setStatus("Layer name cannot be empty.");
    return;
  }

  layer.name = name.trim();
  updateLayerControls();
  setStatus("Layer renamed.");
}

function moveLayer(direction) {
  const target = activeLayer + direction;

  if (target < 0 || target >= layers.length) return;

  stopAnimation();

  [layers[activeLayer], layers[target]] =
    [layers[target], layers[activeLayer]];

  activeLayer = target;
  loadActiveKeyframe();
  updateFrequencies();
  setStatus("Layer order changed.");
}

function loadActiveKeyframe() {
  const frame = activeFrameData();

  rawPoints = frame
    ? frame.points.map(p => ({ ...p }))
    : [];

  $("pointCount").textContent = rawPoints.length;

  updateLayerControls();
  redrawOriginal();
  renderPreview();
}

function previousKeyframe() {
  const count = activeLayerData().keyframes.length;
  activeKeyframe = (activeKeyframe - 1 + count) % count;
  loadActiveKeyframe();
}

function nextKeyframe() {
  const count = activeLayerData().keyframes.length;
  activeKeyframe = (activeKeyframe + 1) % count;
  loadActiveKeyframe();
}

function addKeyframe() {
  stopAnimation();

  const layer = activeLayerData();
  const source = activeFrameData();

  const copy = {
    points: source.points.map(p => ({ ...p })),
    coefficients: []
  };

  layer.keyframes.splice(activeKeyframe + 1, 0, copy);
  activeKeyframe++;

  calculateFrame(copy);
  updateFrequencies();
  loadActiveKeyframe();

  setStatus("New keyframe added. Draw the next pose.");
}

function deleteKeyframe() {
  const layer = activeLayerData();

  if (layer.keyframes.length <= 1) {
    setStatus("Each layer needs at least one keyframe.");
    return;
  }

  layer.keyframes.splice(activeKeyframe, 1);
  activeKeyframe = Math.min(activeKeyframe, layer.keyframes.length - 1);

  updateFrequencies();
  loadActiveKeyframe();
  setStatus("Keyframe deleted.");
}

// --------------------------------------------------
// Animation
// --------------------------------------------------

function renderAnimation(timestamp) {
  if (!animating) return;

  const duration = Number($("duration").value) * 1000 / previewSpeed;
  const elapsed = (timestamp - animationStart) / duration;

  if (!loopAnimation && elapsed >= 1) {
    stopAnimation();
    renderScene(
      resultCtx,
      0.999999,
      resultCanvas.clientWidth,
      resultCanvas.clientHeight
    );
    return;
  }

  const progress = ((elapsed % 1) + 1) % 1;
  clearCanvas(resultCtx, resultCanvas.clientWidth, resultCanvas.clientHeight);
  renderScene(
    resultCtx,
    progress,
    resultCanvas.clientWidth,
    resultCanvas.clientHeight
  );

  animationId = requestAnimationFrame(renderAnimation);
}

function playAnimation() {
  const hasAnimation = layers.some(layer => layer.keyframes.length > 1);

  if (!hasAnimation) {
    setStatus("Add another keyframe to at least one layer.");
    return;
  }

  const incomplete = layers.some(layer =>
    layer.keyframes.some(frame => frame.coefficients.length !== N)
  );

  if (incomplete) {
    setStatus("Draw every keyframe before playing.");
    return;
  }

  pauseEpicycles();
  stopAnimation();

  animating = true;
  animationStart = performance.now();
  $("state").textContent = "animating";
  setStatus("Playing animation...");

  animationId = requestAnimationFrame(renderAnimation);
}

function stopAnimation() {
  animating = false;

  if (animationId !== null) {
    cancelAnimationFrame(animationId);
    animationId = null;
  }

  $("state").textContent = "ready";
  renderPreview();
}

function animateEpicycles() {
  const frame = activeFrameData();

  if (!frame || frame.coefficients.length !== N) {
    setStatus("Draw a shape first.");
    return;
  }

  stopAnimation();
  pauseEpicycles();

  showEpicycles = true;
  $("epicycleToggle").checked = true;

  let start = null;

  function tick(timestamp) {
    if (start === null) start = timestamp;

    const elapsed = (timestamp - start) / 4000;
    const phase = (epicyclePhase + elapsed) % 1;

    clearCanvas(resultCtx, resultCanvas.clientWidth, resultCanvas.clientHeight);
    drawActiveEpicycles(phase);

    epicycleAnimation = requestAnimationFrame(tick);
  }

  epicycleAnimation = requestAnimationFrame(tick);
  setStatus("Animating epicycles.");
}

function pauseEpicycles() {
  if (epicycleAnimation !== null) {
    cancelAnimationFrame(epicycleAnimation);
    epicycleAnimation = null;
  }

  renderPreview();
}

// --------------------------------------------------
// Main controls
// --------------------------------------------------

$("terms").addEventListener("input", () => {
  $("termsValue").textContent = $("terms").value;
  updateFrequencies();
  renderPreview();
});

$("duration").addEventListener("input", () => {
  $("durationValue").textContent =
    Number($("duration").value).toFixed(1);
});

$("playBtn").addEventListener("click", () => {
  if (animating) stopAnimation();
  else playAnimation();
});

$("stopBtn").addEventListener("click", stopAnimation);

$("clearBtn").addEventListener("click", () => {
  stopAnimation();

  undoStack.push(rawPoints.map(p => ({ ...p })));
  rawPoints = [];
  activeFrameData().points = [];
  activeFrameData().coefficients = [];

  $("pointCount").textContent = 0;
  updateFrequencies();
  redrawOriginal();
  renderPreview();
  setStatus("Current keyframe cleared.");
});

$("undoBtn").addEventListener("click", () => {
  stopAnimation();

  if (!undoStack.length) {
    setStatus("Nothing to undo.");
    return;
  }

  rawPoints = undoStack.pop();
  activeFrameData().points = rawPoints.map(p => ({ ...p }));

  calculateFrame(activeFrameData());
  updateFrequencies();

  $("pointCount").textContent = rawPoints.length;
  redrawOriginal();
  renderPreview();
  setStatus("Undo complete.");
});

// --------------------------------------------------
// Import and export
// --------------------------------------------------

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;
  link.click();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function serializeLayer(layer) {
  return {
    name: layer.name,
    fill: layer.fill,
    fillColor: layer.fillColor,
    fillEnabled: layer.fillEnabled,
    stroke: layer.stroke,
    strokeWidth: layer.strokeWidth,
    visible: layer.visible,
    opacity: layer.opacity,

    keyframes: layer.keyframes.map((frame, index) => ({
      time: index / layer.keyframes.length,
      coefficients: frame.coefficients.map(c => ({
        frequency: c.frequency,
        re: c.re,
        im: c.im
      }))
    }))
  };
}

function makeProjectJSON() {
  return {
    format: "your-sine-to-start",
    version: 5,

    asset: {
      name: "untitled",
      type: "character",
      coordinateSystem: "normalized-center",
      sampleCount: N
    },

    layers: layers.map(serializeLayer),

    animation: {
      name: "animation",
      duration: Number($("duration").value),
      loop: loopAnimation,
      interpolation: "linear",
      timing: "normalized",
      tracks: "per-layer"
    },

    settings: {
      previewTerms: Number($("terms").value)
    }
  };
}

$("exportJsonBtn").addEventListener("click", () => {
  for (const layer of layers) {
    for (const frame of layer.keyframes) {
      if (frame.points.length >= 5) calculateFrame(frame);
    }
  }

  const incomplete = layers.some(layer =>
    layer.keyframes.some(frame => frame.coefficients.length !== N)
  );

  if (incomplete) {
    setStatus("Every keyframe needs a completed drawing.");
    return;
  }

  downloadBlob(
    new Blob([JSON.stringify(makeProjectJSON(), null, 2)], {
      type: "application/json"
    }),
    "fourier-character.json"
  );

  setStatus("Fourier asset exported.");
});

$("exportPngBtn").addEventListener("click", () => {
  const canvas = document.createElement("canvas");
  canvas.width = EXPORT_SIZE;
  canvas.height = EXPORT_SIZE;

  const ctx = canvas.getContext("2d");
  renderScene(ctx, 0, EXPORT_SIZE, EXPORT_SIZE);

  canvas.toBlob(blob => {
    if (blob) downloadBlob(blob, "asset-preview.png");
  });

  setStatus("Preview PNG exported.");
});

$("exportSheetBtn").addEventListener("click", () => {
  const frames = 16;
  const canvas = document.createElement("canvas");
  canvas.width = EXPORT_SIZE * 4;
  canvas.height = EXPORT_SIZE * 4;

  const ctx = canvas.getContext("2d");

  for (let i = 0; i < frames; i++) {
    const x = (i % 4) * EXPORT_SIZE;
    const y = Math.floor(i / 4) * EXPORT_SIZE;

    ctx.save();
    ctx.translate(x, y);
    renderScene(ctx, i / frames, EXPORT_SIZE, EXPORT_SIZE);
    ctx.restore();
  }

  canvas.toBlob(blob => {
    if (blob) downloadBlob(blob, "fourier-spritesheet.png");
  });

  setStatus("Sprite sheet exported.");
});

$("importBtn").addEventListener("click", () => $("fileInput").click());

$("fileInput").addEventListener("change", async event => {
  const file = event.target.files[0];
  if (!file) return;

  try {
    const data = JSON.parse(await file.text());

    if (
      data.format !== "your-sine-to-start" ||
      data.version !== 5 ||
      !Array.isArray(data.layers) ||
      !data.layers.length
    ) {
      throw new Error("Unsupported asset format.");
    }

    if (data.layers.length > 64) {
      throw new Error("Too many layers.");
    }

    const imported = data.layers.map(layer => {
      if (!Array.isArray(layer.keyframes) || !layer.keyframes.length) {
        throw new Error("Invalid keyframes.");
      }

      return {
        name: String(layer.name || "layer"),
        fill: layer.fill || "#f5d329",
        fillColor: layer.fillColor || layer.fill || "#f5d329",
        fillEnabled: layer.fillEnabled !== false,
        stroke: layer.stroke || "#171717",
        strokeWidth: Math.max(0, Math.min(20, Number(layer.strokeWidth) || 0)),
        visible: layer.visible !== false,
        opacity: Number.isFinite(layer.opacity) ? layer.opacity : 1,

        keyframes: layer.keyframes.map(frame => {
          if (
            !Array.isArray(frame.coefficients) ||
            frame.coefficients.length !== N
          ) {
            throw new Error("Invalid Fourier coefficients.");
          }

          const coefficients = frame.coefficients.map(c => {
            if (
              !Number.isFinite(c.frequency) ||
              !Number.isFinite(c.re) ||
              !Number.isFinite(c.im)
            ) {
              throw new Error("Invalid coefficient value.");
            }

            return {
              frequency: c.frequency,
              re: c.re,
              im: c.im,
              amplitude: Math.hypot(c.re, c.im)
            };
          });

          return { points: [], coefficients };
        })
      };
    });

    stopAnimation();
    pauseEpicycles();

    layers = imported;
    activeLayer = 0;
    activeKeyframe = 0;

    const duration = Number(data.animation?.duration);
    if (Number.isFinite(duration)) {
      $("duration").value = Math.max(0.5, Math.min(8, duration));
      $("durationValue").textContent = Number($("duration").value).toFixed(1);
    }

    loopAnimation = data.animation?.loop !== false;
    $("loopToggle").checked = loopAnimation;

    const terms = Number(data.settings?.previewTerms);
    if (Number.isFinite(terms)) {
      $("terms").value = Math.max(1, Math.min(N, terms));
      $("termsValue").textContent = $("terms").value;
    }

    updateFrequencies();
    loadActiveKeyframe();

    setStatus(`${layers.length} layers imported.`);
  } catch (error) {
    setStatus("Import error: " + error.message);
  }

  event.target.value = "";
});

// --------------------------------------------------
// Startup
// --------------------------------------------------

createEditorControls();

layers = [createLayer("body", "#f5d329")];

resizeCanvases();
updateLayerControls();
updateFrequencies();

window.addEventListener("resize", () => {
  stopAnimation();
  resizeCanvases();
});

setStatus("Draw your first layer.");