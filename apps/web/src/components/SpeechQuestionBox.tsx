import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Mic, MicOff, Send } from 'lucide-react';
import { addActivity } from '@/lib/farmState';
import { transcribeSpeech, type SpeechLanguage } from '@/lib/speechRecognition';
import { useLanguage } from '@/agrismart/i18n';

interface Props {
  title: string;
  description: string;
  placeholder: string;
  submitLabel?: string;
  onSubmit: (question: string) => void;
}

export function SpeechQuestionBox({
  title,
  description,
  placeholder,
  submitLabel = 'Ask Farm Advisor',
  onSubmit,
}: Props) {
  const { t } = useLanguage();
  const [question, setQuestion] = useState('');
  const [voiceError, setVoiceError] = useState('');
  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [microphoneLevel, setMicrophoneLevel] = useState(0);
  const [meterReady, setMeterReady] = useState(false);
  const [speechLanguage, setSpeechLanguage] = useState<SpeechLanguage>('en-IN');
  const mediaRecorder = useRef<MediaRecorder | null>(null);
  const mediaStream = useRef<MediaStream | null>(null);
  const audioContext = useRef<AudioContext | null>(null);
  const audioAnalyser = useRef<AnalyserNode | null>(null);
  const meterFrame = useRef<number | null>(null);
  const peakMicrophoneLevel = useRef(0);
  const meterWasAvailable = useRef(false);
  const audioChunks = useRef<Blob[]>([]);
  const recordingLanguage = useRef<SpeechLanguage>('en-IN');
  const recordingTimer = useRef<number | null>(null);
  const mounted = useRef(true);

  const stopMicrophoneMeter = () => {
    if (meterFrame.current !== null) window.cancelAnimationFrame(meterFrame.current);
    meterFrame.current = null;
    audioAnalyser.current = null;
    const context = audioContext.current;
    audioContext.current = null;
    if (context && context.state !== 'closed') {
      void context.close().catch(error => console.error('microphone_level_meter_close_failed', error));
    }
    if (mounted.current) {
      setMicrophoneLevel(0);
      setMeterReady(false);
    }
  };

  const startMicrophoneMeter = async (stream: MediaStream) => {
    try {
      const context = new AudioContext();
      audioContext.current = context;
      await context.resume();
      if (!mounted.current || mediaStream.current !== stream) {
        await context.close();
        return;
      }

      const analyser = context.createAnalyser();
      analyser.fftSize = 256;
      context.createMediaStreamSource(stream).connect(analyser);
      audioAnalyser.current = analyser;
      meterWasAvailable.current = true;
      setMeterReady(true);

      const samples = new Uint8Array(analyser.fftSize);
      let lastUpdate = 0;
      const sampleMicrophone = () => {
        const currentAnalyser = audioAnalyser.current;
        if (!mounted.current || !currentAnalyser) return;
        const now = performance.now();
        if (now - lastUpdate >= 100) {
          currentAnalyser.getByteTimeDomainData(samples);
          let sumSquares = 0;
          for (const sample of samples) {
            const amplitude = (sample - 128) / 128;
            sumSquares += amplitude * amplitude;
          }
          const level = Math.min(100, Math.round(Math.sqrt(sumSquares / samples.length) * 500));
          peakMicrophoneLevel.current = Math.max(peakMicrophoneLevel.current, level);
          setMicrophoneLevel(level);
          lastUpdate = now;
        }
        meterFrame.current = window.requestAnimationFrame(sampleMicrophone);
      };
      sampleMicrophone();
    } catch (error) {
      stopMicrophoneMeter();
      meterWasAvailable.current = false;
      if (mounted.current) {
        setVoiceError(`Microphone level check unavailable; recording will continue. ${error instanceof Error ? error.message : 'Unknown audio-meter error.'}`);
      }
    }
  };

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (recordingTimer.current !== null) window.clearTimeout(recordingTimer.current);
      if (meterFrame.current !== null) window.cancelAnimationFrame(meterFrame.current);
      const context = audioContext.current;
      audioContext.current = null;
      if (context && context.state !== 'closed') {
        void context.close().catch(error => console.error('microphone_level_meter_close_failed', error));
      }
      audioAnalyser.current = null;
      const recorder = mediaRecorder.current;
      if (recorder && recorder.state !== 'inactive') recorder.stop();
      mediaStream.current?.getTracks().forEach(track => track.stop());
    };
  }, []);

  const transcribeRecording = async (audio: Blob, language: SpeechLanguage) => {
    if (!audio.size) {
      setVoiceError(t('No audio was recorded. Tap the microphone and try again.'));
      return;
    }

    setTranscribing(true);
    setVoiceError('');
    try {
      const transcript = await transcribeSpeech(audio, language);
      if (!mounted.current) return;
      if (transcript) {
        setQuestion(current => `${current}${current.trim() ? ' ' : ''}${transcript}`.slice(0, 1000));
      } else {
        setVoiceError(t(meterWasAvailable.current && peakMicrophoneLevel.current < 2
          ? 'No microphone input was detected. Check that the correct microphone is selected, unmuted, and allowed in browser settings.'
          : 'No speech was recognized. Speak for a few seconds, keep the microphone close, and confirm the selected speech language.'));
      }
    } catch (error) {
      if (mounted.current) {
        setVoiceError(t(error instanceof Error ? error.message : 'Python speech transcription failed.'));
      }
    } finally {
      if (mounted.current) setTranscribing(false);
    }
  };

  const stopRecording = () => {
    if (recordingTimer.current !== null) {
      window.clearTimeout(recordingTimer.current);
      recordingTimer.current = null;
    }
    const recorder = mediaRecorder.current;
    if (!recorder || recorder.state === 'inactive') return;
    setListening(false);
    recorder.stop();
  };

  const toggleSpeech = async () => {
    setVoiceError('');
    if (listening) {
      stopRecording();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setVoiceError(t('Audio recording is not supported in this browser. You can type your question instead.'));
      return;
    }

    setTranscribing(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      mediaStream.current = stream;
      if (!mounted.current) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }

      const mimeType = ['audio/webm;codecs=opus', 'audio/mp4']
        .find(type => MediaRecorder.isTypeSupported(type));
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      audioChunks.current = [];
      peakMicrophoneLevel.current = 0;
      meterWasAvailable.current = false;
      setMicrophoneLevel(0);
      setMeterReady(false);
      recordingLanguage.current = speechLanguage;
      recorder.addEventListener('dataavailable', event => {
        if (event.data.size) audioChunks.current.push(event.data);
      });
      recorder.addEventListener('stop', () => {
        const audio = new Blob(audioChunks.current, {
          type: recorder.mimeType || audioChunks.current[0]?.type || 'audio/webm',
        });
        audioChunks.current = [];
        stopMicrophoneMeter();
        mediaStream.current?.getTracks().forEach(track => track.stop());
        mediaStream.current = null;
        if (mediaRecorder.current === recorder) mediaRecorder.current = null;
        if (mounted.current) {
          setListening(false);
          void transcribeRecording(audio, recordingLanguage.current);
        }
      });
      mediaRecorder.current = recorder;
      recorder.start(1000);
      setListening(true);
      setTranscribing(false);
      void startMicrophoneMeter(stream);
      recordingTimer.current = window.setTimeout(stopRecording, 30_000);
    } catch (error) {
      mediaRecorder.current = null;
      mediaStream.current?.getTracks().forEach(track => track.stop());
      mediaStream.current = null;
      setTranscribing(false);
      const name = error instanceof Error ? error.name : '';
      setVoiceError(t(name === 'NotAllowedError' || name === 'SecurityError'
        ? 'Microphone access is blocked. Allow microphone access for this site, then try again.'
        : name === 'NotFoundError'
          ? 'No microphone was found. Connect a microphone or type your question instead.'
          : `Could not start microphone recording: ${error instanceof Error ? error.message : 'unknown error'}`));
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const clean = question.trim();
    if (!clean) return;
    addActivity({ type: 'plan', title: 'Question submitted', detail: clean });
    onSubmit(clean);
    setQuestion('');
  };

  return (
    <section className="card p-5">
      <h2 className="font-semibold text-neutral-800">{title}</h2>
      <p className="mt-1 text-sm text-neutral-500">{description}</p>
      <form onSubmit={handleSubmit} className="mt-4 space-y-3">
        <label htmlFor="speech-question" className="sr-only">{t('Your question')}</label>
        <textarea
          id="speech-question"
          value={question}
          onChange={event => setQuestion(event.currentTarget.value)}
          rows={3}
          maxLength={1000}
          className="input-field w-full resize-y"
          placeholder={placeholder}
          required
        />
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-sm text-neutral-600">
            {t('Speech language')}
            <select
              value={speechLanguage}
              onChange={event => {
                const value = event.currentTarget.value;
                if (value === 'en-IN' || value === 'hi-IN' || value === 'te-IN') setSpeechLanguage(value);
              }}
              disabled={listening || transcribing}
              className="input-field ml-2 py-2 disabled:opacity-60"
            >
              <option value="en-IN">English</option>
              <option value="hi-IN">हिन्दी</option>
              <option value="te-IN">తెలుగు</option>
            </select>
          </label>
          <button
            type="button"
            onClick={() => void toggleSpeech()}
            disabled={transcribing}
            className={`btn-secondary flex h-10 w-10 items-center justify-center p-0 ${listening ? 'text-error-700' : ''} disabled:cursor-wait disabled:opacity-60`}
            aria-pressed={listening}
            aria-label={t(listening ? 'Stop voice recording' : transcribing ? 'Transcribing voice input' : 'Start voice input')}
            title={t(listening ? 'Stop voice recording' : transcribing ? 'Transcribing voice input' : 'Start voice input')}
          >
            {listening ? <MicOff size={16} /> : <Mic size={16} />}
          </button>
          <button type="submit" disabled={!question.trim()} className="btn-primary flex items-center gap-2 disabled:opacity-50">
            <Send size={16} />{submitLabel}
          </button>
          {listening && (
            <span className="text-sm text-primary-700" role="status">
              {t('Recording on this device. Tap Stop speaking when finished (up to 30 seconds).')}
            </span>
          )}
          {transcribing && (
            <span className="text-sm text-primary-700" role="status">
              {t('Sending audio to the Python speech service and transcribing… The first request may take longer while its model downloads.')}
            </span>
          )}
        </div>
        <p className="text-xs text-neutral-400">
          {t('Audio is sent to the configured Python faster-whisper service; in local development this runs on your computer. The service removes temporary audio after transcription.')}
        </p>
        {listening && (
          <div className="flex flex-wrap items-center gap-2 text-sm text-primary-700" role="status">
            <span>{t('Recording. Speak now; tap the microphone icon again to stop.')}</span>
            {meterReady ? (
              <>
                <div
                  role="meter"
                  aria-label={t('Microphone input level')}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={microphoneLevel}
                  className="h-2 w-24 overflow-hidden rounded-full bg-neutral-200"
                >
                  <div className="h-full rounded-full bg-primary-600 transition-[width]" style={{ width: `${microphoneLevel}%` }} />
                </div>
                <span>{t(microphoneLevel >= 2 ? 'Microphone input detected' : 'Speak to test the microphone')}</span>
              </>
            ) : (
              <span>{t('Checking microphone input…')}</span>
            )}
          </div>
        )}
        {voiceError && <p role="alert" className="text-sm text-warning-700">{t(voiceError)}</p>}
      </form>
    </section>
  );
}
