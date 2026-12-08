export type SpeechLanguage = 'en-IN' | 'hi-IN' | 'te-IN';

function extensionForAudio(audio: Blob) {
  if (audio.type.includes('mp4')) return 'mp4';
  if (audio.type.includes('mpeg')) return 'mp3';
  if (audio.type.includes('ogg')) return 'ogg';
  if (audio.type.includes('wav')) return 'wav';
  return 'webm';
}

export async function transcribeSpeech(audio: Blob, language: SpeechLanguage): Promise<string> {
  if (audio.size === 0) throw new Error('No audio was recorded. Tap the microphone and try again.');

  const formData = new FormData();
  formData.append('audio', audio, `question.${extensionForAudio(audio)}`);
  formData.append('language', language);

  let response: Response;
  try {
    response = await fetch('/api/speech-to-text', { method: 'POST', body: formData });
  } catch (error) {
    const detail = error instanceof Error ? ` (${error.message})` : '';
    throw new Error(`Could not reach the Python speech service. Start it using the README instructions.${detail}`);
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new Error('The speech service returned an invalid response.');
  }

  if (!response.ok) {
    const message = typeof data === 'object' && data !== null
      && 'error' in data && typeof data.error === 'string'
      ? data.error
      : `Speech transcription failed (${response.status}).`;
    throw new Error(message);
  }

  if (typeof data !== 'object' || data === null || !('text' in data)
    || typeof data.text !== 'string' || !data.text.trim()) {
    throw new Error('No speech was recognized. Try speaking closer to the microphone.');
  }
  return data.text.trim();
}
