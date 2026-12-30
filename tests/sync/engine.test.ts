import type { SQLiteDatabase } from 'expo-sqlite';
import { resetSharedSyncWatermark, syncPersonalChanges, syncSharedChanges, syncNow } from '../../src/sync/engine';
import { getMeta, removeMeta, setMeta } from '../../src/database/syncMeta';
import { pushChanges } from '../../src/sync/push';
import { pullChanges } from '../../src/sync/pull';
import { pullSharedChanges, pushSharedChanges } from '../../src/sync/shared';
import { reconcileSharedTransactions } from '../../src/database/sharedLinking';
import { scheduleSeedWorksUsage } from '../../src/sync/usage-report';

jest.mock('../../src/database/syncState', () => ({
  getSyncState: jest.fn().mockResolvedValue({ enabled: true, lastSyncAt: null }),
  updateSyncState: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../../src/database/syncMeta', () => ({
  getMeta: jest.fn().mockResolvedValue(null),
  setMeta: jest.fn().mockResolvedValue(undefined),
  removeMeta: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../../src/database/sharedLinking', () => ({
  reconcileSharedTransactions: jest.fn().mockResolvedValue({ removed: 0 }),
}));
jest.mock('../../src/sync/supabase', () => ({
  getSupabaseSessionUser: jest.fn().mockResolvedValue({ id: 'user-1' }),
  getClient: jest.fn().mockResolvedValue({}),
  SyncAuthError: class SyncAuthError extends Error {},
}));
jest.mock('../../src/sync/identity', () => ({
  ensureSyncIdentity: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../../src/sync/usage-report', () => ({
  scheduleSeedWorksUsage: jest.fn(),
}));
jest.mock('../../src/sync/push', () => ({
  pushChanges: jest.fn(),
  pushSettings: jest.fn().mockResolvedValue(0),
}));
jest.mock('../../src/sync/pull', () => ({
  pullChanges: jest.fn().mockResolvedValue({ pulled: 0, tombstones: 0, settingsPulled: 0 }),
  pullSettings: jest.fn().mockResolvedValue(0),
}));
jest.mock('../../src/sync/shared', () => ({
  pushSharedChanges: jest.fn().mockResolvedValue({ pushed: 0, tombstones: 0 }),
  pullSharedChanges: jest.fn().mockResolvedValue({ pulled: 0, tombstones: 0 }),
}));

const db = {} as SQLiteDatabase;
const pushed = { pushed: 1, tombstones: 0, settingsPushed: 0 };

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(pushChanges).mockReset().mockResolvedValue(pushed);
});

it('reconciles local shared mirrors before an upload can fail', async () => {
  jest.mocked(pushChanges).mockImplementationOnce(async () => {
    expect(reconcileSharedTransactions).toHaveBeenCalledWith('user-1', db);
    expect(scheduleSeedWorksUsage).not.toHaveBeenCalled();
    throw new Error('Upload failed');
  });
  await expect(syncPersonalChanges(db)).rejects.toThrow('Upload failed');
  expect(pullChanges).not.toHaveBeenCalled();

  await expect(syncPersonalChanges(db)).resolves.toMatchObject({ pushed });
  expect(pullChanges).toHaveBeenCalled();
});

it.each(['shared', 'full'] as const)('allows a waiting %s sync to proceed after a failed personal upload', async (mode) => {
  let rejectUpload!: (error: Error) => void;
  let enteredUpload!: () => void;
  const entered = new Promise<void>((resolve) => { enteredUpload = resolve; });
  jest.mocked(pushChanges).mockImplementationOnce(() => {
    enteredUpload();
    return new Promise((_, reject) => { rejectUpload = reject; });
  });
  const personal = syncPersonalChanges(db);
  const failed = expect(personal).rejects.toThrow('Upload failed');
  await entered;
  const waiting = mode === 'shared' ? syncSharedChanges(db) : syncNow(db);
  await Promise.resolve();
  rejectUpload(new Error('Upload failed'));

  await failed;
  await expect(waiting).resolves.not.toBeNull();
  expect(pullSharedChanges).toHaveBeenCalled();
  expect(reconcileSharedTransactions).toHaveBeenCalledWith('user-1', db);
});

it('pulls the full shared dataset after resetting the shared watermark', async () => {
  await resetSharedSyncWatermark(db);
  await syncSharedChanges(db);

  expect(removeMeta).toHaveBeenCalledWith('shared_last_sync_at', db);
  expect(getMeta).toHaveBeenCalledWith('shared_last_sync_at', db);
  expect(pullSharedChanges).toHaveBeenCalledWith(expect.anything(), db, undefined);
  expect(setMeta).toHaveBeenCalledWith('shared_last_sync_at', expect.any(String), db);
});

it('serializes simultaneous personal/shared/full syncs without deadlocking or suppressing one', async () => {
  let release!: () => void;
  let entered!: () => void;
  const started = new Promise<void>((resolve) => { entered = resolve; });
  jest.mocked(pushChanges).mockImplementationOnce(async () => {
    entered();
    await new Promise<void>((resolve) => { release = resolve; });
    return pushed;
  });
  const personal = syncPersonalChanges(db);
  const shared = syncSharedChanges(db);
  const full = syncNow(db);
  await started;
  expect(pushSharedChanges).not.toHaveBeenCalled();
  release();
  const results = await Promise.all([personal, shared, full]);
  expect(results.every(Boolean)).toBe(true);
  expect(pushChanges).toHaveBeenCalledTimes(2);
  expect(pushSharedChanges).toHaveBeenCalledTimes(2);
});
