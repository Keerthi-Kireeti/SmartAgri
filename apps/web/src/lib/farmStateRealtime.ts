import { getCloudUser, loadCloudFarmState } from './cloudSync';
import { hydrateFarmState, type FarmState } from './farmState';
import { setRealtimeStatus } from './cloudSyncStatus';
import { isCloudConfigured, supabase } from './supabase';

type FarmStateChannel = ReturnType<NonNullable<typeof supabase>['channel']>;

let consumerCount = 0;
let generation = 0;
let channel: FarmStateChannel | null = null;
let channelRemoval: Promise<void> = Promise.resolve();

function isFarmState(value: unknown): value is FarmState {
  if (!value || typeof value !== 'object') return false;
  const state = value as Partial<FarmState>;
  return Boolean(state.profile && state.inputs && Array.isArray(state.history) && Array.isArray(state.activities));
}

function isCurrentGeneration(value: number) {
  return consumerCount > 0 && generation === value;
}

export function retainFarmStateRealtime() {
  if (!isCloudConfigured || !supabase) return () => undefined;

  consumerCount += 1;
  if (consumerCount === 1) {
    const currentGeneration = ++generation;
    setRealtimeStatus('unknown');
    void connectFarmStateRealtime(currentGeneration);
  }

  let released = false;
  return () => {
    if (released) return;
    released = true;
    consumerCount -= 1;
    if (consumerCount !== 0) return;

    generation += 1;
    setRealtimeStatus('unknown');
    if (!channel || !supabase) return;

    const channelToRemove = channel;
    channel = null;
    channelRemoval = supabase.removeChannel(channelToRemove).then((status) => {
      if (status !== 'ok') {
        console.error(`Farm-state Realtime channel removal returned ${status}.`);
      }
    }).catch((error: unknown) => {
      console.error('Farm-state Realtime channel removal failed:', error);
    });
  };
}

async function connectFarmStateRealtime(currentGeneration: number) {
  try {
    await channelRemoval;
    if (!isCurrentGeneration(currentGeneration) || !supabase) return;

    const user = await getCloudUser();
    if (!isCurrentGeneration(currentGeneration)) return;
    if (!user) {
      setRealtimeStatus('disconnected', 'An authenticated session is required for live farm-state updates.');
      return;
    }

    const cloudState = await loadCloudFarmState();
    if (!isCurrentGeneration(currentGeneration)) return;
    if (cloudState) hydrateFarmState(cloudState);

    const nextChannel = supabase
      .channel(`farm-state-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'farm_states',
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          if (!isCurrentGeneration(currentGeneration)) return;
          const record = payload.new;
          if (record && typeof record === 'object' && 'state' in record && isFarmState(record.state)) {
            hydrateFarmState(record.state);
          }
        },
      )
      .subscribe((status) => {
        if (!isCurrentGeneration(currentGeneration)) return;
        if (status === 'SUBSCRIBED') {
          setRealtimeStatus('connected');
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          const detail = `Farm-state live updates unavailable (${status}).`;
          console.error(detail);
          setRealtimeStatus('disconnected', detail);
        }
      });

    if (isCurrentGeneration(currentGeneration)) {
      channel = nextChannel;
    } else {
      await supabase.removeChannel(nextChannel);
    }
  } catch (error) {
    if (!isCurrentGeneration(currentGeneration)) return;
    const detail = error instanceof Error ? error.message : 'Cloud farm-state subscription failed.';
    console.error('Cloud farm-state subscription failed:', error);
    setRealtimeStatus('disconnected', detail);
  }
}
