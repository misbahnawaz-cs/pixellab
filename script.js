/* ==========================================================
   PixelLab – image processing with JavaScript and Canvas
   Author: Misbah Nawaz

   Every image is a grid of pixels. The canvas gives us the
   pixels as one long array: [R, G, B, A, R, G, B, A, ...],
   each value from 0 to 255. Every filter below reads that
   array and writes a new one.
   ========================================================== */

const MAX_SIZE = 900;           // large photos are scaled down so filters stay fast

const originalCanvas = document.getElementById("originalCanvas");
const resultCanvas   = document.getElementById("resultCanvas");
const histCanvas     = document.getElementById("histCanvas");
const octx = originalCanvas.getContext("2d", { willReadFrequently: true });
const rctx = resultCanvas.getContext("2d", { willReadFrequently: true });
const hctx = histCanvas.getContext("2d");

let originalData = null;        // pixels of the loaded image (never changed)
let steps = [];                 // names of the filters applied, in order
let history = [];               // pixel data after each step (for Undo)

/* ---------- Small helpers ---------- */

// Keep a value inside 0..255
const clamp = v => (v < 0 ? 0 : v > 255 ? 255 : v);

// Perceived brightness of a pixel (ITU-R BT.601 weights)
const luminance = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;

// Make an empty ImageData the same size as another
const blankLike = img => new ImageData(img.width, img.height);

/* ---------- Colour filters (one pixel at a time) ---------- */

function grayscale(img) {
  const out = blankLike(img), s = img.data, d = out.data;
  for (let i = 0; i < s.length; i += 4) {
    const y = luminance(s[i], s[i + 1], s[i + 2]);
    d[i] = d[i + 1] = d[i + 2] = y;
    d[i + 3] = s[i + 3];
  }
  return out;
}

function invert(img) {
  const out = blankLike(img), s = img.data, d = out.data;
  for (let i = 0; i < s.length; i += 4) {
    d[i] = 255 - s[i]; d[i + 1] = 255 - s[i + 1]; d[i + 2] = 255 - s[i + 2];
    d[i + 3] = s[i + 3];
  }
  return out;
}

function sepia(img) {
  const out = blankLike(img), s = img.data, d = out.data;
  for (let i = 0; i < s.length; i += 4) {
    const r = s[i], g = s[i + 1], b = s[i + 2];
    d[i]     = clamp(0.393 * r + 0.769 * g + 0.189 * b);
    d[i + 1] = clamp(0.349 * r + 0.686 * g + 0.168 * b);
    d[i + 2] = clamp(0.272 * r + 0.534 * g + 0.131 * b);
    d[i + 3] = s[i + 3];
  }
  return out;
}

/* Otsu's method: tries every threshold 0..255 and picks the one
   that best separates the pixels into two groups (dark and light),
   i.e. the one with the largest "between-class variance". */
function otsuThreshold(img) {
  const s = img.data, hist = new Array(256).fill(0);
  for (let i = 0; i < s.length; i += 4) hist[Math.round(luminance(s[i], s[i + 1], s[i + 2]))]++;

  const total = s.length / 4;
  let sumAll = 0;
  for (let t = 0; t < 256; t++) sumAll += t * hist[t];

  let sumBack = 0, weightBack = 0, bestVar = -1, best = 128;
  for (let t = 0; t < 256; t++) {
    weightBack += hist[t];
    if (weightBack === 0) continue;
    const weightFore = total - weightBack;
    if (weightFore === 0) break;
    sumBack += t * hist[t];
    const meanBack = sumBack / weightBack;
    const meanFore = (sumAll - sumBack) / weightFore;
    const betweenVar = weightBack * weightFore * (meanBack - meanFore) ** 2;
    if (betweenVar > bestVar) { bestVar = betweenVar; best = t; }
  }
  return best;
}

function otsu(img) {
  const t = otsuThreshold(img);
  const out = blankLike(img), s = img.data, d = out.data;
  for (let i = 0; i < s.length; i += 4) {
    const v = luminance(s[i], s[i + 1], s[i + 2]) > t ? 255 : 0;
    d[i] = d[i + 1] = d[i + 2] = v;
    d[i + 3] = s[i + 3];
  }
  out.note = `threshold ${t}`;
  return out;
}

/* ---------- Convolution (each pixel + its 8 neighbours) ----------
   A 3×3 kernel is a small grid of weights. For every pixel we
   multiply it and its neighbours by the weights and add them up.
   Different weights give blur, sharpen, emboss, edges, ...        */

