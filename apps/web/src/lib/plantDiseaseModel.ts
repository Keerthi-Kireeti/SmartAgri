import * as ort from 'onnxruntime-web';
import type { PestDetection } from '@/types';

const MODEL_URL = 'https://huggingface.co/imaflower/plantvillage-mobilenetv3/resolve/main/model.onnx?download=true';
const MODEL_DATA_URL = 'https://huggingface.co/imaflower/plantvillage-mobilenetv3/resolve/main/model.onnx.data?download=true';
const LABELS_URL = 'https://huggingface.co/imaflower/plantvillage-mobilenetv3/resolve/main/class_names.json?download=true';
const MODEL_DATA_PATH = 'model.onnx.data';
const KAGGLE_MODELS_PATH = '/models/kaggle';
const KAGGLE_DISEASE_MODEL_URL = `${KAGGLE_MODELS_PATH}/disease_classifier.onnx`;
const KAGGLE_DISEASE_LABELS_URL = `${KAGGLE_MODELS_PATH}/disease_labels.json`;
const RICE_DISEASE_MODEL_URL = '/models/rice/disease_classifier.onnx';
const RICE_DISEASE_LABELS_URL = '/models/rice/disease_labels.json';
const RICE_DISEASE_CLASSES = [
  'Rice Healthy',
  'Rice Blast',
  'Rice Brown Spot',
  'Rice Leaf Smut',
  'Rice Tungro',
  'Rice Sheath Blight',
];
const KAGGLE_PEST_MODEL_URL = `${KAGGLE_MODELS_PATH}/pest_detector.onnx`;
const KAGGLE_PEST_METADATA_URL = `${KAGGLE_MODELS_PATH}/pest_metadata.json`;
const IMAGE_RESIZE_SIZE = 256;
const MODEL_INPUT_SIZE = 224;
const DEFAULT_PEST_SCORE_THRESHOLD = 0.25;

interface PestModelMetadata {
  class_names: string[];
  input_size: number;
  input_name: string;
  output_name: string;
  output_layout: 'xyxy_score_class';
}

interface LetterboxGeometry {
  scale: number;
  offsetX: number;
  offsetY: number;
  sourceWidth: number;
  sourceHeight: number;
}

// Serve ONNX Runtime's WASM binaries from the published package assets.
ort.env.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/';
ort.env.wasm.numThreads = 1;
ort.env.wasm.simd = true;

