import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from './route';

const requestBody = {
  question: 'What should I do about caterpillars?',
  language: 'English',
  accountType: 'farmer',
  history: [],
  context: {
    crop: 'Maize',
    growthStage: 'Vegetative',
    soilType: 'Loamy',
    soilPh: 6.5,
    areaHectares: 1,
    weather: null,
    analysis: {
      crop: 'Maize',
      pestDisease: 'Healthy',
      confidence: 90,
      conditionModelAvailable: true,
      pestDetections: [{ label: 'Caterpillars', confidence: 0.8 }],
      pestDetectionError: null,
    },
    gardenPlants: [],
  },
};

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('GEMINI_API_KEY', '');
  vi.stubEnv('GEMINI_MODEL', '');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('POST /api/advisor', () => {
  it('returns an actionable configuration error when the server key is missing', async () => {
    const response = await POST(new Request('http://localhost/api/advisor', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(requestBody),
    }));

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({
      error: expect.stringContaining('GEMINI_API_KEY'),
    });
  });

  it('sends validated context to Gemini using the server-side API key', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'server-only-test-key');
    vi.stubEnv('GEMINI_MODEL', 'gemini-2.5-flash');
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: 'Check the caterpillar first.' }] } }],
    }), { status: 200, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);

    const response = await POST(new Request('http://localhost/api/advisor', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(requestBody),
    }));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ answer: 'Check the caterpillar first.' });
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent');
    expect(new Headers(options.headers).get('x-goog-api-key')).toBe('server-only-test-key');
    const payload = JSON.parse(String(options.body));
    expect(payload.generationConfig).toEqual({ maxOutputTokens: 900 });
    expect(JSON.stringify(payload)).toContain('Bacillus thuringiensis var. kurstaki (Bt)');
  });

  it.each([
    [401, 'Gemini rejected the API key or project.'],
    [403, 'Gemini rejected the API key or project.'],
    [404, 'Gemini could not find the configured model.'],
    [429, 'Gemini quota is unavailable.'],
  ])('explains how to recover from Gemini HTTP %i', async (status, message) => {
    vi.stubEnv('GEMINI_API_KEY', 'server-only-test-key');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status })));

    const response = await POST(new Request('http://localhost/api/advisor', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(requestBody),
    }));

    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toMatchObject({ error: expect.stringContaining(message) });
  });

  it('rejects malformed or incomplete context before calling Gemini', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'server-only-test-key');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const response = await POST(new Request('http://localhost/api/advisor', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...requestBody, context: {} }),
    }));

    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
