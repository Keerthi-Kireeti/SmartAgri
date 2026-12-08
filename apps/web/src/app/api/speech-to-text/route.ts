import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';

const MAX_AUDIO_BYTES = 15 * 1024 * 1024;
const SUPPORTED_LANGUAGES = new Set(['en-IN', 'hi-IN', 'te-IN']);
const PYTHON_SPEECH_URL = process.env.SPEECH_RECOGNITION_URL
  ?? 'http://127.0.0.1:8000/transcribe';

interface SpeechServiceResponse {
  text?: unknown;
  detail?: unknown;
}

export async function POST(request: Request) {
  if (process.env.NODE_ENV !== 'development') {
    const client = await createServerSupabaseClient();
    if (!client) return NextResponse.json({ error: 'Supabase is not configured.' }, { status: 503 });
    const userResult = await client.auth.getUser();
    if (userResult.error || !userResult.data.user) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }
  }

  const contentLength = Number(request.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > MAX_AUDIO_BYTES + 64 * 1024) {
    return NextResponse.json({ error: 'Audio recordings must be 15 MB or smaller.' }, { status: 413 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: 'A valid audio recording is required.' }, { status: 400 });
  }

  const audio = formData.get('audio');
  const language = formData.get('language');
  if (!(audio instanceof File) || audio.size === 0) {
    return NextResponse.json({ error: 'A non-empty audio recording is required.' }, { status: 400 });
  }
  if (audio.size > MAX_AUDIO_BYTES) {
    return NextResponse.json({ error: 'Audio recordings must be 15 MB or smaller.' }, { status: 413 });
  }
  if (typeof language !== 'string' || !SUPPORTED_LANGUAGES.has(language)) {
    return NextResponse.json({ error: 'Choose English, Hindi, or Telugu.' }, { status: 400 });
  }

  const pythonForm = new FormData();
  pythonForm.append('audio', audio, audio.name || 'question.webm');
  pythonForm.append('language', language);
  const token = process.env.SPEECH_SERVICE_TOKEN;
  const headers = token ? { Authorization: `Bearer ${token}` } : undefined;

  let response: Response;
  try {
    response = await fetch(PYTHON_SPEECH_URL, {
      method: 'POST',
      headers,
      body: pythonForm,
      cache: 'no-store',
      signal: AbortSignal.timeout(180_000),
    });
  } catch (error) {
    console.error('speech_service_unavailable', error instanceof Error ? error.message : 'unknown service error');
    return NextResponse.json({
      error: 'Python speech service is unavailable. Start it using the README instructions.',
    }, { status: 503 });
  }

  let data: SpeechServiceResponse;
  try {
    data = await response.json() as SpeechServiceResponse;
  } catch {
    console.error('speech_service_invalid_response', response.status);
    return NextResponse.json({ error: 'Python speech service returned an invalid response.' }, { status: 502 });
  }

  if (!response.ok) {
    const message = typeof data.detail === 'string'
      ? data.detail
      : `Speech transcription failed (${response.status}).`;
    return NextResponse.json({ error: message }, { status: response.status >= 400 && response.status < 500 ? response.status : 502 });
  }
  if (typeof data.text !== 'string' || !data.text.trim()) {
    return NextResponse.json({ error: 'Python speech service returned no transcription.' }, { status: 502 });
  }

  return NextResponse.json({ text: data.text.trim() });
}