let sessionPromise: Promise<ort.InferenceSession> | null = null;
let labelsPromise: Promise<string[]> | null = null;
let kaggleDiseaseSessionPromise: Promise<ort.InferenceSession> | null = null;
let kaggleDiseaseLabelsPromise: Promise<string[]> | null = null;
let riceDiseaseSessionPromise: Promise<ort.InferenceSession> | null = null;
let riceDiseaseLabelsPromise: Promise<string[]> | null = null;
let pestSessionPromise: Promise<ort.InferenceSession> | null = null;
let pestMetadataPromise: Promise<PestModelMetadata> | null = null;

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
      const [response, externalDataResponse] = await Promise.all([
        fetchWithTimeout(MODEL_URL),
        fetchWithTimeout(MODEL_DATA_URL),
      ]);
      const [buffer, externalData] = await Promise.all([
        response.arrayBuffer(),
        externalDataResponse.arrayBuffer(),
      ]);
      if (buffer.byteLength < 100_000) throw new Error('The AI model download was incomplete. Please refresh and try again.');
      if (externalData.byteLength < 100_000) throw new Error('The AI model weights download was incomplete. Please refresh and try again.');
      try {
        return await ort.InferenceSession.create(buffer, {
          executionProviders: ['wasm'],
          graphOptimizationLevel: 'all',
          externalData: [{ path: MODEL_DATA_PATH, data: new Uint8Array(externalData) }],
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

async function getKaggleDiseaseSession() {
  if (!kaggleDiseaseSessionPromise) {
    kaggleDiseaseSessionPromise = (async () => {
      const response = await fetchWithTimeout(KAGGLE_DISEASE_MODEL_URL);
      const buffer = await response.arrayBuffer();
      if (buffer.byteLength < 100_000) throw new Error('The Kaggle crop disease model download was incomplete.');
      return ort.InferenceSession.create(buffer, {
        executionProviders: ['wasm'],
        graphOptimizationLevel: 'all',
      });
    })().catch((error) => {
      kaggleDiseaseSessionPromise = null;
      throw new Error(`The browser AI engine could not load the Kaggle disease model: ${error instanceof Error ? error.message : 'unknown ONNX error'}`);
    });
  }
  return kaggleDiseaseSessionPromise;
}

async function getKaggleDiseaseLabels() {
  if (!kaggleDiseaseLabelsPromise) {
    kaggleDiseaseLabelsPromise = fetchWithTimeout(KAGGLE_DISEASE_LABELS_URL, 30000).then(async response => {
      const json = await response.json();
      const labels = Array.isArray(json) ? json : Array.isArray(json?.classes) ? json.classes : Array.isArray(json?.labels) ? json.labels : null;
      if (!labels?.length) throw new Error('The Kaggle disease model labels could not be loaded.');
      return labels.map(String);
    }).catch((error) => {
      kaggleDiseaseLabelsPromise = null;
      throw error;
    });
  }
  return kaggleDiseaseLabelsPromise;
}

async function getRiceDiseaseSession() {
  if (!riceDiseaseSessionPromise) {
    riceDiseaseSessionPromise = (async () => {
      const response = await fetchWithTimeout(RICE_DISEASE_MODEL_URL);
      const buffer = await response.arrayBuffer();
      if (buffer.byteLength < 100_000) throw new Error('The rice disease model download was incomplete.');
      return ort.InferenceSession.create(buffer, {
        executionProviders: ['wasm'],
        graphOptimizationLevel: 'all',
      });
    })().catch((error) => {
      riceDiseaseSessionPromise = null;
      throw new Error(`The browser AI engine could not load the rice disease model: ${error instanceof Error ? error.message : 'unknown ONNX error'}`);
    });
  }
  return riceDiseaseSessionPromise;
}

async function getRiceDiseaseLabels() {
  if (!riceDiseaseLabelsPromise) {
    riceDiseaseLabelsPromise = fetchWithTimeout(RICE_DISEASE_LABELS_URL, 30000).then(async response => {
      const json = await response.json();
      const labels = Array.isArray(json) ? json : Array.isArray(json?.classes) ? json.classes : null;
      if (!Array.isArray(labels) || labels.length !== RICE_DISEASE_CLASSES.length || labels.some((label, index) => label !== RICE_DISEASE_CLASSES[index])) {
        throw new Error('The rice disease model labels do not match the reviewed six-class dataset taxonomy.');
      }
      return labels.map(String);
    }).catch((error) => {
      riceDiseaseLabelsPromise = null;
      throw error;
    });
  }
  return riceDiseaseLabelsPromise;
}

async function getPestSession() {
  if (!pestSessionPromise) {
    pestSessionPromise = (async () => {
      const response = await fetchWithTimeout(KAGGLE_PEST_MODEL_URL);
      const buffer = await response.arrayBuffer();
      if (buffer.byteLength < 100_000) throw new Error('The Kaggle pest detector download was incomplete.');
      return ort.InferenceSession.create(buffer, {
        executionProviders: ['wasm'],
        graphOptimizationLevel: 'all',
      });
    })().catch((error) => {
      pestSessionPromise = null;
      throw new Error(`The browser AI engine could not load the Kaggle pest detector: ${error instanceof Error ? error.message : 'unknown ONNX error'}`);
    });
  }
  return pestSessionPromise;
}

async function getPestMetadata() {
  if (!pestMetadataPromise) {
    pestMetadataPromise = fetchWithTimeout(KAGGLE_PEST_METADATA_URL, 30000).then(async response => {
      const metadata = await response.json() as Partial<PestModelMetadata>;
      if (
        !Array.isArray(metadata.class_names)
        || metadata.class_names.length !== 12
        || !Number.isInteger(metadata.input_size)
        || !metadata.input_name
        || !metadata.output_name
        || metadata.output_layout !== 'xyxy_score_class'
      ) {
        throw new Error('The Kaggle pest detector metadata is incomplete or invalid.');
      }
      return metadata as PestModelMetadata;
    }).catch((error) => {
      pestMetadataPromise = null;
      throw error;
    });
  }
  return pestMetadataPromise;
}

function softmax(values: Float32Array | number[], temperature = 1) {
  const arr = Array.from(values, value => value / temperature);
  const max = Math.max(...arr);
  const exps = arr.map(value => Math.exp(value - max));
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
  canvas.width = MODEL_INPUT_SIZE;
  canvas.height = MODEL_INPUT_SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas unavailable in this browser.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Resize the shorter side to 256, then center-crop to the model's 224px input.
  const scale = IMAGE_RESIZE_SIZE / Math.min(image.naturalWidth, image.naturalHeight);
  const w = image.naturalWidth * scale;
  const h = image.naturalHeight * scale;
  ctx.drawImage(image, (MODEL_INPUT_SIZE - w) / 2, (MODEL_INPUT_SIZE - h) / 2, w, h);
  const pixels = ctx.getImageData(0, 0, MODEL_INPUT_SIZE, MODEL_INPUT_SIZE).data;
  const data = new Float32Array(3 * MODEL_INPUT_SIZE * MODEL_INPUT_SIZE);
  const mean = [0.485, 0.456, 0.406];
  const std = [0.229, 0.224, 0.225];
  const plane = MODEL_INPUT_SIZE * MODEL_INPUT_SIZE;
  for (let y = 0; y < MODEL_INPUT_SIZE; y++) {
    for (let x = 0; x < MODEL_INPUT_SIZE; x++) {
      const src = (y * MODEL_INPUT_SIZE + x) * 4;
      const dst = y * MODEL_INPUT_SIZE + x;
      data[dst] = (pixels[src] / 255 - mean[0]) / std[0];
      data[plane + dst] = (pixels[src + 1] / 255 - mean[1]) / std[1];
      data[2 * plane + dst] = (pixels[src + 2] / 255 - mean[2]) / std[2];
    }
  }
  return new ort.Tensor('float32', data, [1, 3, MODEL_INPUT_SIZE, MODEL_INPUT_SIZE]);
}

async function imageToKaggleTensor(dataUrl: string) {
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('The selected image could not be decoded. Try JPG or PNG.'));
    img.src = dataUrl;
  });
  if (!image.naturalWidth || !image.naturalHeight) throw new Error('The image has no readable dimensions.');

  const canvas = document.createElement('canvas');
  canvas.width = MODEL_INPUT_SIZE;
  canvas.height = MODEL_INPUT_SIZE;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Canvas unavailable in this browser.');
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, MODEL_INPUT_SIZE, MODEL_INPUT_SIZE);

  const pixels = context.getImageData(0, 0, MODEL_INPUT_SIZE, MODEL_INPUT_SIZE).data;
  const data = new Float32Array(3 * MODEL_INPUT_SIZE * MODEL_INPUT_SIZE);
  const mean = [0.485, 0.456, 0.406];
  const std = [0.229, 0.224, 0.225];
  const plane = MODEL_INPUT_SIZE * MODEL_INPUT_SIZE;
  for (let y = 0; y < MODEL_INPUT_SIZE; y++) {
    for (let x = 0; x < MODEL_INPUT_SIZE; x++) {
      const source = (y * MODEL_INPUT_SIZE + x) * 4;
      const destination = y * MODEL_INPUT_SIZE + x;
      data[destination] = (pixels[source] / 255 - mean[0]) / std[0];
      data[plane + destination] = (pixels[source + 1] / 255 - mean[1]) / std[1];
      data[2 * plane + destination] = (pixels[source + 2] / 255 - mean[2]) / std[2];
    }
  }
  return new ort.Tensor('float32', data, [1, 3, MODEL_INPUT_SIZE, MODEL_INPUT_SIZE]);
}

