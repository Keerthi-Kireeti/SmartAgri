import type { FarmState } from './farmState';
import type { AccountType } from '@/types';
import { isCloudConfigured, supabase } from '../../lib/supabase';

export async function getCloudUser() {
  if (!isCloudConfigured || !supabase) return null;
  const { data } = await supabase.auth.getUser();
  return data.user ?? null;
}

export async function signUpCloud(email: string, password: string, farmerName: string, farmName: string, accountType: AccountType) {
  if (!supabase) throw new Error('Cloud database is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local.');
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name: farmerName,
        farmer_name: farmerName,
        farm_name: farmName || 'My Farm',
        account_type: accountType,
      },
    },
  });
  if (error) throw error;
  if (data.user) await upsertProfile(data.user.id, farmerName);
  return data;
}

export async function signInCloud(email: string, password: string) {
  if (!supabase) throw new Error('Cloud database is not configured.');
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

export async function signOutCloud() {
  if (!supabase) return;
  await supabase.auth.signOut();
}

async function upsertProfile(userId: string, farmerName: string) {
  if (!supabase) return;
  const { error } = await supabase.from('profiles').upsert({
    id: userId,
    full_name: farmerName,
  });
  if (error) throw error;
}

export async function loadCloudFarmState(): Promise<FarmState | null> {
  if (!supabase) return null;
  const user = await getCloudUser();
  if (!user) return null;
  const { data, error } = await supabase.from('farm_states').select('state').eq('user_id', user.id).maybeSingle();
  if (error) throw error;
  return (data?.state as FarmState | null) ?? null;
}

export async function syncFarmStateToCloud(state: FarmState) {
  if (!supabase) return;
  const user = await getCloudUser();
  if (!user) return;
  const { error } = await supabase.from('farm_states').upsert({
    user_id: user.id,
    state,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}

export async function syncAnalysisToCloud(item: { at: string; crop: string; disease: string; confidence: number; health: string; image?: string | null }) {
  if (!supabase) return;
  const user = await getCloudUser();
  if (!user) return;
  const { error } = await supabase.from('crop_analyses').insert({
    user_id: user.id,
    analyzed_at: item.at,
    crop: item.crop,
    disease: item.disease,
    confidence: item.confidence,
    health: item.health,
    image_data: item.image ?? null,
  });
  if (error) throw error;
}

export async function syncActivityToCloud(item: { at: string; type: string; title: string; detail: string }) {
  if (!supabase) return;
  const user = await getCloudUser();
  if (!user) return;
  const { error } = await supabase.from('activities').insert({
    user_id: user.id,
    created_at: item.at,
    type: item.type,
    title: item.title,
    detail: item.detail,
  });
  if (error) throw error;
}

export async function saveAdvisorExchange(question: string, answer: string) {
  if (!supabase) return;
  const user = await getCloudUser();
  if (!user) return;
  const { error } = await supabase.from('advisor_messages').insert({ user_id: user.id, question, answer });
  if (error) throw error;
}

export async function syncProfileToCloud(farmerName: string, farmName: string) {
  if (!supabase) return;
  const user = await getCloudUser();
  if (!user) return;
  const { error } = await supabase.from('profiles').upsert({
    id: user.id,
    farmer_name: farmerName,
    farm_name: farmName,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}