const KERNELS = {
  blur:    { k: [1, 2, 1,  2, 4, 2,  1, 2, 1], divisor: 16, offset: 0 },   // Gaussian
  sharpen: { k: [0, -1, 0, -1, 5, -1, 0, -1, 0], divisor: 1, offset: 0 },
  emboss:  { k: [-2, -1, 0, -1, 1, 1, 0, 1, 2], divisor: 1, offset: 0 },
};

function convolve(img, { k, divisor, offset }) {
  const { width: w, height: h } = img;
  const out = blankLike(img), s = img.data, d = out.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, n = 0;
      for (let ky = -1; ky <= 1; ky++) {
        // edge pixels reuse the nearest row/column ("clamp to edge")
        const yy = Math.min(h - 1, Math.max(0, y + ky));
        for (let kx = -1; kx <= 1; kx++) {
          const xx = Math.min(w - 1, Math.max(0, x + kx));
          const p = (yy * w + xx) * 4, weight = k[n++];
          r += s[p] * weight; g += s[p + 1] * weight; b += s[p + 2] * weight;
        }
      }
      const i = (y * w + x) * 4;
      d[i]     = clamp(r / divisor + offset);
      d[i + 1] = clamp(g / divisor + offset);
      d[i + 2] = clamp(b / divisor + offset);
      d[i + 3] = s[i + 3];
    }
  }
  return out;
}

/* Sobel edge detection: two kernels measure how fast brightness
   changes left-to-right (Gx) and top-to-bottom (Gy). The edge
   strength is the length of that change: sqrt(Gx² + Gy²).       */
function sobel(img) {
  const { width: w, height: h } = img;
  const gray = grayscale(img).data;
  const out = blankLike(img), d = out.data;
  const gxK = [-1, 0, 1, -2, 0, 2, -1, 0, 1];
  const gyK = [-1, -2, -1, 0, 0, 0, 1, 2, 1];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let gx = 0, gy = 0, n = 0;
      for (let ky = -1; ky <= 1; ky++) {
        const yy = Math.min(h - 1, Math.max(0, y + ky));
        for (let kx = -1; kx <= 1; kx++) {
          const xx = Math.min(w - 1, Math.max(0, x + kx));
          const v = gray[(yy * w + xx) * 4];
          gx += v * gxK[n]; gy += v * gyK[n]; n++;
        }
      }
      const i = (y * w + x) * 4;
      d[i] = d[i + 1] = d[i + 2] = clamp(Math.hypot(gx, gy));
      d[i + 3] = 255;
    }
  }
  return out;
}

/* ---------- Brightness and contrast (live sliders) ---------- */

function adjust(img, brightness, contrast) {
  if (brightness === 0 && contrast === 0) return img;
  // standard contrast correction factor
  const f = (259 * (contrast + 255)) / (255 * (259 - contrast));
  const out = blankLike(img), s = img.data, d = out.data;
  for (let i = 0; i < s.length; i += 4) {
    d[i]     = clamp(f * (s[i]     - 128) + 128 + brightness);
    d[i + 1] = clamp(f * (s[i + 1] - 128) + 128 + brightness);
    d[i + 2] = clamp(f * (s[i + 2] - 128) + 128 + brightness);
    d[i + 3] = s[i + 3];
  }
  return out;
}

/* ---------- Histogram ---------- */

function drawHistogram(img) {
  const s = img.data;
  const r = new Array(256).fill(0), g = r.slice(), b = r.slice(), l = r.slice();
  for (let i = 0; i < s.length; i += 4) {
    r[s[i]]++; g[s[i + 1]]++; b[s[i + 2]]++;
    l[Math.round(luminance(s[i], s[i + 1], s[i + 2]))]++;
  }
  const W = histCanvas.width, H = histCanvas.height;
  const max = Math.max(...r, ...g, ...b, ...l) || 1;
  hctx.clearRect(0, 0, W, H);
  const series = [[r, "#f87171"], [g, "#4ade80"], [b, "#60a5fa"], [l, "#e2e8f0"]];
  for (const [values, colour] of series) {
    hctx.beginPath();
    for (let t = 0; t < 256; t++) {
      const x = (t / 255) * W;
      const y = H - (values[t] / max) * (H - 6);
      t === 0 ? hctx.moveTo(x, y) : hctx.lineTo(x, y);
    }
    hctx.strokeStyle = colour;
    hctx.lineWidth = 1.5;
    hctx.stroke();
  }
}

/* ---------- Putting it together ---------- */

const FILTERS = {
  grayscale: ["Grayscale", grayscale],
  invert:    ["Invert", invert],
  sepia:     ["Sepia", sepia],
  otsu:      ["Otsu threshold", otsu],
  blur:      ["Gaussian blur", img => convolve(img, KERNELS.blur)],
  sharpen:   ["Sharpen", img => convolve(img, KERNELS.sharpen)],
  emboss:    ["Emboss", img => convolve(img, KERNELS.emboss)],
  sobel:     ["Sobel edges", sobel],
};

