import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useContext } from 'react';
import * as ReactNative from 'react-native';
import { HostedWebGate } from '../../src/components/hosted-web-gate.web';
import { darkTheme, lightTheme } from '../../src/theme';
import { getHostedAccountClient } from '../../src/sync/hosted-account-client';
import { openHostedAccountCache } from '../../src/sync/hosted-bootstrap';
import { BrowserDatabaseError } from '../../src/database/database-access-error';
import { HostedAccountVerifiedContext } from '../../src/sync/hosted-account-context';

jest.mock('../../src/config/hosted-web', () => ({ HOSTED_WEB: true }));
jest.mock('../../src/sync/auth-storage', () => ({ SEEDWORKS_AUTH_STORAGE_KEY: 'test-auth' }));
jest.mock('../../src/sync/hosted-bootstrap', () => ({ openHostedAccountCache: jest.fn() }));
jest.mock('../../src/sync/hosted-account-client', () => ({ getHostedAccountClient: jest.fn() }));
jest.mock('../../src/sync/hosted-oauth.web', () => ({
  completeHostedLogin: jest.fn(), startHostedLogin: jest.fn(), validateOAuthClaims: jest.fn(),
}));

const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getHostedAccountClient).mockReturnValue(null);
});
afterEach(() => {
  jest.restoreAllMocks();
  if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow);
  else Reflect.deleteProperty(globalThis, 'window');
});

it.each(['light', 'dark', 'unspecified'] as const)('pairs the auth-screen background and foreground in %s mode', async (scheme) => {
  jest.spyOn(ReactNative, 'useColorScheme').mockReturnValue(scheme);
  const theme = scheme === 'dark' ? darkTheme : lightTheme;
  await render(<HostedWebGate><ReactNative.Text>Account data</ReactNative.Text></HostedWebGate>);
  expect(ReactNative.StyleSheet.flatten(screen.getByTestId('hosted-web-gate').props.style).backgroundColor)
    .toBe(theme.colors.background);
  for (const text of ['Coconut', 'Checking your Seed account…']) {
    expect(ReactNative.StyleSheet.flatten(screen.getByText(text).props.style).color)
      .toBe(theme.colors.onBackground);
  }
  expect(screen.queryByText('Account data')).toBeNull();
});

function signedInBrowser() {
  const user = { id: '11111111-1111-4111-8111-111111111111' };
  const reload = jest.fn();
  const browser = {
    location: { hostname: 'localhost', reload },
    addEventListener: jest.fn(), removeEventListener: jest.fn(),
    top: null as unknown, self: null as unknown,
  };
  browser.top = browser.self = browser;
  Object.defineProperty(globalThis, 'window', { configurable: true, value: browser });
  jest.mocked(getHostedAccountClient).mockReturnValue({
    auth: {
      getSession: jest.fn().mockResolvedValue({ data: { session: {
        user, access_token: 'test', expires_at: Math.floor(Date.now() / 1000) + 3600,
      } } }),
      getUser: jest.fn().mockResolvedValue({ data: { user } }),
      onAuthStateChange: jest.fn().mockReturnValue({ data: { subscription: { unsubscribe: jest.fn() } } }),
    },
  } as never);
  return reload;
}

it('explains another-tab ownership and retries without asking the user to sign in again', async () => {
  signedInBrowser();
  jest.mocked(openHostedAccountCache)
    .mockRejectedValueOnce(new BrowserDatabaseError('busy', 'Coconut is already open in another tab. Close it and try again.'))
    .mockResolvedValueOnce(undefined);
  await render(<HostedWebGate><ReactNative.Text>Account data</ReactNative.Text></HostedWebGate>);
  await waitFor(() => expect(screen.getByText(/already open in another tab/)).toBeTruthy());
  expect(screen.queryByText('Sign in with SeedWorks')).toBeNull();
  await fireEvent.press(screen.getByText('Try again'));
  await waitFor(() => expect(screen.getByText('Account data')).toBeTruthy());
  expect(openHostedAccountCache).toHaveBeenCalledTimes(2);
});

it('offers reload rather than retrying a damaged SQLite worker', async () => {
  const reload = signedInBrowser();
  jest.mocked(openHostedAccountCache).mockRejectedValueOnce(
    new BrowserDatabaseError('restart', 'Close other tabs and reload.'),
  );
  await render(<HostedWebGate><ReactNative.Text>Account data</ReactNative.Text></HostedWebGate>);
  await waitFor(() => expect(screen.getByText('Reload Coconut')).toBeTruthy());
  expect(screen.queryByText('Try again')).toBeNull();
  expect(screen.queryByText('Sign in with SeedWorks')).toBeNull();
  await fireEvent.press(screen.getByText('Reload Coconut'));
  expect(reload).toHaveBeenCalledTimes(1);
});

