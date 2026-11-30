import { act, render } from '@testing-library/react-native';
import { HostedWebSync } from '../../src/components/hosted-web-sync.web';
import { useAppData } from '../../src/data/DataProvider';

jest.mock('../../src/config/hosted-web', () => ({ HOSTED_WEB: true }));
jest.mock('../../src/data/DataProvider', () => ({ useAppData: jest.fn() }));

const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
const sync = jest.fn();
let browser: { addEventListener: jest.Mock; removeEventListener: jest.Mock };
let page: { visibilityState: string; addEventListener: jest.Mock; removeEventListener: jest.Mock };
let network: { onLine: boolean };

function setData(ready: boolean) {
  jest.mocked(useAppData).mockReturnValue({
    ready, syncHostedAndRefresh: sync,
  } as unknown as ReturnType<typeof useAppData>);
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  sync.mockResolvedValue(undefined);
  browser = { addEventListener: jest.fn(), removeEventListener: jest.fn() };
  page = { visibilityState: 'visible', addEventListener: jest.fn(), removeEventListener: jest.fn() };
  network = { onLine: true };
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {
    ...browser, setInterval, clearInterval: jest.fn(clearInterval),
  } });
  Object.defineProperty(globalThis, 'document', { configurable: true, value: page });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: network });
  setData(true);
});

afterEach(() => {
  jest.useRealTimers();
  for (const [name, descriptor] of [
    ['window', originalWindow], ['document', originalDocument], ['navigator', originalNavigator],
  ] as const) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else Reflect.deleteProperty(globalThis, name);
  }
});

it('starts background refresh as soon as the cached dashboard is ready', async () => {
  setData(false);
  const view = await render(<HostedWebSync />);
  expect(sync).not.toHaveBeenCalled();
  setData(true);
  await view.rerender(<HostedWebSync />);
  expect(sync).toHaveBeenCalledTimes(1);
  await act(async () => { await jest.advanceTimersByTimeAsync(20_000); });
  expect(sync).toHaveBeenCalledTimes(2);
  await view.unmount();
  expect(window.clearInterval).toHaveBeenCalledTimes(1);
  await act(async () => { await jest.advanceTimersByTimeAsync(20_000); });
  expect(sync).toHaveBeenCalledTimes(2);
  expect(browser.removeEventListener).toHaveBeenCalledWith('focus', expect.any(Function));
});

it('skips hidden and offline refreshes and resumes on reconnect', async () => {
  network.onLine = false;
  await render(<HostedWebSync />);
  expect(sync).not.toHaveBeenCalled();
  const reconnect = browser.addEventListener.mock.calls.find(([name]) => name === 'online')![1] as () => void;
  page.visibilityState = 'hidden';
  network.onLine = true;
  await act(async () => { reconnect(); });
  expect(sync).not.toHaveBeenCalled();
  page.visibilityState = 'visible';
  await act(async () => { reconnect(); });
  expect(sync).toHaveBeenCalledTimes(1);
});

it('does not overlap a slow startup refresh with polling', async () => {
  let finish!: () => void;
  sync.mockImplementationOnce(() => new Promise<void>((resolve) => { finish = resolve; }));
  await render(<HostedWebSync />);
  await act(async () => { await jest.advanceTimersByTimeAsync(60_000); });
  expect(sync).toHaveBeenCalledTimes(1);
  await act(async () => { finish(); });
  await act(async () => { await jest.advanceTimersByTimeAsync(20_000); });
  expect(sync).toHaveBeenCalledTimes(2);
});
