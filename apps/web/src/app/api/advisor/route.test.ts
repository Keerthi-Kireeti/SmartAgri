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
    const [, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(new Headers(options.headers).get('x-goog-api-key')).toBe('server-only-test-key');
    expect(JSON.stringify(JSON.parse(String(options.body)))).toContain('Bacillus thuringiensis var. kurstaki (Bt)');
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