function AccountContent() {
  const verified = useContext(HostedAccountVerifiedContext);
  return <ReactNative.Text>{verified ? 'Verified account data' : 'Cached account data'}</ReactNative.Text>;
}

it('shows cached data while server verification is still pending', async () => {
  signedInBrowser();
  let finish!: (value: unknown) => void;
  const client = getHostedAccountClient()!;
  jest.mocked(client.auth.getUser).mockImplementationOnce(() => new Promise((resolve) => {
    finish = resolve;
  }) as never);
  jest.mocked(openHostedAccountCache).mockResolvedValue(undefined);
  await render(<HostedWebGate><AccountContent /></HostedWebGate>);
  await waitFor(() => expect(screen.getByText('Cached account data')).toBeTruthy());
  expect(screen.queryByTestId('hosted-web-gate')).toBeNull();
  await act(async () => {
    finish({ data: { user: { id: '11111111-1111-4111-8111-111111111111' } } });
  });
  expect(screen.getByText('Verified account data')).toBeTruthy();
});

it('keeps cached data usable when account verification has a network failure', async () => {
  signedInBrowser();
  jest.mocked(getHostedAccountClient()!.auth.getUser).mockRejectedValueOnce(new Error('Network unavailable'));
  jest.mocked(openHostedAccountCache).mockResolvedValue(undefined);
  await render(<HostedWebGate><AccountContent /></HostedWebGate>);
  await waitFor(() => expect(screen.getByText('Cached account data')).toBeTruthy());
  expect(screen.queryByTestId('hosted-web-gate')).toBeNull();
});

it('hides cached financial data when server verification rejects the session', async () => {
  signedInBrowser();
  jest.mocked(getHostedAccountClient()!.auth.getUser).mockResolvedValueOnce({
    data: { user: null }, error: { status: 401 },
  } as never);
  jest.mocked(openHostedAccountCache).mockResolvedValue(undefined);
  await render(<HostedWebGate><AccountContent /></HostedWebGate>);
  await waitFor(() => expect(screen.getByText('Sign in with SeedWorks')).toBeTruthy());
  expect(screen.queryByText('Cached account data')).toBeNull();
});

it('never exposes the app while the initial account download is pending', async () => {
  signedInBrowser();
  jest.mocked(openHostedAccountCache).mockImplementationOnce(() => new Promise(() => {}));
  await render(<HostedWebGate><AccountContent /></HostedWebGate>);
  await waitFor(() => expect(screen.getByText('Loading your Coconut data from SeedWorks Cloud…')).toBeTruthy());
  expect(screen.queryByText('Cached account data')).toBeNull();
});

it('refuses the cache if the session switches accounts while it is opening', async () => {
  signedInBrowser();
  const client = getHostedAccountClient()!;
  const initial = await client.auth.getSession();
  jest.mocked(client.auth.getSession)
    .mockResolvedValueOnce(initial)
    .mockResolvedValueOnce({
      data: { session: { ...initial.data.session, user: { id: '22222222-2222-4222-8222-222222222222' } } },
    } as never);
  jest.mocked(openHostedAccountCache).mockResolvedValue(undefined);
  await render(<HostedWebGate><AccountContent /></HostedWebGate>);
  await waitFor(() => expect(screen.getByText(/account changed while Coconut was loading/)).toBeTruthy());
  expect(screen.queryByText('Cached account data')).toBeNull();
});

it('reloads rather than retaining cached data after a sign-out event', async () => {
  const reload = signedInBrowser();
  jest.mocked(openHostedAccountCache).mockResolvedValue(undefined);
  await render(<HostedWebGate><AccountContent /></HostedWebGate>);
  await waitFor(() => expect(screen.getByText('Verified account data')).toBeTruthy());
  const subscribe = jest.mocked(getHostedAccountClient()!.auth.onAuthStateChange);
  const onAuth = subscribe.mock.calls[subscribe.mock.calls.length - 1][0];
  await act(async () => { onAuth('SIGNED_OUT', null); });
  expect(reload).toHaveBeenCalledTimes(1);
});
