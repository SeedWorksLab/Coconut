/// <reference types="node" />

import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import { act, render, waitFor } from '@testing-library/react-native';
import { DataProvider, useAppData } from '../../src/data/DataProvider';
import { MIGRATIONS } from '../../src/database/migrations';
import { getDatabase } from '../../src/database/database';
import { syncPersonalChanges, syncSharedChanges } from '../../src/sync/engine';
import { HostedAccountVerifiedContext } from '../../src/sync/hosted-account-context';

jest.mock('../../src/config/hosted-web', () => ({ HOSTED_WEB: true }));
jest.mock('../../src/database/database', () => ({ getDatabase: jest.fn() }));
jest.mock('../../src/sync/engine', () => ({
  syncPersonalChanges: jest.fn(), syncSharedChanges: jest.fn(),
}));

type SqlParams = Parameters<ReturnType<DatabaseSync['prepare']>['get']>;
let raw: DatabaseSync;
let data: ReturnType<typeof useAppData>;

function Probe() {
  data = useAppData();
  return null;
}

async function open(verified = true) {
  return render(
    <HostedAccountVerifiedContext.Provider value={verified}>
      <DataProvider><Probe /></DataProvider>
    </HostedAccountVerifiedContext.Provider>,
  );
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-11-15T12:00:00Z'));
  jest.clearAllMocks();
  raw = new DatabaseSync(':memory:');
  for (const migration of MIGRATIONS) raw.exec(migration.sql);
  raw.exec(`INSERT INTO months (month_key, allowance_cents, starting_reserve_cents)
    VALUES ('2026-09', 50000, 100000)`);
  const db = {
    async getFirstAsync(sql: string, params: unknown[] = []) {
      return raw.prepare(sql).get(...params as SqlParams) ?? null;
    },
    async getAllAsync(sql: string, params: unknown[] = []) {
      return raw.prepare(sql).all(...params as SqlParams);
    },
    async runAsync(sql: string, params: unknown[] = []) {
      const result = raw.prepare(sql).run(...params as SqlParams);
      return { changes: result.changes, lastInsertRowId: Number(result.lastInsertRowid) };
    },
    async withTransactionAsync(task: () => Promise<void>) {
      raw.exec('BEGIN');
      try {
        await task();
        raw.exec('COMMIT');
      } catch (error) {
        raw.exec('ROLLBACK');
        throw error;
      }
    },
  } as unknown as SQLiteDatabase;
  jest.mocked(getDatabase).mockResolvedValue(db);
  jest.mocked(syncSharedChanges).mockResolvedValue({} as never);
  jest.mocked(syncPersonalChanges).mockResolvedValue({} as never);
});

afterEach(() => {
  raw.close();
  jest.useRealTimers();
});

function closed() {
  return raw.prepare("SELECT is_closed FROM months WHERE month_key = '2026-09'").get()?.is_closed;
}

it('makes the cached dashboard ready without sync or automatic financial writes', async () => {
  await open();
  await waitFor(() => expect(data.ready).toBe(true));
  expect(data.currentDashboard?.monthKey).toBe('2026-09');
  expect(closed()).toBe(0);
  expect(syncPersonalChanges).not.toHaveBeenCalled();
  expect(syncSharedChanges).not.toHaveBeenCalled();
  await act(async () => { await data.refresh(); });
  expect(closed()).toBe(0);
});

it('does not start background sync before the account is verified', async () => {
  await open(false);
  await waitFor(() => expect(data.ready).toBe(true));
  await act(async () => { await data.syncHostedAndRefresh(); });
  expect(syncSharedChanges).not.toHaveBeenCalled();
  expect(syncPersonalChanges).not.toHaveBeenCalled();
  expect(closed()).toBe(0);
});

it('waits for both sync phases and uses refreshed figures when automatically closing', async () => {
  let finish!: () => void;
  jest.mocked(syncPersonalChanges).mockImplementationOnce(async () => {
    await new Promise<void>((resolve) => { finish = resolve; });
    raw.exec("UPDATE months SET allowance_cents = 75000 WHERE month_key = '2026-09'");
    return {} as never;
  });
  await open();
  await waitFor(() => expect(data.ready).toBe(true));
  let pending!: Promise<void>;
  await act(async () => {
    pending = data.syncHostedAndRefresh();
    await Promise.resolve();
  });
  expect(closed()).toBe(0);
  expect(data.ready).toBe(true);
  await act(async () => { finish(); await pending; });
  expect(closed()).toBe(1);
  expect(raw.prepare('SELECT amount_cents FROM reserve_transfers').get()?.amount_cents).toBe(75000);
  expect(jest.mocked(syncPersonalChanges).mock.invocationCallOrder[0])
    .toBeGreaterThan(jest.mocked(syncSharedChanges).mock.invocationCallOrder[0]);
});

it.each(['failure', 'skipped'] as const)('keeps financial history untouched after %s sync and retries safely', async (outcome) => {
  if (outcome === 'failure') {
    jest.mocked(syncPersonalChanges).mockRejectedValueOnce(new Error('offline'));
  } else {
    jest.mocked(syncPersonalChanges).mockResolvedValueOnce(null);
  }
  await open();
  await waitFor(() => expect(data.ready).toBe(true));
  await act(async () => {
    await data.syncHostedAndRefresh().catch(() => undefined);
    await data.refresh();
  });
  expect(closed()).toBe(0);
  expect(data.currentDashboard?.monthKey).toBe('2026-09');
  await act(async () => { await data.syncHostedAndRefresh(); });
  expect(closed()).toBe(1);
});

it('coalesces overlapping startup, realtime and polling sync requests', async () => {
  let finish!: () => void;
  jest.mocked(syncSharedChanges).mockImplementationOnce(() => new Promise((resolve) => {
    finish = () => resolve({} as never);
  }));
  await open();
  await waitFor(() => expect(data.ready).toBe(true));
  await act(async () => {
    const first = data.syncHostedAndRefresh();
    const second = data.syncHostedAndRefresh();
    finish();
    await Promise.all([first, second]);
  });
  expect(syncSharedChanges).toHaveBeenCalledTimes(1);
  expect(syncPersonalChanges).toHaveBeenCalledTimes(1);
});