const brightness = document.getElementById("brightness");
const contrast   = document.getElementById("contrast");

function currentBase() {
  return history.length ? history[history.length - 1] : originalData;
}

function render() {
  if (!originalData) return;
  const b = Number(brightness.value), c = Number(contrast.value);
  document.getElementById("brightnessVal").textContent = b;
  document.getElementById("contrastVal").textContent = c;
  const finalImg = adjust(currentBase(), b, c);
  rctx.putImageData(finalImg, 0, 0);
  drawHistogram(finalImg);
  document.getElementById("steps").textContent = steps.length ? steps.join(" → ") : "none";
}

function applyFilter(key) {
  if (!originalData) { alert("Please upload an image or use the sample image first."); return; }
  const [name, fn] = FILTERS[key];
  const start = performance.now();
  const result = fn(currentBase());
  const ms = (performance.now() - start).toFixed(1);
  history.push(result);
  steps.push(result.note ? `${name} (${result.note})` : name);
  const px = (originalData.width * originalData.height).toLocaleString();
  document.getElementById("timing").textContent = `${name} processed ${px} pixels in ${ms} ms.`;
  render();
}

function loadImage(source) {
  // scale down big images, keeping the shape
  const scale = Math.min(1, MAX_SIZE / Math.max(source.width, source.height));
  const w = Math.round(source.width * scale), h = Math.round(source.height * scale);
  for (const c of [originalCanvas, resultCanvas]) { c.width = w; c.height = h; }
  octx.drawImage(source, 0, 0, w, h);
  originalData = octx.getImageData(0, 0, w, h);
  steps = []; history = [];
  brightness.value = 0; contrast.value = 0;
  document.getElementById("timing").textContent = "";
  document.getElementById("imageInfo").textContent = `Image loaded: ${w} × ${h} pixels. Your image never leaves your device.`;
  document.getElementById("downloadBtn").disabled = false;
  render();
}

// A sample picture drawn with code, so the app works without an upload
function sampleImage() {
  const c = document.createElement("canvas");
  c.width = 800; c.height = 520;
  const x = c.getContext("2d");
  const sky = x.createLinearGradient(0, 0, 0, 520);
  sky.addColorStop(0, "#1e3a8a"); sky.addColorStop(0.55, "#f97316"); sky.addColorStop(1, "#fde68a");
  x.fillStyle = sky; x.fillRect(0, 0, 800, 520);
  x.fillStyle = "#fef3c7"; x.beginPath(); x.arc(560, 250, 70, 0, Math.PI * 2); x.fill();
  x.fillStyle = "#1f2937";
  x.beginPath(); x.moveTo(0, 520); x.lineTo(0, 330); x.lineTo(160, 210); x.lineTo(300, 340);
  x.lineTo(430, 230); x.lineTo(620, 380); x.lineTo(800, 280); x.lineTo(800, 520); x.fill();
  x.fillStyle = "#065f46"; x.fillRect(0, 440, 800, 80);
  x.fillStyle = "#ffffff"; x.font = "bold 56px Arial"; x.fillText("PixelLab", 40, 90);
  return c;
}

/* ---------- Buttons and inputs ---------- */

document.querySelectorAll("[data-filter]").forEach(btn =>
  btn.addEventListener("click", () => applyFilter(btn.dataset.filter)));

brightness.addEventListener("input", render);
contrast.addEventListener("input", render);

document.getElementById("undoBtn").addEventListener("click", () => {
  history.pop(); steps.pop(); render();
});

document.getElementById("resetBtn").addEventListener("click", () => {
  history = []; steps = []; brightness.value = 0; contrast.value = 0;
  document.getElementById("timing").textContent = "";
  render();
});

document.getElementById("sampleBtn").addEventListener("click", () => loadImage(sampleImage()));

document.getElementById("fileInput").addEventListener("change", e => {
  const file = e.target.files[0];
  if (!file) return;
  const img = new Image();
  img.onload = () => { loadImage(img); URL.revokeObjectURL(img.src); };
  img.onerror = () => alert("Sorry, that file could not be opened as an image.");
  img.src = URL.createObjectURL(file);
});

document.getElementById("downloadBtn").addEventListener("click", () => {
  const link = document.createElement("a");
  link.download = "pixellab-result.png";
  link.href = resultCanvas.toDataURL("image/png");
  link.click();
});

// Start with the sample image so visitors see something right away
loadImage(sampleImage());