async function imageToPestTensor(dataUrl: string, inputSize: number) {
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('The selected image could not be decoded. Try JPG or PNG.'));
    img.src = dataUrl;
  });
  if (!image.naturalWidth || !image.naturalHeight) throw new Error('The image has no readable dimensions.');

  const scale = Math.min(inputSize / image.naturalWidth, inputSize / image.naturalHeight);
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  const offsetX = (inputSize - width) / 2;
  const offsetY = (inputSize - height) / 2;
  const canvas = document.createElement('canvas');
  canvas.width = inputSize;
  canvas.height = inputSize;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Canvas unavailable in this browser.');
  context.fillStyle = 'rgb(114, 114, 114)';
  context.fillRect(0, 0, inputSize, inputSize);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, offsetX, offsetY, width, height);

  const pixels = context.getImageData(0, 0, inputSize, inputSize).data;
  const data = new Float32Array(3 * inputSize * inputSize);
  const plane = inputSize * inputSize;
  for (let y = 0; y < inputSize; y++) {
    for (let x = 0; x < inputSize; x++) {
      const source = (y * inputSize + x) * 4;
      const destination = y * inputSize + x;
      data[destination] = pixels[source] / 255;
      data[plane + destination] = pixels[source + 1] / 255;
      data[2 * plane + destination] = pixels[source + 2] / 255;
    }
  }
  return {
    tensor: new ort.Tensor('float32', data, [1, 3, inputSize, inputSize]),
    geometry: {
      scale,
      offsetX,
      offsetY,
      sourceWidth: image.naturalWidth,
      sourceHeight: image.naturalHeight,
    } satisfies LetterboxGeometry,
  };
}

