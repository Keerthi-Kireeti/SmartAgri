'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { PageHeader } from '@/components/PageHeader';
import { addActivity } from '@/lib/farmState';
import { useFarmState } from '@/lib/useFarmState';
import { saveAdvisorExchange } from '@/lib/cloudSync';
import { trackCloudWrite } from '@/lib/cloudSyncStatus';
import { Bot, Send, Sprout, Bug, Droplets, CloudRain, Loader2, RefreshCw, Trash2 } from 'lucide-react';
import type { CropAnalysisResult } from '@/types';
import { useLiveFarmWeather } from '@/lib/useLiveFarmWeather';
import { NearbyAgriStores } from '@/components/NearbyAgriStores';
import type { AccountType } from '@/types';
import { LocalizedContent, useLanguage } from '@/agrismart/i18n';

interface Props {
  accountType?: AccountType;
  cropAnalysis?: CropAnalysisResult | null;
  initialQuestion?: string;
  onInitialQuestionUsed?: () => void;
}

type Message = { role: 'user' | 'assistant'; text: string; at: number };
type GeminiHistoryItem = { role: 'user' | 'model'; text: string };
const MAX_HISTORY_CHARS = 12_000;

function getRecentHistory(messages: Message[]): GeminiHistoryItem[] {
  const lastAnsweredIndex = messages.findLastIndex(message => message.role === 'assistant');
  if (lastAnsweredIndex < 0) return [];
  const completeTurns = messages.slice(0, lastAnsweredIndex + 1).slice(-8).map(message => ({
    role: message.role === 'assistant' ? 'model' as const : 'user' as const,
    text: message.text,
  }));
  const history: GeminiHistoryItem[] = [];
  let chars = 0;
  for (let index = completeTurns.length - 1; index >= 0; index -= 1) {
    const turn = completeTurns[index];
    if (chars + turn.text.length > MAX_HISTORY_CHARS) break;
    history.unshift(turn);
    chars += turn.text.length;
  }
  while (history[0]?.role === 'model') history.shift();
  return history;
}

function asksAboutPesticides(question: string) {
  return /\b(pesticide|insecticide|spray|chemical|fungicide|herbicide|medicine)\b|which product|పురుగుమందు|చీడపీడల మందు|స్ప్రే|రసాయనం/i.test(question);
}

