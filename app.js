
const $ = id => document.getElementById(id);

const drawCanvas = $("drawCanvas");
const resultCanvas = $("resultCanvas");

const drawCtx = drawCanvas.getContext("2d");
const resultCtx = resultCanvas.getContext("2d");

const N = 256;
const EXPORT_SIZE = 256;

let layers = [];
let activeLayer = 0;
let activeKeyframe = 0;

let rawPoints = [];
let previousDrawing = [];

let drawing = false;
let animating = false;
let animationId = null;
let animationStart = 0;

let selectedFrequencies = [];
let showEpicycles = false;
let loopAnimation = true;
let previewSpeed = 1;

const TAU = Math.PI * 2;




function setStatus(message) {
  $("status").textContent = message;
}

function makeButton(text, callback) {
  const button = document.createElement("button");
  button.textContent = text;
  button.addEventListener("click", callback);
  return button;
}

function makeLabel(text, control) {
  const label = document.createElement("label");
  label.append(text, control);
  return label;
}

function createEditorControls() {
  const section = document.createElement("section");
  section.id = "assetControls";


  // also innerhtml is such a cool thing. i love, THO it is prolly uneeded and veru useless
  section.innerHTML = `
    <hr>
    <h2>layers and colours</h2>
    <p>Each layer is a separate coloured vector shape.</p>

    <p>
      <select id="layerSelect"></select>
      <button id="addLayerBtn">+ layer</button>
      <button id="deleteLayerBtn">delete layer</button>
    </p>

    <p>
      fill:
      <input type="color" id="fillColor" value="#f5d329">
      stroke:
      <input type="color" id="strokeColor" value="#171717">
    </p>

    <p>
      stroke width:
      <input type="number" id="strokeWidth" min="0" max="20"
        step="0.5" value="2">
    </p>

    <hr>
    <h2>layer keyframes</h2>
    <p>
      <span id="keyframeLabel">Keyframe 1 / 1</span>
    </p>
    <p>
      <button id="previousKeyframeBtn">← previous</button>
      <button id="nextKeyframeBtn">next →</button>
      <button id="addKeyframeBtn">+ add pose</button>
      <button id="deleteKeyframeBtn">delete pose</button>
    </p>

    <hr>
    <h2>animation options</h2>
    <p>
      <label>
        <input type="checkbox" id="epicycleToggle">
        show epicycles
      </label>
      <br>
      <label>
        <input type="checkbox" id="loopToggle" checked>
        loop animation
      </label>
    </p>

    <p>
      speed: <b id="speedValue">1.0x</b><br>
      <input id="speedSlider" type="range"
        min="25" max="250" value="100">
    </p>
  `;

  $("animationMode").closest("p").after(section);

  $("layerSelect").addEventListener("change", event => {
    activeLayer = Number(event.target.value);
    activeKeyframe = 0;
    loadActiveKeyframe();
    updateLayerControls();
    renderPreview();
  });

  $("addLayerBtn").addEventListener("click", addLayer);
  $("deleteLayerBtn").addEventListener("click", deleteLayer);

  $("fillColor").addEventListener("input", updateLayerStyle);
  $("strokeColor").addEventListener("input", updateLayerStyle);
  $("strokeWidth").addEventListener("change", updateLayerStyle);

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
}



function createLayer(name, fill = "#f5d329") {
  return {
    name,
    fill,
    stroke: "#171717",
    strokeWidth: 2,
    keyframes: [
      {
        points: [],
        coefficients: []
      }
    ]
  };
}

function activeLayerData() {
  return layers[activeLayer];
}

function activeFrameData() {
  return activeLayerData().keyframes[activeKeyframe];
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

  $("fillColor").value = layer.fill;
  $("strokeColor").value = layer.stroke;
  $("strokeWidth").value = layer.strokeWidth;

  $("keyframeLabel").textContent =
    `Keyframe ${activeKeyframe + 1} / ${layer.keyframes.length}`;

  updateLayerSelect();
}

function updateLayerStyle() {
  const layer = activeLayerData();
  if (!layer) return;

  layer.fill = $("fillColor").value;
  layer.stroke = $("strokeColor").value;

  layer.strokeWidth = Math.max(
    0,
    Math.min(20, Number($("strokeWidth").value) || 0)
  );

  renderPreview();
}



function setupCanvas(canvas, ctx) {
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;

  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  clearCanvas(ctx, rect.width, rect.height);
}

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

