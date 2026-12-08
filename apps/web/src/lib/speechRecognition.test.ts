import { afterEach, describe, expect, it, vi } from 'vitest';
import { transcribeSpeech } from './speechRecognition';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('speech transcription client', () => {
  it('sends the recording and selected language to the server route', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ text: 'Check the rice leaves.' })));
    vi.stubGlobal('fetch', fetchMock);
    const audio = new Blob(['recording'], { type: 'audio/webm' });

    await expect(transcribeSpeech(audio, 'en-IN')).resolves.toBe('Check the rice leaves.');

    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/speech-to-text');
    expect((options.body as FormData).get('language')).toBe('en-IN');
    expect((options.body as FormData).get('audio')).toBeInstanceOf(File);
  });

  it('surfaces service errors instead of returning a success-shaped fallback', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ error: 'Python speech service is unavailable.' }),
      { status: 503 },
    )));

    await expect(transcribeSpeech(new Blob(['recording']), 'hi-IN'))
      .rejects.toThrow('Python speech service is unavailable.');
  });

  it('rejects empty recordings before making a request', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(transcribeSpeech(new Blob(), 'te-IN')).rejects.toThrow('No audio was recorded');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