export function AIAdvisorPage({
  accountType = 'farmer',
  cropAnalysis = null,
  initialQuestion = '',
  onInitialQuestionUsed,
}: Props) {
  const farm = useFarmState();
  const { language, t } = useLanguage();
  const { refresh, refreshing, error: weatherError } = useLiveFarmWeather();
  const analysis = cropAnalysis ?? farm.analysis;
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [showNearbyStores, setShowNearbyStores] = useState(false);
  const [isReplying, setIsReplying] = useState(false);
  const [advisorError, setAdvisorError] = useState('');
  const [failedQuestion, setFailedQuestion] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  const isGardener = accountType === 'gardener';
  const weather = farm.profileConfigured ? farm.weather : null;

  useEffect(() => {
    ref.current?.scrollTo({ top: ref.current.scrollHeight, behavior: 'smooth' });
  }, [messages, isReplying]);

  const send = useCallback(async (text = input.trim(), isRetry = false) => {
    if (!text || isReplying) return;

    const history = getRecentHistory(messages);
    setInput('');
    setAdvisorError('');
    if (!isRetry) setFailedQuestion('');
    setShowNearbyStores(asksAboutPesticides(text));
    if (!isRetry) setMessages(current => [...current, { role: 'user', text, at: Date.now() }]);
    setIsReplying(true);

    const pestDetections = analysis?.pestDetections ?? [];
    try {
      const response = await fetch('/api/advisor', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          question: text,
          language,
          accountType,
          history,
          context: {
            crop: farm.inputs.crop,
            growthStage: farm.inputs.growthStage,
            soilType: farm.inputs.soilType,
            soilPh: farm.inputs.soilPh,
            areaHectares: farm.inputs.areaHectares,
            weather: weather ? {
              temperature: weather.temperature,
              humidity: weather.humidity,
              precipitation: weather.precipitation,
              windSpeed: weather.windSpeed ?? 0,
              condition: weather.condition,
            } : null,
            analysis: analysis ? {
              crop: analysis.crop,
              pestDisease: analysis.pestDisease,
              confidence: analysis.confidence,
              conditionModelAvailable: analysis.conditionModelAvailable !== false,
              pestDetections: pestDetections.map(({ label, confidence }) => ({ label, confidence })),
              pestDetectionError: analysis.pestDetectionError ?? null,
            } : null,
            gardenPlants: farm.gardenPlants.map(({ name, wateringIntervalDays }) => ({ name, wateringIntervalDays })),
          },
        }),
      });

      const result = await response.json() as { answer?: unknown; error?: unknown };
      if (!response.ok) {
        throw new Error(typeof result.error === 'string' ? result.error : 'The AI advisor is temporarily unavailable. Please try again.');
      }
      if (typeof result.answer !== 'string' || !result.answer.trim()) {
        throw new Error('The AI advisor returned no answer. Please try again.');
      }

      const answer = result.answer.trim();
      setMessages(current => [...current, { role: 'assistant', text: answer, at: Date.now() }]);
      setFailedQuestion('');
      addActivity({ type: 'plan', title: 'Advisor question answered', detail: text });
      trackCloudWrite(saveAdvisorExchange(text, answer), 'Advisor history cloud save');
    } catch (error) {
      setAdvisorError(error instanceof Error ? error.message : 'The AI advisor is temporarily unavailable. Please try again.');
      setFailedQuestion(text);
    } finally {
      setIsReplying(false);
    }
  }, [accountType, analysis, farm, input, isReplying, language, messages, weather]);

  const sentInitialQuestion = useRef('');
  useEffect(() => {
    if (!initialQuestion || sentInitialQuestion.current === initialQuestion) return;
    sentInitialQuestion.current = initialQuestion;
    void send(initialQuestion);
    onInitialQuestionUsed?.();
  }, [initialQuestion, onInitialQuestionUsed, send]);

  const quick = isGardener
    ? ['How should I water my plants?', 'How can I check for pests?', 'What should I do about yellow leaves?', 'When should I use a pesticide?']
    : [
        'How much water should I use?',
        'What pesticide safety steps should I follow?',
        'How can I identify aphids?',
        'What fertilizer should I use?',
        'What is my pest risk?',
        'Explain my latest image result',
      ];
  const emptyMessage = isGardener
    ? 'Ask about your saved plants, watering reminders, symptoms, or pest safety. The advisor uses your question and saved garden context to create a response.'
    : language === 'తెలుగు'
      ? `మీ ${farm.inputs.crop} పంట, వాతావరణం లేదా తాజా చిత్ర పరిశీలన గురించి అడగండి. మీ ప్రశ్నకు అనుగుణంగా Gemini సమాధానం రూపొందిస్తుంది.`
      : `Ask about your ${farm.inputs.crop} crop, weather, or latest image screening. Gemini creates a response using your question and current farm context.`;
  const hasProfileCoordinates = typeof farm.profile.latitude === 'number'
    && Number.isFinite(farm.profile.latitude)
    && typeof farm.profile.longitude === 'number'
    && Number.isFinite(farm.profile.longitude);
  const hasLocation = Boolean(hasProfileCoordinates || farm.profile.locationName.trim());
  const storeLatitude = hasProfileCoordinates ? farm.profile.latitude : farm.weather?.latitude;
  const storeLongitude = hasProfileCoordinates ? farm.profile.longitude : farm.weather?.longitude;
  const storeLocationLabel = farm.profile.locationName || farm.weather?.resolvedLocation;
  const humidity = weather ? `${weather.humidity}%` : 'Unavailable';
  function clearChat() {
    if (isReplying) return;
    if (messages.length && !window.confirm('Clear this chat?')) return;
    setMessages([]);
    setAdvisorError('');
    setFailedQuestion('');
    setShowNearbyStores(false);
  }
  const summary = isGardener
    ? [
        [Sprout, `${farm.gardenPlants.length} tracked`, 'Garden plants'],
        [Droplets, `${farm.gardenPlants.filter(plant => plant.lastWateredAt).length} logged`, 'Watering histories'],
        [Bug, `${farm.gardenPlants.filter(plant => plant.lastPestTreatmentAt).length} logged`, 'Treatment histories'],
        [CloudRain, 'Not connected', 'Live garden weather'],
      ] as const
    : [
        [Sprout, farm.inputs.crop, 'Crop'],
        [CloudRain, weather ? `${weather.temperature.toFixed(1)}°C` : 'Unavailable', 'Weather'],
        [Bug, analysis?.pestDetections?.length ? `${analysis.pestDetections.length} detected` : 'No image detections', 'Latest image'],
        [Droplets, humidity, 'Humidity'],
      ] as const;

  return (
    <LocalizedContent>
      <div className="space-y-6">
        <PageHeader
          title={isGardener ? 'Garden Advisor' : 'Live Farm Advisor'}
          subtitle={isGardener ? 'Personalized guidance based on your saved garden and questions' : 'Personalized answers using your farm context, latest image screening, and refreshed weather'}
          icon={<Bot size={22} />}
          action={(
            <div className="flex flex-wrap gap-2">
              {!isGardener && <button onClick={() => void refresh(!hasLocation)} disabled={refreshing} className="btn-secondary flex items-center gap-2">
                {refreshing ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />}
                {hasLocation ? 'Refresh live context' : 'Use GPS for live context'}
              </button>}
              <button onClick={clearChat} disabled={isReplying} className="btn-secondary flex items-center gap-2 disabled:opacity-50"><Trash2 size={16} /> Clear chat</button>
            </div>
          )}
        />
        {!isGardener && weatherError && (
          <p role="alert" className="rounded-xl border border-warning-100 bg-warning-50 p-3 text-sm text-warning-700">{weatherError}</p>
        )}
        <div className="grid gap-4 lg:grid-cols-4">
          {summary.map(([Icon, value, label]) => (
            <div key={label} className="card p-4">
              <Icon size={18} className="text-primary-600" />
              <p className="mt-2 text-xs text-neutral-400">{label}</p>
              <p className="mt-1 font-bold">{value}</p>
            </div>
          ))}
        </div>

        <div className="card overflow-hidden">
          <div ref={ref} aria-live="polite" className="h-[430px] space-y-4 overflow-y-auto p-5">
            {messages.length === 0 && <div className="rounded-xl bg-neutral-50 p-4 text-sm text-neutral-600">{emptyMessage}</div>}
            {messages.map((message, index) => (
              <div key={`${message.at}-${index}`} className={`flex ${message.role === 'user' ? 'justify-end' : ''}`}>
                <div className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm ${message.role === 'user' ? 'bg-primary-600 text-white' : 'bg-neutral-100 text-neutral-700'}`}>
                  {message.text}
                </div>
              </div>
            ))}
            {isReplying && (
              <div className="flex items-center gap-2 text-sm text-neutral-500" aria-label="AI advisor is thinking">
                <Loader2 size={16} className="animate-spin" />{t('AI advisor is thinking…')}
              </div>
            )}
          </div>
          {advisorError && (
            <p role="alert" className="mx-4 flex items-center justify-between gap-3 rounded-lg bg-error-50 p-3 text-sm text-error-700">
              <span>{t(advisorError)}</span>
              {failedQuestion && <button type="button" className="shrink-0 font-semibold underline" onClick={() => void send(failedQuestion, true)}>{t('Retry')}</button>}
            </p>
          )}
          <div className="border-t border-neutral-200 p-4">
            <p className="mb-2 text-xs font-medium text-neutral-500">{t('Suggested questions')}</p>
            <div className="mb-3 flex flex-wrap gap-2">
              {quick.map(question => (
                <button key={question} onClick={() => void send(question)} disabled={isReplying} className="rounded-full border border-neutral-200 px-3 py-1.5 text-xs hover:bg-neutral-50 disabled:opacity-50">
                  {question}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                value={input}
                onChange={event => setInput(event.target.value)}
                onKeyDown={event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) void send(); }}
                disabled={isReplying}
                className="input-field flex-1"
                placeholder={isGardener ? 'Ask about your garden…' : 'Ask a question about your farm…'}
                aria-label={isGardener ? 'Ask the garden advisor' : 'Ask the live farm advisor'}
              />
              <button onClick={() => void send()} disabled={!input.trim() || isReplying} className="btn-primary px-4" aria-label="Send question">
                {isReplying ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
              </button>
            </div>
          </div>
        </div>

        {showNearbyStores && <NearbyAgriStores latitude={storeLatitude} longitude={storeLongitude} locationLabel={storeLocationLabel} />}
        <p className="text-xs text-neutral-400">
          {isGardener
            ? 'Your question and saved plant details are sent to Google Gemini to generate a reply. Gemini provides general guidance, not confirmed diagnoses or chemical doses.'
            : 'Your question and farm/image screening details are sent to Google Gemini to generate a reply; the photo itself is not sent. Image results are not confirmed diagnoses. Verify every pesticide active ingredient against the current Indian product label for your crop and pest.'}
        </p>
      </div>
    </LocalizedContent>
  );
}