function resizeCanvases() {
  const oldWidth = drawCanvas.clientWidth;
  const oldHeight = drawCanvas.clientHeight;

  setupCanvas(drawCanvas, drawCtx);
  setupCanvas(resultCanvas, resultCtx);

  const newWidth = drawCanvas.clientWidth;
  const newHeight = drawCanvas.clientHeight;

  if (oldWidth && oldHeight) {
    const sx = newWidth / oldWidth;
    const sy = newHeight / oldHeight;

    for (const layer of layers) {
      for (const frame of layer.keyframes) {
        frame.points = frame.points.map(p => ({
          x: p.x * sx,
          y: p.y * sy
        }));

        calculateFrame(frame);
      }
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
    setStatus("draw a bigger shape.");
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

  setStatus("shape transformed.");
}

function redrawOriginal() {
  const width = drawCanvas.clientWidth;
  const height = drawCanvas.clientHeight;

  clearCanvas(drawCtx, width, height);

  if (rawPoints.length < 2) return;

  drawCtx.beginPath();
  drawCtx.moveTo(rawPoints[0].x, rawPoints[0].y);

  for (let i = 1; i < rawPoints.length; i++) {
    drawCtx.lineTo(rawPoints[i].x, rawPoints[i].y);
  }

  drawCtx.strokeStyle = activeLayerData()?.stroke || "red";
  drawCtx.lineWidth = 3;
  drawCtx.lineCap = "round";
  drawCtx.lineJoin = "round";
  drawCtx.stroke();
}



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
    ) {
      segment++;
    }

    const a = path[segment - 1];
    const b = path[segment];

    const length =
      distances[segment] - distances[segment - 1];

    const f = length
      ? (target - distances[segment - 1]) / length
      : 0;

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
  const allFrames = layers.flatMap(layer =>
    layer.keyframes.filter(frame =>
      frame.coefficients.length === N
    )
  );

  if (!allFrames.length) {
    selectedFrequencies = [];
    $("coefficientCount").textContent = 0;
    return;
  }

  const averages = [];

  for (let k = 0; k < N; k++) {
    let total = 0;

    for (const frame of allFrames) {
      total += frame.coefficients[k].amplitude;
    }

    averages.push({
      frequency: allFrames[0].coefficients[k].frequency,
      amplitude: total / allFrames.length
    });
  }

  const count = Math.min(
    N,
    Math.max(1, Number($("terms").value))
  );

  selectedFrequencies = averages
    .sort((a, b) => b.amplitude - a.amplitude)
    .slice(0, count)
    .map(item => item.frequency)
    .sort((a, b) => a - b);

  $("coefficientCount").textContent =
    selectedFrequencies.length;
}

