import { requireNativeModule } from 'expo';
import * as IntentLauncher from 'expo-intent-launcher';
import type { ReleaseInfo } from './update-service';
import { selectApkName } from '../utils/apk-name';

export async function installUpdate(release: ReleaseInfo): Promise<void> {
  const downloader = requireNativeModule<{
    supportedAbis?: string[];
    downloadApk(url: string, version: string): Promise<string>;
  }>('CoconutUpdate');
  const name = selectApkName('Coconut', release.version,
    release.assets?.map((asset) => asset.name) ?? [], downloader.supportedAbis);
  const apk = release.assets?.find((asset) => asset.name === name);
  if (!apk) {
    throw new Error('No APK is attached to this GitHub release.');
  }
  const contentUri = await downloader.downloadApk(apk.url, release.version);
  await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
    data: contentUri,
    type: 'application/vnd.android.package-archive',
    flags: 1,
  });
}
