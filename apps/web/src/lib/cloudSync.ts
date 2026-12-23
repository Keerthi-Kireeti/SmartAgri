import type { FarmState } from './farmState';
import { isCloudConfigured, supabase } from './supabase';

export async function getCloudUser() {
  if (!isCloudConfigured || !supabase) return null;
  const { data, error } = await supabase.auth.getUser();
  if (error && error.name !== 'AuthSessionMissingError') throw error;
  return data.user ?? null;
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

let farmStateSyncQueue: Promise<void> = Promise.resolve();

export function syncFarmStateToCloud(state: FarmState): Promise<boolean> {
  const requestedUser = getCloudUser();
  const write = farmStateSyncQueue.then(
    () => syncFarmStateToCloudNow(state, requestedUser),
    () => syncFarmStateToCloudNow(state, requestedUser),
  );
  farmStateSyncQueue = write.then(() => undefined, () => undefined);
  return write;
}

async function syncFarmStateToCloudNow(state: FarmState, requestedUser: ReturnType<typeof getCloudUser>): Promise<boolean> {
  if (!supabase) return false;
  const [userAtRequest, user] = await Promise.all([requestedUser, getCloudUser()]);
  if (!userAtRequest || !user || user.id !== userAtRequest.id) return false;
  const cloudState: FarmState = {
    ...state,
    analysis: state.analysis ? { ...state.analysis, image: null } : null,
    history: state.history.map((item) => ({
      at: item.at,
      crop: item.crop,
      disease: item.disease,
      confidence: item.confidence,
      health: item.health,
    })),
  };
  const { error } = await supabase.from('farm_states').upsert({
    user_id: user.id,
    state: cloudState,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
  return true;
}

export async function syncAnalysisToCloud(item: { at: string; crop: string; disease: string; confidence: number; health: string; image?: string | null }): Promise<boolean> {
  if (!supabase) return false;
  const user = await getCloudUser();
  if (!user) return false;
  const { error } = await supabase.from('crop_analyses').insert({
    user_id: user.id,
    analyzed_at: item.at,
    crop: item.crop,
    disease: item.disease,
    confidence: item.confidence,
    health: item.health,
  });
  if (error) throw error;
  return true;
}

export async function syncActivityToCloud(item: { at: string; type: string; title: string; detail: string }): Promise<boolean> {
  if (!supabase) return false;
  const user = await getCloudUser();
  if (!user) return false;
  const { error } = await supabase.from('activities').insert({
    user_id: user.id,
    created_at: item.at,
    type: item.type,
    title: item.title,
    detail: item.detail,
  });
  if (error) throw error;
  return true;
}

export async function saveAdvisorExchange(question: string, answer: string): Promise<boolean> {
  if (!supabase) return false;
  const user = await getCloudUser();
  if (!user) return false;
  const { data: conversation, error: conversationError } = await supabase
    .from('advisor_conversations')
    .insert({ owner_id: user.id, metadata: { source: 'gemini-advisor' } })
    .select('id')
    .single();
  if (conversationError) throw conversationError;

  const { error } = await supabase.from('advisor_messages').insert([
    { conversation_id: conversation.id, owner_id: user.id, role: 'farmer', content: question },
    { conversation_id: conversation.id, owner_id: user.id, role: 'advisor', content: answer },
  ]);
  if (error) throw error;
  return true;
}

export async function syncProfileToCloud(farmerName: string) {
  if (!supabase) return false;
  const user = await getCloudUser();
  if (!user) return false;
  const { error } = await supabase.from('profiles').upsert({
    id: user.id,
    full_name: farmerName,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
  return true;
}
