import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { weatherQuerySchema } from '@/lib/weather';
import { searchNearbyAgriStores } from '@/lib/nearbyStoreSearch';

export async function POST(request: Request) {
  if (process.env.NODE_ENV !== 'development') {
    const client = await createServerSupabaseClient();
    if (!client) return NextResponse.json({ error: 'Supabase is not configured.' }, { status: 503 });
    const userResult = await client.auth.getUser();
    if (userResult.error || !userResult.data.user) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'A valid location is required.' }, { status: 400 });
  }
  const coordinates = weatherQuerySchema.safeParse(body);
  if (!coordinates.success) {
    return NextResponse.json({ error: 'Valid latitude and longitude are required.' }, { status: 400 });
  }

  try {
    const result = await searchNearbyAgriStores(coordinates.data.latitude, coordinates.data.longitude);
    return NextResponse.json(result);
  } catch (error) {
    console.error('nearby_store_lookup_error', error instanceof Error ? error.message : 'unknown provider error');
    return NextResponse.json({ error: 'Nearby store listings are temporarily unavailable. Please try again shortly.' }, { status: 502 });
  }
}