function extractLogits(output: ort.Tensor) {
  const data = output.data;
  if (!(data instanceof Float32Array || Array.isArray(data))) throw new Error('Unexpected AI model output format.');
  return data as Float32Array;
}

export function parseModelLabel(label: string) {
  const cropPrefixes = [
    { prefix: 'Pepper__bell___', crop: 'Bell pepper' },
    { prefix: 'Potato___', crop: 'Potato' },
    { prefix: 'Tomato_', crop: 'Tomato' },
  ];
  const match = cropPrefixes.find(({ prefix }) => label.toLowerCase().startsWith(prefix.toLowerCase()));
  if (match) {
    const disease = label.slice(match.prefix.length).replace(/_+/g, ' ').trim();
    return { crop: match.crop, disease: disease || 'Unknown' };
  }

  const [rawCrop, rawDisease] = label.split('___');
  return {
    crop: rawCrop ? rawCrop.replace(/_+/g, ' ').trim() : 'Unknown',
    disease: rawDisease ? rawDisease.replace(/_+/g, ' ').trim() : label.replace(/_+/g, ' ').trim(),
  };
}

export function parseKaggleDiseaseLabel(label: string) {
  const crops = ['Cashew', 'Cassava', 'Maize', 'Rice', 'Tomato'];
  const crop = crops.find(name => label.toLowerCase().startsWith(`${name.toLowerCase()} `));
  const rawDisease = crop ? label.slice(crop.length).trim() : label;
  const spellingCorrections: Record<string, string> = {
    'gumosis': 'Gummosis',
    'grasshoper': 'Grasshopper',
    'verticulium wilt': 'Verticillium wilt',
  };
  const correctedDisease = spellingCorrections[rawDisease.toLowerCase()] ?? rawDisease;
  return {
    crop: crop ?? 'Unknown',
    disease: correctedDisease.replace(/\b\w/g, character => character.toUpperCase()),
  };
}

export function getModelTypeForCrop(crop: string) {
  const normalized = crop.trim().toLowerCase();
  if (normalized === 'paddy' || normalized === 'rice') return 'rice';
  if (['cashew', 'cassava', 'maize', 'tomato'].includes(normalized)) return 'kaggle';
  if (normalized === 'potato' || normalized === 'bell pepper') return 'plantvillage';
  return null;
}

