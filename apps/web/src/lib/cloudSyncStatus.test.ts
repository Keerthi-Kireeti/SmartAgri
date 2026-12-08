import { describe, expect, it, vi } from 'vitest';
import { beginCloudSync, finishCloudSync, getCloudErrorDetails, getCloudSyncStatus, trackCloudWrite } from './cloudSyncStatus';

describe('cloud sync status ordering', () => {
  it('does not let an older write overwrite the newest write status', () => {
    const olderWrite = beginCloudSync();
    const newerWrite = beginCloudSync();

    finishCloudSync(olderWrite, 'error', 'Old request failed');
    expect(getCloudSyncStatus().writeState).toBe('syncing');

    finishCloudSync(newerWrite, 'synced');
    expect(getCloudSyncStatus().writeState).toBe('synced');
  });

  it('surfaces structured Supabase errors instead of logging an empty object', async () => {
    const logError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    trackCloudWrite(
      Promise.reject({ code: '42501', message: 'new row violates row-level security policy' }),
      'Advisor history cloud save',
    );

    await new Promise(resolve => setTimeout(resolve, 0));

    expect(getCloudSyncStatus().writeError).toContain('new row violates row-level security policy');
    expect(getCloudSyncStatus().writeError).toContain('42501');
    expect(logError).toHaveBeenCalledWith(
      'Advisor history cloud save failed: new row violates row-level security policy — code 42501',
    );
    logError.mockRestore();
  });

  it('formats structured Supabase errors for direct cloud-sync callers', () => {
    expect(getCloudErrorDetails({
      code: '42501',
      message: 'new row violates row-level security policy',
      details: 'Policy check failed',
    })).toBe('new row violates row-level security policy — code 42501 — Policy check failed');
  });
});
