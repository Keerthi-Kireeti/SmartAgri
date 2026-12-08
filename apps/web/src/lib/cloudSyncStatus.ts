export type CloudWriteState = 'idle' | 'syncing' | 'synced' | 'local' | 'error';
export type RealtimeState = 'unknown' | 'connected' | 'disconnected';

export interface CloudSyncStatus {
  writeState: CloudWriteState;
  realtimeState: RealtimeState;
  writeError?: string;
  realtimeError?: string;
}

const EVENT_NAME = 'agrismart:cloud-sync-status';
let status: CloudSyncStatus = { writeState: 'idle', realtimeState: 'unknown' };
let operationId = 0;

function publish(next: CloudSyncStatus) {
  status = next;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<CloudSyncStatus>(EVENT_NAME, { detail: next }));
  }
}

export function getCloudSyncStatus() {
  return status;
}

export function beginCloudSync() {
  const id = ++operationId;
  publish({ ...status, writeState: 'syncing', writeError: undefined });
  return id;
}

export function finishCloudSync(id: number, writeState: CloudWriteState, writeError?: string) {
  if (id === operationId) publish({ ...status, writeState, writeError });
}

export function getCloudErrorDetails(error: unknown) {
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object') {
    const fields = error as Record<string, unknown>;
    const message = typeof fields.message === 'string' ? fields.message : '';
    const code = typeof fields.code === 'string' ? fields.code : '';
    const details = typeof fields.details === 'string' ? fields.details : '';
    const hint = typeof fields.hint === 'string' ? fields.hint : '';
    const summary = [message, code && `code ${code}`, details, hint].filter(Boolean).join(' — ');
    if (summary) return summary;
  }
  return typeof error === 'string' && error ? error : 'Unknown Supabase error.';
}

export function trackCloudWrite(operation: Promise<boolean>, description: string) {
  const id = beginCloudSync();
  void operation.then((saved) => {
    finishCloudSync(id, saved ? 'synced' : 'local');
  }).catch((error) => {
    const detail = getCloudErrorDetails(error);
    console.error(`${description} failed: ${detail}`);
    finishCloudSync(id, 'error', detail);
  });
}

export function setRealtimeStatus(realtimeState: RealtimeState, realtimeError?: string) {
  publish({ ...status, realtimeState, realtimeError });
}

export function subscribeCloudSyncStatus(listener: (next: CloudSyncStatus) => void) {
  if (typeof window === 'undefined') return () => undefined;
  const handleStatus = (event: Event) => listener((event as CustomEvent<CloudSyncStatus>).detail);
  window.addEventListener(EVENT_NAME, handleStatus);
  return () => window.removeEventListener(EVENT_NAME, handleStatus);
}