export function decodePestDetections(
  dims: readonly number[],
  data: Float32Array,
  classNames: string[],
  geometry: LetterboxGeometry,
  threshold = DEFAULT_PEST_SCORE_THRESHOLD,
): PestDetection[] {
  if (dims.length !== 3 || dims[0] !== 1 || dims[2] !== 6) {
    throw new Error(`Unexpected pest detector output shape: [${dims.join(', ')}]. Expected [1, detections, 6].`);
  }
  if (data.length !== dims[1] * dims[2]) {
    throw new Error(`Unexpected pest detector output size: ${data.length} values for shape [${dims.join(', ')}].`);
  }
  const detections: PestDetection[] = [];
  for (let index = 0; index < dims[1]; index++) {
    const offset = index * 6;
    const score = data[offset + 4];
    const classIndex = Math.round(data[offset + 5]);
    if (
      !Number.isFinite(score)
      || score < threshold
      || !Number.isInteger(data[offset + 5])
      || classIndex < 0
      || classIndex >= classNames.length
      || !data.slice(offset, offset + 4).every(Number.isFinite)
    ) continue;

    const left = Math.max(0, Math.min(geometry.sourceWidth, (data[offset] - geometry.offsetX) / geometry.scale));
    const top = Math.max(0, Math.min(geometry.sourceHeight, (data[offset + 1] - geometry.offsetY) / geometry.scale));
    const right = Math.max(0, Math.min(geometry.sourceWidth, (data[offset + 2] - geometry.offsetX) / geometry.scale));
    const bottom = Math.max(0, Math.min(geometry.sourceHeight, (data[offset + 3] - geometry.offsetY) / geometry.scale));
    if (!(right > left && bottom > top)) continue;
    detections.push({
      label: classNames[classIndex],
      confidence: score,
      bbox: {
        x: left / geometry.sourceWidth,
        y: top / geometry.sourceHeight,
        width: (right - left) / geometry.sourceWidth,
        height: (bottom - top) / geometry.sourceHeight,
      },
    });
  }
  return detections.sort((left, right) => right.confidence - left.confidence).slice(0, 20);
}

function rankPredictions(logits: Float32Array, labels: string[], temperature = 1) {
  return softmax(logits, temperature)
    .map((score, index) => ({ label: labels[index] ?? `Class ${index}`, score, index }))
    .sort((a, b) => b.score - a.score);
}

async function analyzePlantVillageImage(dataUrl: string, requestedCrop: string) {
  const [session, labels, tensor] = await Promise.all([getSession(), getLabels(), imageToTensor(dataUrl)]);
  const inputName = session.inputNames[0];
  if (!inputName) throw new Error('The disease model has no input tensor.');
  const outputs = await session.run({ [inputName]: tensor });
  const output = outputs[session.outputNames[0]];
  if (!output) throw new Error('The disease model returned no output.');
  const logits = extractLogits(output);
  if (logits.length !== labels.length) throw new Error(`Model/label mismatch: model returned ${logits.length} scores but ${labels.length} labels were loaded.`);
  const ranked = rankPredictions(logits, labels);
  const top = ranked[0];
  if (!top) throw new Error('The disease model produced an empty prediction.');
  const { crop, disease: rawDisease } = parseModelLabel(top.label);
  const selectedCrop = requestedCrop.toLowerCase();
  const cropMatches = crop.toLowerCase() === selectedCrop;
  const disease = cropMatches ? rawDisease.replace(/\(including sour\)/gi, '').trim() : 'Needs expert review';
  const healthy = cropMatches && /healthy/i.test(disease);
  const probability = Math.round(top.score * 100);
  return {
    crop: requestedCrop,
    pestDisease: disease,
    cropHealth: healthy ? 'Healthy' : cropMatches ? probability >= 70 ? 'At Risk' : 'Monitor' : 'Monitor',
    probability,
    severity: healthy ? 'Low' : cropMatches && probability >= 80 ? 'High' : 'Unknown',
    confidence: probability,
    symptoms: healthy ? ['No disease pattern detected by the selected model'] : [`The model ${cropMatches ? 'classified' : 'could not reliably classify'} the image${cropMatches ? ` as ${disease}` : ` for ${requestedCrop}`}`],
    recommendations: healthy
      ? ['Continue routine crop monitoring', 'Confirm concerns with a local agriculture extension officer']
      : ['Inspect the crop and confirm the symptoms with a local agriculture extension officer', 'Do not choose a pesticide based only on this image result'],
    topPredictions: ranked.slice(0, 5).map(prediction => ({ label: prediction.label, score: Math.round(prediction.score * 100) })),
  };
}

