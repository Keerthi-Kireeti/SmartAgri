import * as ort from 'onnxruntime-web';

const MODEL_URL = 'https://huggingface.co/imaflower/plantvillage-mobilenetv3/resolve/main/model.onnx?download=true';
const LABELS_URL = 'https://huggingface.co/imaflower/plantvillage-mobilenetv3/resolve/main/class_names.json?download=true';

// Vite does not automatically expose ONNX Runtime's WASM binaries from node_modules.
// Point the runtime at the published package assets so the browser can actually start inference.
ort.env.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/';
ort.env.wasm.numThreads = 1;
ort.env.wasm.simd = true;

let sessionPromise: Promise<ort.InferenceSession> | null = null;
let labelsPromise: Promise<string[]> | null = null;

async function fetchWithTimeout(url: string, timeoutMs = 60000) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal, cache: 'force-cache' });
    if (!response.ok) throw new Error(`Model download failed (${response.status}).`);
    return response;
  } catch (error) {
    if ((error as Error)?.name === 'AbortError') throw new Error('The AI model took too long to download. Check your internet connection and try again.');
    throw error;
  } finally {
    window.clearTimeout(timer);
  }
}

async function getSession() {
  if (!sessionPromise) {
    sessionPromise = (async () => {
      const response = await fetchWithTimeout(MODEL_URL);
      const buffer = await response.arrayBuffer();
      if (buffer.byteLength < 100_000) throw new Error('The AI model download was incomplete. Please refresh and try again.');
      try {
        return await ort.InferenceSession.create(buffer, {
          executionProviders: ['wasm'],
          graphOptimizationLevel: 'all',
        });
      } catch (error) {
        throw new Error(`The browser AI engine could not load the disease model: ${error instanceof Error ? error.message : 'unknown ONNX error'}`);
      }
    })().catch((error) => {
      sessionPromise = null;
      throw error;
    });
  }
  return sessionPromise;
}

async function getLabels() {
  if (!labelsPromise) {
    labelsPromise = fetchWithTimeout(LABELS_URL, 30000).then(async (r) => {
      const json = await r.json();
      const labels = Array.isArray(json) ? json : Array.isArray(json?.class_names) ? json.class_names : Array.isArray(json?.labels) ? json.labels : null;
      if (!labels?.length) throw new Error('The disease model labels could not be loaded.');
      return labels.map(String);
    }).catch((error) => {
      labelsPromise = null;
      throw error;
    });
  }
  return labelsPromise;
}

function softmax(values: Float32Array | number[]) {
  const arr = Array.from(values);
  const max = Math.max(...arr);
  const exps = arr.map(v => Math.exp(v - max));
  const sum = exps.reduce((a, b) => a + b, 0) || 1;
  return exps.map(v => v / sum);
}

async function imageToTensor(dataUrl: string) {
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('The selected image could not be decoded. Try JPG or PNG.'));
    img.src = dataUrl;
  });
  if (!image.naturalWidth || !image.naturalHeight) throw new Error('The image has no readable dimensions.');

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas unavailable in this browser.');

  // Match the model card preprocessing: resize to 256 then center crop.
  const scale = Math.max(256 / image.naturalWidth, 256 / image.naturalHeight);
  const w = image.naturalWidth * scale;
  const h = image.naturalHeight * scale;
  ctx.drawImage(image, (256 - w) / 2, (256 - h) / 2, w, h);
  const pixels = ctx.getImageData(0, 0, 256, 256).data;
  const data = new Float32Array(3 * 256 * 256);
  const mean = [0.485, 0.456, 0.406];
  const std = [0.229, 0.224, 0.225];
  const plane = 256 * 256;
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const src = (y * 256 + x) * 4;
      const dst = y * 256 + x;
      data[dst] = (pixels[src] / 255 - mean[0]) / std[0];
      data[plane + dst] = (pixels[src + 1] / 255 - mean[1]) / std[1];
      data[2 * plane + dst] = (pixels[src + 2] / 255 - mean[2]) / std[2];
    }
  }
  return new ort.Tensor('float32', data, [1, 3, 256, 256]);
}

function extractLogits(output: ort.Tensor) {
  const data = output.data;
  if (!(data instanceof Float32Array || Array.isArray(data))) throw new Error('Unexpected AI model output format.');
  return data as Float32Array;
}

export async function analyzePlantImage(dataUrl: string) {
  if (!navigator.onLine) throw new Error('Internet is required the first time the disease model is downloaded. Please connect to the internet and try again.');
  const [session, labels, tensor] = await Promise.all([getSession(), getLabels(), imageToTensor(dataUrl)]);
  const inputName = session.inputNames[0];
  if (!inputName) throw new Error('The disease model has no input tensor.');
  const outputs = await session.run({ [inputName]: tensor });
  const output = outputs[session.outputNames[0]];
  if (!output) throw new Error('The disease model returned no output.');
  const logits = extractLogits(output);
  if (logits.length !== labels.length) throw new Error(`Model/label mismatch: model returned ${logits.length} scores but ${labels.length} labels were loaded.`);
  const probs = softmax(logits);
  const ranked = probs.map((score, index) => ({ label: labels[index] ?? `Class ${index}`, score, index })).sort((a, b) => b.score - a.score);
  const top = ranked[0];
  if (!top) throw new Error('The disease model produced an empty prediction.');
  const parts = top.label.split('___');
  const crop = (parts[0] ?? 'Unknown').replace(/_/g, ' ').trim();
  const disease = (parts[1] ?? 'Unknown').replace(/_/g, ' ').replace(/\(including sour\)/gi, '').trim();
  const healthy = /healthy/i.test(disease);
  const probability = Math.round(top.score * 100);
  return {
    crop,
    pestDisease: healthy ? 'Healthy' : disease,
    cropHealth: healthy ? 'Healthy' : probability >= 70 ? 'At Risk' : 'Monitor',
    probability,
    severity: healthy ? 'Low' : probability >= 80 ? 'High' : probability >= 55 ? 'Medium' : 'Low',
    confidence: probability,
    symptoms: healthy ? ['No disease pattern detected by the selected model'] : [`The model classified the image as ${disease}`],
    recommendations: healthy
      ? ['Continue routine crop monitoring', 'Maintain appropriate irrigation and nutrition']
      : ['Inspect nearby plants for similar symptoms', 'Remove or isolate clearly affected leaves where appropriate', 'Confirm the result with a local agronomist before treatment'],
    topPredictions: ranked.slice(0, 5).map(x => ({ label: x.label, score: Math.round(x.score * 100) })),
  };
}