function getCoefficient(frame, frequency) {
  return frame.coefficients.find(
    c => c.frequency === frequency
  );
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



function drawLayer(ctx, layer, progress, width, height) {
  const keyframes = layer.keyframes;

  if (!keyframes.length) return;

  const valid = keyframes.filter(
    frame => frame.coefficients.length === N
  );

  if (!valid.length) return;

  let points;

  if (valid.length === 1) {
    const coeffs = interpolateCoefficients(
      valid[0],
      valid[0],
      0
    );

    points = reconstruct(coeffs);
  } else {
    const scaled = progress * valid.length;
    const index = Math.min(
      Math.floor(scaled),
      valid.length - 1
    );

    const amount = scaled - index;

    const a = valid[index];
    const b = valid[(index + 1) % valid.length];

    points = reconstruct(
      interpolateCoefficients(a, b, amount)
    );
  }

  if (!points.length) return;

  ctx.beginPath();

  points.forEach((p, i) => {
    const x = (p.x + 0.5) * width;
    const y = (0.5 - p.y) * height;

    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });

  ctx.closePath();

  if (layer.fill !== "transparent") {
    ctx.fillStyle = layer.fill;
    ctx.fill();
  }

  if (layer.strokeWidth > 0) {
    ctx.strokeStyle = layer.stroke;
    ctx.lineWidth = layer.strokeWidth * width / EXPORT_SIZE;
    ctx.lineJoin = "round";
    ctx.stroke();
  }
}

function renderScene(ctx, progress, width, height) {
  for (const layer of layers) {
    drawLayer(ctx, layer, progress, width, height);
  }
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

function drawActiveEpicycles() {
  const frame = activeFrameData();

  if (!frame || frame.coefficients.length !== N) return;

  const width = resultCanvas.clientWidth;
  const height = resultCanvas.clientHeight;

  let x = 0;
  let y = 0;

  const coeffs = frame.coefficients
    .filter(c => selectedFrequencies.includes(c.frequency))
    .sort((a, b) => a.frequency - b.frequency);

  for (const c of coeffs) {
    const oldX = x;
    const oldY = y;

    x += c.re;
    y += c.im;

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

    resultCtx.strokeStyle = "red";
    resultCtx.stroke();
  }
}


function addLayer() {
  stopAnimation();

  const layer = createLayer(`layer ${layers.length + 1}`);

  layers.push(layer);
  activeLayer = layers.length - 1;
  activeKeyframe = 0;

  loadActiveKeyframe();
  updateLayerControls();
  updateFrequencies();

  setStatus("new layer added.");
}

function deleteLayer() {
  if (layers.length <= 1) {
    setStatus("you need at least one layer.");
    return;
  }

  stopAnimation();

  layers.splice(activeLayer, 1);
  activeLayer = Math.min(activeLayer, layers.length - 1);
  activeKeyframe = 0;

  loadActiveKeyframe();
  updateLayerControls();
  updateFrequencies();

  setStatus("layer deleted.");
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

  setStatus("new keyframe added. Draw the next pose.");
}

function deleteKeyframe() {
  const layer = activeLayerData();

  if (layer.keyframes.length <= 1) {
    setStatus("each layer needs at least one keyframe.");
    return;
  }

  stopAnimation();

  layer.keyframes.splice(activeKeyframe, 1);
  activeKeyframe = Math.min(
    activeKeyframe,
    layer.keyframes.length - 1
  );

  updateFrequencies();
  loadActiveKeyframe();

  setStatus("keyframe deleted.");
}


function renderAnimation(timestamp) {
  if (!animating) return;

  const duration =
    Number($("duration").value) * 1000 / previewSpeed;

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

  const width = resultCanvas.clientWidth;
  const height = resultCanvas.clientHeight;

  clearCanvas(resultCtx, width, height);
  renderScene(resultCtx, progress, width, height);

  animationId = requestAnimationFrame(renderAnimation);
}

function playAnimation() {
  const hasAnimation = layers.some(
    layer => layer.keyframes.length > 1
  );

  if (!hasAnimation) {
    setStatus("add another keyframe to at least one layer.");
    return;
  }

  const incomplete = layers.some(layer =>
    layer.keyframes.some(frame =>
      frame.coefficients.length !== N
    )
  );

  if (incomplete) {
    setStatus("draw every keyframe before playing.");
    return;
  }

  stopAnimation();

  animating = true;
  animationStart = performance.now();

  $("state").textContent = "animating";
  setStatus("playing animation...");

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

  rawPoints = [];
  previousDrawing = [];

  activeFrameData().points = [];
  activeFrameData().coefficients = [];

  $("pointCount").textContent = 0;

  updateFrequencies();
  redrawOriginal();
  renderPreview();

  setStatus("current keyframe cleared.");
});

$("undoBtn").addEventListener("click", () => {
  stopAnimation();

  rawPoints = previousDrawing.map(p => ({ ...p }));
  previousDrawing = [];

  activeFrameData().points = rawPoints.map(p => ({ ...p }));

  calculateFrame(activeFrameData());
  updateFrequencies();

  $("pointCount").textContent = rawPoints.length;

  redrawOriginal();
  renderPreview();

  setStatus("undo complete.");
});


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
    stroke: layer.stroke,
    strokeWidth: layer.strokeWidth,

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
      if (frame.points.length >= 5) {
        calculateFrame(frame);
      }
    }
  }

  const incomplete = layers.some(layer =>
    layer.keyframes.some(frame =>
      frame.coefficients.length !== N
    )
  );

  if (incomplete) {
    setStatus("every keyframe needs a completed drawing.");
    return;
  }

  const data = makeProjectJSON();

  downloadBlob(
    new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json"
    }),
    "fourier-character.json"
  );

  setStatus("complete Fourier asset exported as JSON.");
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

  setStatus("preview PNG exported.");
});

// Sprite sheets are no longer the primary export format.
$("exportSheetBtn").addEventListener("click", () => {
  setStatus("use JSON export for the complete animated asset.");
});


$("importBtn").addEventListener("click", () => {
  $("fileInput").click();
});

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

    const importedLayers = data.layers.map(layer => {
      if (
        !Array.isArray(layer.keyframes) ||
        !layer.keyframes.length
      ) {
        throw new Error("Invalid layer keyframes.");
      }

      return {
        name: String(layer.name || "layer"),
        fill: /^#[0-9a-f]{6}$/i.test(layer.fill)
          ? layer.fill
          : "transparent",
        stroke: /^#[0-9a-f]{6}$/i.test(layer.stroke)
          ? layer.stroke
          : "#171717",
        strokeWidth: Math.max(
          0,
          Math.min(20, Number(layer.strokeWidth) || 0)
        ),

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

          return {
            points: [],
            coefficients
          };
        })
      };
    });

    stopAnimation();

    layers = importedLayers;
    activeLayer = 0;
    activeKeyframe = 0;

    const duration = Number(data.animation?.duration);

    if (Number.isFinite(duration)) {
      $("duration").value = Math.max(0.5, Math.min(8, duration));
      $("durationValue").textContent =
        Number($("duration").value).toFixed(1);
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
    updateLayerControls();

    $("state").textContent = "ready";

    setStatus(
      `${layers.length} layers imported with Fourier animation data.`
    );
  } catch (error) {
    setStatus("import error: " + error.message);
  }

  event.target.value = "";
});


createEditorControls();

layers = [
  createLayer("body", "#f5d329")
];

resizeCanvases();
updateLayerControls();
updateFrequencies();

window.addEventListener("resize", () => {
  stopAnimation();
  resizeCanvases();
});

setStatus("draw your first layer.");
