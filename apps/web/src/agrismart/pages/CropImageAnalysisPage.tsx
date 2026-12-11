import { useCallback, useEffect, useRef, useState } from 'react';
import { PageHeader } from '@/components/PageHeader';
import { Badge } from '@/components/Badge';
import { SpeechQuestionBox } from '@/components/SpeechQuestionBox';
import { PestTreatmentAdvice } from '@/components/PestTreatmentAdvice';
import { saveFarmState, addAnalysisHistory, addActivity } from '@/lib/farmState';
import { analyzePlantImage } from '@/lib/plantDiseaseModel';
import { Camera, Upload, RotateCcw, CheckCircle2, AlertTriangle, XCircle, ScanSearch, Loader2, ArrowRight } from 'lucide-react';
import type { CropAnalysisResult, RouteKey } from '@/types';
import { useFarmState } from '@/lib/useFarmState';
import { LocalizedContent } from '@/agrismart/i18n';

interface Props {
  onNavigate: (route: RouteKey) => void;
  onAnalysisReady: (result: CropAnalysisResult) => void;
  onAskQuestion: (question: string) => void;
}

type Mode = 'idle' | 'camera' | 'preview' | 'analyzing';

const analysisCrops = ['Paddy', 'Cashew', 'Cassava', 'Maize', 'Tomato', 'Potato', 'Bell pepper'];
const statusVariant = { Healthy: 'success', Monitor: 'warning', 'At Risk': 'error' } as const;

