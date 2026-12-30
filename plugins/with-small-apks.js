const { withAppBuildGradle, withGradleProperties } = require('expo/config-plugins');

const properties = {
  'android.enableMinifyInReleaseBuilds': 'true',
  'android.enableShrinkResourcesInReleaseBuilds': 'true',
  'expo.useLegacyPackaging': 'true',
};

const splits = `
// seedworks-apk-splits: opt in for distribution, leaving normal debug builds unchanged.
android {
    splits {
        abi {
            enable (findProperty('seedworks.splitApks') == 'true')
            reset()
            include 'armeabi-v7a', 'arm64-v8a', 'x86', 'x86_64'
            universalApk true
        }
    }
}
`;

module.exports = function withSmallApks(config) {
  config = withGradleProperties(config, (mod) => {
    for (const [key, value] of Object.entries(properties)) {
      mod.modResults = mod.modResults.filter((item) => item.key !== key);
      mod.modResults.push({ type: 'property', key, value });
    }
    return mod;
  });
  return withAppBuildGradle(config, (mod) => {
    if (mod.modResults.language !== 'groovy') throw new Error('APK splits require Groovy Gradle');
    if (!mod.modResults.contents.includes('// seedworks-apk-splits:')) {
      mod.modResults.contents += splits;
    }
    return mod;
  });
};
