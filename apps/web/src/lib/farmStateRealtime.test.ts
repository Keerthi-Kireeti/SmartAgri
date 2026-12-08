import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const channel = {
    on: vi.fn(),
    subscribe: vi.fn(),
  };
  channel.on.mockReturnValue(channel);
  channel.subscribe.mockReturnValue(channel);

  return {
    channel,
    channelFactory: vi.fn(() => channel),
    removeChannel: vi.fn(async () => 'ok'),
    getCloudUser: vi.fn(async () => ({ id: 'user-1' })),
    loadCloudFarmState: vi.fn(async () => null),
    hydrateFarmState: vi.fn(),
    setRealtimeStatus: vi.fn(),
  };
});

vi.mock('./supabase', () => ({
  isCloudConfigured: true,
  supabase: {
    channel: mocks.channelFactory,
    removeChannel: mocks.removeChannel,
  },
}));
vi.mock('./cloudSync', () => ({
  getCloudUser: mocks.getCloudUser,
  loadCloudFarmState: mocks.loadCloudFarmState,
}));
vi.mock('./farmState', () => ({
  hydrateFarmState: mocks.hydrateFarmState,
}));
vi.mock('./cloudSyncStatus', () => ({
  setRealtimeStatus: mocks.setRealtimeStatus,
}));

import { retainFarmStateRealtime } from './farmStateRealtime';

describe('farm-state Realtime lifecycle', () => {
  afterEach(async () => {
    vi.clearAllMocks();
  });

  it('shares one channel across simultaneous consumers', async () => {
    const releaseFirst = retainFarmStateRealtime();
    const releaseSecond = retainFarmStateRealtime();

    await vi.waitFor(() => expect(mocks.channelFactory).toHaveBeenCalledTimes(1));
    expect(mocks.channel.on).toHaveBeenCalledTimes(1);
    expect(mocks.channel.subscribe).toHaveBeenCalledTimes(1);
    expect(mocks.channel.on.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.channel.subscribe.mock.invocationCallOrder[0],
    );

    releaseFirst();
    expect(mocks.removeChannel).not.toHaveBeenCalled();

    releaseSecond();
    await vi.waitFor(() => expect(mocks.removeChannel).toHaveBeenCalledTimes(1));
  });
});