export function CropImageAnalysisPage({ onNavigate, onAnalysisReady, onAskQuestion }: Props) {
  const saved = useFarmState();
  const [analysisCrop, setAnalysisCrop] = useState('');
  const [imageDimensions, setImageDimensions] = useState<{ width: number; height: number } | null>(null);
  const [mode, setMode] = useState<Mode>('idle');
  const [image, setImage] = useState<string | null>(null);
  const [result, setResult] = useState<CropAnalysisResult | null>(null);
  const [error, setError] = useState('');
  const [cameraError, setCameraError] = useState('');
  const [stream, setStream] = useState<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const analysisRequestRef = useRef(0);

  const stop = useCallback(() => {
    stream?.getTracks().forEach(track => track.stop());
    setStream(null);
  }, [stream]);

  useEffect(() => () => {
    stream?.getTracks().forEach(track => track.stop());
  }, [stream]);

  useEffect(() => () => {
    analysisRequestRef.current += 1;
  }, []);

  const runAnalysis = useCallback(async (dataUrl: string, crop: string) => {
    const requestId = ++analysisRequestRef.current;
    if (!crop) {
      setError('Select the crop shown in the photo before analysis.');
      setMode('preview');
      return;
    }

    setMode('analyzing');
    setError('');
    try {
      const raw = await analyzePlantImage(dataUrl, crop);
      if (requestId !== analysisRequestRef.current) return;
      const analysis: CropAnalysisResult = { ...raw, image: dataUrl };
      setResult(analysis);
      saveFarmState({ analysis: { ...analysis, image: null } });
      addAnalysisHistory({
        at: new Date().toISOString(),
        crop: analysis.crop,
        disease: analysis.pestDisease,
        confidence: analysis.confidence,
        health: analysis.cropHealth,
      });
      addActivity({
        type: 'analysis',
        title: 'Crop image analyzed',
        detail: `${analysis.crop}: ${analysis.pestDisease} (${analysis.confidence}% model score)`,
      });
      onAnalysisReady(analysis);
      setMode('preview');
    } catch (analysisError) {
      if (requestId !== analysisRequestRef.current) return;
      setError(analysisError instanceof Error ? analysisError.message : 'AI analysis failed. Check your connection and try again.');
      setMode('preview');
    }
  }, [onAnalysisReady]);

  const openCamera = async () => {
    setCameraError('');
    try {
      const cameraStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      setStream(cameraStream);
      setMode('camera');
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = cameraStream;
          videoRef.current.play().catch(() => {});
        }
      }, 50);
    } catch (cameraError) {
      setCameraError(cameraError instanceof Error ? cameraError.message : 'Camera access failed. Check browser permission.');
    }
  };

  const capture = async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !stream) return;
    try {
      await new Promise<void>(resolve => {
        if (video.readyState >= 2) resolve();
        else video.onloadeddata = () => resolve();
      });
      const width = video.videoWidth || 1280;
      const height = video.videoHeight || 720;
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas unavailable.');
      context.drawImage(video, 0, 0, width, height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
      if (dataUrl.length < 1000) throw new Error('Captured image is empty. Please try again.');
      setImage(dataUrl);
      setImageDimensions(null);
      setResult(null);
      setMode('preview');
      stop();
      void runAnalysis(dataUrl, analysisCrop);
    } catch (captureError) {
      setError(captureError instanceof Error ? captureError.message : 'Unable to capture image.');
    }
  };

  const upload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please choose an image file.');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setError('Choose an image smaller than 15 MB.');
      return;
    }

    setError('');
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      setImage(dataUrl);
      setImageDimensions(null);
      setResult(null);
      setMode('preview');
      void runAnalysis(dataUrl, analysisCrop);
    };
    reader.onerror = () => setError('The selected image could not be read. Try another image.');
    reader.readAsDataURL(file);
    event.currentTarget.value = '';
  };

  const changeAnalysisCrop = (crop: string) => {
    setAnalysisCrop(crop);
    setResult(null);
    if (image) void runAnalysis(image, crop);
  };

  const reset = () => {
    analysisRequestRef.current += 1;
    stop();
    setImage(null);
    setImageDimensions(null);
    setResult(null);
    setMode('idle');
    setError('');
    setCameraError('');
  };

  const StatusIcon = result
    ? result.cropHealth === 'Healthy'
      ? CheckCircle2
      : result.cropHealth === 'Monitor'
        ? AlertTriangle
        : XCircle
    : ScanSearch;
  const isRiceAnalysis = ['paddy', 'rice'].includes(result?.crop.trim().toLowerCase() ?? '');

  return (
    <LocalizedContent><div className="space-y-6">
      <PageHeader
        title="Crop Image Analysis"
        subtitle="Select the crop, then upload or capture a photo for browser-side crop-condition classification and visible-insect detection"
        icon={<ScanSearch size={22} />}
        action={<Badge variant="success">Browser AI model</Badge>}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-semibold">Crop photograph</h3>
              <p className="mt-1 text-xs text-neutral-400">Use a clear, close-up, well-lit leaf image</p>
            </div>
            <button onClick={reset} className="btn-secondary p-2" aria-label="Reset image analysis">
              <RotateCcw size={16} />
            </button>
          </div>

          <label className="mb-4 block text-sm text-neutral-600">
            Crop shown in photo
            <select
              className="input-field mt-1 w-full"
              value={analysisCrop}
              onChange={event => changeAnalysisCrop(event.currentTarget.value)}
            >
              <option value="">Select a crop</option>
              {analysisCrops.map(crop => <option key={crop} value={crop}>{crop}</option>)}
            </select>
          </label>
          <p className="mb-4 text-xs text-neutral-400">
            Choose the crop in the photo; the farm profile is not used to guess it.
            {analysisCrop === 'Paddy' && ' For paddy, use one close-up rice leaf with the symptoms clearly visible.'}
          </p>

          {mode === 'camera' && (
            <div className="space-y-3">
              <video ref={videoRef} autoPlay playsInline muted className="aspect-video w-full rounded-2xl bg-black object-cover" />
              <button onClick={capture} className="btn-primary flex w-full items-center justify-center gap-2">
                <Camera size={18} />Capture photo
              </button>
            </div>
          )}

          {(mode === 'preview' || mode === 'analyzing') && image && (
            <div className="space-y-3">
              <div
                className="relative w-full overflow-hidden rounded-2xl border border-neutral-200 bg-neutral-900"
                style={{ aspectRatio: imageDimensions ? `${imageDimensions.width} / ${imageDimensions.height}` : '16 / 9' }}
              >
                <img
                  src={image}
                  alt="Selected crop for image analysis"
                  onLoad={event => {
                    setImageDimensions({
                      width: event.currentTarget.naturalWidth,
                      height: event.currentTarget.naturalHeight,
                    });
                  }}
                  className="absolute inset-0 h-full w-full object-fill"
                />
                {result?.pestDetections?.map((detection, index) => (
                  <div
                    key={`${detection.label}-${index}`}
                    className="absolute border-2 border-amber-400"
                    style={{
                      left: `${detection.bbox.x * 100}%`,
                      top: `${detection.bbox.y * 100}%`,
                      width: `${detection.bbox.width * 100}%`,
                      height: `${detection.bbox.height * 100}%`,
                    }}
                  >
                    <span className="absolute -top-6 left-0 whitespace-nowrap rounded-t bg-amber-400 px-1.5 py-0.5 text-[10px] font-semibold text-neutral-950">
                      {detection.label} {Math.round(detection.confidence * 100)}%
                    </span>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <button onClick={openCamera} className="btn-secondary flex-1">
                  <Camera size={16} /> Retake
                </button>
                <button onClick={() => void runAnalysis(image, analysisCrop)} disabled={mode === 'analyzing'} className="btn-primary flex flex-1 items-center justify-center gap-2">
                  {mode === 'analyzing'
                    ? <><Loader2 size={16} className="animate-spin" />Analyzing…</>
                    : <><ScanSearch size={16} />Run again</>}
                </button>
              </div>
            </div>
          )}

          {mode === 'idle' && (
            <div className="rounded-2xl border-2 border-dashed border-neutral-200 p-8 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-50 text-primary-600">
                <Camera size={26} />
              </div>
              <h3 className="mt-4 font-semibold">Start with a crop photo</h3>
              <p className="mt-1 text-sm text-neutral-400">Camera requires permission and a secure browser context.</p>
              <div className="mt-5 flex flex-col justify-center gap-2 sm:flex-row">
                <button onClick={openCamera} className="btn-primary flex items-center justify-center gap-2">
                  <Camera size={17} />Open camera
                </button>
                <button onClick={() => fileRef.current?.click()} className="btn-secondary flex items-center justify-center gap-2">
                  <Upload size={17} />Upload image
                </button>
              </div>
              <input ref={fileRef} type="file" accept="image/*" onChange={upload} className="hidden" />
            </div>
          )}

          {mode !== 'idle' && (
            <div className="mt-3">
              <button onClick={() => fileRef.current?.click()} className="flex items-center gap-1 text-sm font-medium text-primary-600">
                <Upload size={14} /> Choose another image
              </button>
              <input ref={fileRef} type="file" accept="image/*" onChange={upload} className="hidden" />
            </div>
          )}

          {(error || cameraError) && (
            <div role="alert" className="mt-4 rounded-xl border border-error-100 bg-error-50 p-3 text-sm text-error-700">
              {error || cameraError}
            </div>
          )}
        </div>

        <SpeechQuestionBox
          title="Ask about this crop image"
          description="Ask about symptoms, visible insects, or what to check next. Include a crop photo above for image-aware context."
          placeholder="Ask a question about the crop, symptoms, or insects in the image…"
          onSubmit={onAskQuestion}
        />

        <div className="card p-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-semibold">Analysis result</h3>
              <p className="mt-1 text-xs text-neutral-400">Results appear after the selected crop model runs</p>
            </div>
            {result && <Badge variant={statusVariant[result.cropHealth as keyof typeof statusVariant] ?? 'info'}>{result.cropHealth}</Badge>}
          </div>

          {result ? (
            <div className="mt-5 space-y-5">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-50 text-primary-600">
                  <StatusIcon size={23} />
                </div>
                <div>
                  <p className="text-xs text-neutral-400">
                    {result.conditionModelAvailable === false
                      ? 'Insect screening only'
                      : isRiceAnalysis
                        ? 'Experimental rice screening'
                        : 'Crop-condition screening'}
                  </p>
                  <p className="text-lg font-bold">
                    {result.conditionModelAvailable === false
                      ? `${result.crop} — crop-condition analysis unavailable`
                      : `${result.crop} — ${result.pestDisease}`}
                  </p>
                </div>
              </div>
              <p className="text-sm text-neutral-600">{result.symptoms[0]}</p>
              {isRiceAnalysis && result.conditionModelAvailable !== false && (
                <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                  Experimental low-accuracy model: on 1,964 date-held-out images, accuracy was 50% and macro-F1 was 0.36. Recall was 18% for healthy, 14% for brown spot, and 17% for leaf smut. It covers only six dataset labels; confirm with a local agriculture expert before acting on this result.
                </p>
              )}
              <div>
                <div className="rounded-xl bg-neutral-50 p-4">
                  <p className="text-xs text-neutral-400">{result.conditionModelAvailable === false ? 'Top insect score' : 'Top class score'}</p>
                  <p className="text-2xl font-bold">{result.probability}%</p>
                </div>
              </div>
              <div>
                <p className="text-sm font-semibold">Detected insects and treatment guidance</p>
                {result.pestDetectionError ? (
                  <p role="alert" className="mt-2 text-sm text-error-700">
                    Insect screening unavailable: {result.pestDetectionError}
                  </p>
                ) : result.pestDetections?.length ? (
                  <ul className="mt-2 space-y-2 text-sm text-neutral-600">
                    {result.pestDetections.map((detection, index) => (
                      <li key={`${detection.label}-${index}`} className="rounded-xl bg-neutral-50 p-3">
                        <div>
                          <span className="font-medium">{detection.label}</span>
                          <span> — {Math.round(detection.confidence * 100)}% model score</span>
                          <span className="mt-1 block text-xs text-neutral-400">
                            Box: {Math.round(detection.bbox.x * 100)}%, {Math.round(detection.bbox.y * 100)}% ·
                            {' '}{Math.round(detection.bbox.width * 100)}% × {Math.round(detection.bbox.height * 100)}%
                          </span>
                        </div>
                        <PestTreatmentAdvice
                          label={detection.label}
                          confidence={detection.confidence}
                          cropMismatch={result.symptoms[0]?.includes('did not match the selected crop') ?? false}
                        />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-sm text-neutral-500">
                    No insect from the detector’s 12 classes was found, so this scan cannot match an active ingredient. This does not prove the image is pest-free.
                  </p>
                )}
              </div>
              <div>
                <p className="text-sm font-semibold">Next steps</p>
                <ul className="mt-2 space-y-2 text-sm text-neutral-600">
                  {result.recommendations.map(recommendation => (
                    <li key={recommendation} className="flex gap-2">
                      <CheckCircle2 size={15} className="mt-0.5 text-primary-500" />
                      {recommendation}
                    </li>
                  ))}
                </ul>
              </div>
              <button onClick={() => onNavigate('pest-detection')} className="btn-secondary flex w-full items-center justify-center gap-2">
                Use result in pest-risk analysis <ArrowRight size={15} />
              </button>
            </div>
          ) : (
            <div className="py-16 text-center">
              <ScanSearch size={38} className="mx-auto text-neutral-300" />
              <p className="mt-3 font-medium text-neutral-600">Awaiting a crop photo</p>
              <p className="mt-1 text-sm text-neutral-400">Select the crop and upload a photo. After analysis, detected insects and any supported active-ingredient guidance appear here.</p>
            </div>
          )}
        </div>
      </div>

      <div className="card p-5">
        <h3 className="font-semibold">Recent analyses</h3>
        {saved.history.length ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {saved.history.slice(0, 8).map((item, index) => (
              <div key={`${item.at}-${index}`} className="rounded-xl bg-neutral-50 p-3">
                <p className="truncate text-sm font-medium">{item.crop}</p>
                <p className="mt-1 truncate text-xs text-neutral-500">{item.disease}</p>
                <div className="mt-2 flex justify-between">
                  <span className="text-[10px] text-neutral-400">{new Date(item.at).toLocaleDateString()}</span>
                  <span className="text-xs font-semibold">{item.confidence}%</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-sm text-neutral-400">No saved analyses yet.</p>
        )}
      </div>

      <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 text-xs text-neutral-500">
        <p>
          Paddy uses an experimental low-accuracy RiceLeafDiseaseBD v3 classifier: its date-held-out test accuracy was 50% and macro-F1 was 0.36. It screens only six dataset labels—healthy, blast, brown spot, leaf smut, rice tungro, and sheath blight—and does not cover bacterial leaf blight or every rice disease. Images were collected in Bangladesh. Dataset: <a className="underline" href="https://doi.org/10.17632/86s4jzj2m4.3" target="_blank" rel="noreferrer">RiceLeafDiseaseBD v3 by Munna et al. (2026)</a>, licensed under <a className="underline" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>.
        </p>
        <p className="mt-2">
          The Kaggle crop-condition classifier covers 22 labels across cashew, cassava, maize, and tomato, including some pest-labelled classes; its separate detector recognizes 12 visible insect classes. Scores are not calibrated probabilities or confirmed diagnoses.
        </p>
        <p className="mt-2">
          Any active ingredient shown is only a candidate to verify against the current Indian product label for the exact crop and pest, not a pesticide prescription.
        </p>
      </div>

      <canvas ref={canvasRef} className="hidden" />
    </div></LocalizedContent>
  );
}