async function analyzeKaggleDiseaseImage(dataUrl: string, requestedCrop: string) {
  const [session, labels, tensor] = await Promise.all([
    getKaggleDiseaseSession(),
    getKaggleDiseaseLabels(),
    imageToKaggleTensor(dataUrl),
  ]);
  const inputName = session.inputNames[0];
  const outputName = session.outputNames[0];
  if (!inputName || !outputName) throw new Error('The Kaggle disease model has no input or output tensor.');
  const outputs = await session.run({ [inputName]: tensor });
  const output = outputs[outputName];
  if (!output) throw new Error('The Kaggle disease model returned no output.');
  const logits = extractLogits(output);
  if (logits.length !== labels.length) throw new Error(`Kaggle model/label mismatch: model returned ${logits.length} scores but ${labels.length} labels were loaded.`);

  const ranked = rankPredictions(logits, labels);
  const top = ranked[0];
  if (!top) throw new Error('The Kaggle disease model produced an empty prediction.');
  const { crop, disease: rawDisease } = parseKaggleDiseaseLabel(top.label);
  const cropMatches = crop.toLowerCase() === requestedCrop.toLowerCase();
  const disease = cropMatches ? rawDisease : 'Needs expert review';
  const healthy = cropMatches && /healthy/i.test(disease);
  const probability = Math.round(top.score * 100);
  return {
    crop: requestedCrop,
    pestDisease: disease,
    cropHealth: healthy ? 'Healthy' : cropMatches ? 'Monitor' : 'Monitor',
    probability,
    severity: healthy ? 'Low' : cropMatches ? 'Unconfirmed' : 'Unknown',
    confidence: probability,
    symptoms: healthy
      ? ['The classifier matched a healthy class in its training dataset']
      : [`The classifier ${cropMatches ? 'matched' : 'did not match'} the selected crop${cropMatches ? ` to ${disease}` : ` (${crop || 'unknown crop'} was its top class)`}`],
    recommendations: [
      'Treat this as a screening result, not a confirmed diagnosis',
      'Confirm symptoms with a local agriculture extension officer before treatment',
    ],
    topPredictions: ranked.slice(0, 5).map(prediction => ({ label: prediction.label, score: Math.round(prediction.score * 100) })),
  };
}

async function analyzeRiceDiseaseImage(dataUrl: string, requestedCrop: string) {
  const [session, labels, tensor] = await Promise.all([
    getRiceDiseaseSession(),
    getRiceDiseaseLabels(),
    imageToKaggleTensor(dataUrl),
  ]);
  const inputName = session.inputNames[0];
  const outputName = session.outputNames[0];
  if (!inputName || !outputName) throw new Error('The rice disease model has no input or output tensor.');
  const outputs = await session.run({ [inputName]: tensor });
  const output = outputs[outputName];
  if (!output) throw new Error('The rice disease model returned no output.');
  const logits = extractLogits(output);
  if (logits.length !== labels.length) throw new Error(`Rice model/label mismatch: model returned ${logits.length} scores but ${labels.length} labels were loaded.`);

  const ranked = rankPredictions(logits, labels);
  const top = ranked[0];
  if (!top) throw new Error('The rice disease model produced an empty prediction.');
  const { crop, disease: rawDisease } = parseKaggleDiseaseLabel(top.label);
  const cropMatches = crop.toLowerCase() === 'rice' && ['paddy', 'rice'].includes(requestedCrop.trim().toLowerCase());
  const disease = cropMatches ? rawDisease : 'Needs expert review';
  const healthy = cropMatches && /healthy/i.test(disease);
  const probability = Math.round(top.score * 100);
  return {
    crop: requestedCrop,
    pestDisease: disease,
    cropHealth: healthy ? 'Healthy' : 'Monitor',
    probability,
    severity: healthy ? 'Low' : cropMatches ? 'Unconfirmed' : 'Unknown',
    confidence: probability,
    symptoms: healthy
      ? ['The classifier matched a healthy-rice class in its training dataset']
      : [`The classifier ${cropMatches ? 'matched rice' : 'did not match the selected crop'}${cropMatches ? ` to ${disease}` : ` (${crop} was its top class)`}`],
    recommendations: [
      'Treat this as a screening result, not a confirmed diagnosis',
      'Confirm symptoms with a local agriculture extension officer before treatment',
    ],
    topPredictions: ranked.slice(0, 5).map(prediction => ({ label: prediction.label, score: Math.round(prediction.score * 100) })),
  };
}

async function analyzePestImage(dataUrl: string): Promise<PestDetection[]> {
  const [session, metadata] = await Promise.all([getPestSession(), getPestMetadata()]);
  if (!session.inputNames.includes(metadata.input_name)) throw new Error('The pest detector input does not match its published metadata.');
  if (!session.outputNames.includes(metadata.output_name)) throw new Error('The pest detector output does not match its published metadata.');
  const { tensor, geometry } = await imageToPestTensor(dataUrl, metadata.input_size);
  const outputs = await session.run({ [metadata.input_name]: tensor });
  const output = outputs[metadata.output_name];
  if (!output) throw new Error('The pest detector returned no output.');
  if (!(output.data instanceof Float32Array)) throw new Error('The pest detector returned an unsupported output type.');
  return decodePestDetections(output.dims, output.data, metadata.class_names, geometry);
}

export async function collectPestDetections(
  detection: Promise<PestDetection[]>,
): Promise<{ pestDetections: PestDetection[]; pestDetectionError?: string }> {
  try {
    return { pestDetections: await detection };
  } catch (error) {
    const detail = error instanceof Error && error.message ? error.message : 'Unknown detector error.';
    return { pestDetections: [], pestDetectionError: detail };
  }
}

export async function analyzePlantImage(dataUrl: string, crop: string) {
  if (!navigator.onLine) throw new Error('Internet is required the first time the disease model is downloaded. Please connect to the internet and try again.');
  const modelType = getModelTypeForCrop(crop);
  const [pestOutcome, diseaseResult] = await Promise.all([
    collectPestDetections(analyzePestImage(dataUrl)),
    modelType === 'rice'
      ? analyzeRiceDiseaseImage(dataUrl, crop)
      : modelType === 'kaggle'
      ? analyzeKaggleDiseaseImage(dataUrl, crop)
      : modelType === 'plantvillage'
        ? analyzePlantVillageImage(dataUrl, crop)
        : Promise.resolve(null),
  ]);
  const { pestDetections, pestDetectionError } = pestOutcome;
  if (diseaseResult) {
    return { ...diseaseResult, conditionModelAvailable: true, pestDetections, pestDetectionError };
  }

  const topInsectScore = pestDetections[0] ? Math.round(pestDetections[0].confidence * 100) : 0;
  const pestOnlyMessage = pestDetectionError
    ? `Visible-insect screening failed: ${pestDetectionError}`
    : 'No disease classifier is configured for this crop; this result only checks the detector’s 12 visible-insect classes';
  return {
    crop,
    cropHealth: pestDetectionError ? 'Unavailable' : 'Monitor',
    pestDisease: pestDetectionError ? 'Insect screening unavailable' : pestDetections[0]?.label ?? 'No listed insect detected',
    probability: topInsectScore,
    severity: 'Unknown',
    confidence: topInsectScore,
    symptoms: [
      crop.toLowerCase() === 'paddy' || crop.toLowerCase() === 'rice'
        ? pestOnlyMessage
        : `No disease classifier is available for ${crop}; only listed visible insects were checked`,
    ],
    recommendations: [
      'This result does not diagnose plant diseases; take a close-up and seek local extension advice for symptoms',
      'The insect detector can miss pests outside its dataset classes or insects not clearly visible in the photo',
    ],
    conditionModelAvailable: false,
    pestDetections,
    pestDetectionError,
  };
}
