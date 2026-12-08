// Dostosowuje wygenerowany projekt Androida (folder android/):
//  - numer i nazwa wersji (z package.json i numeru budowania),
//  - podpis wydania kluczem z sekretów GitHuba,
//  - ikona aplikacji (wektor) i ikonka powiadomień,
//  - uprawnienia: aparat (skaner kodów) i zapis kopii w Dokumentach (Android 10 i starsze).
// Można uruchamiać wiele razy – zmiany nie dublują się.
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const versionName = pkg.version;
const versionCode = parseInt(process.env.VERSION_CODE || process.env.GITHUB_RUN_NUMBER || '1', 10);

const gradlePath = 'android/app/build.gradle';
if (!existsSync(gradlePath)) throw new Error('Brak android/app/build.gradle – najpierw „npx cap add android”.');
let g = readFileSync(gradlePath, 'utf8');
g = g.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
g = g.replace(/versionName\s+"[^"]*"/, `versionName "${versionName}"`);
g = g.replace(/minifyEnabled\s+true/, 'minifyEnabled false');
if (!g.includes('signingConfigs {')) {
  g = g.replace(/(\n\s*buildTypes\s*\{)/, `
    signingConfigs {
        release {
            if (System.getenv("KEYSTORE_PATH")) {
                storeFile = file(System.getenv("KEYSTORE_PATH"))
                storePassword = System.getenv("KEYSTORE_PASSWORD")
                keyAlias = System.getenv("KEY_ALIAS")
                keyPassword = System.getenv("KEY_PASSWORD")
            }
        }
    }$1`);
  g = g.replace(/(release\s*\{\s*\n)(\s*minifyEnabled)/, `$1            if (System.getenv("KEYSTORE_PATH")) {
                signingConfig = signingConfigs.release
            }
$2`);
}
if (!g.includes('signingConfig = signingConfigs.release')) throw new Error('Nie udało się dodać podpisu do build.gradle.');
writeFileSync(gradlePath, g);

const drawable = 'android/app/src/main/res/drawable';
mkdirSync(drawable, {recursive:true});

// Ikonka powiadomień: biały łuk postępu (jak na ikonie aplikacji).
writeFileSync(`${drawable}/ic_stat_kalorio.xml`, `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">
    <path android:fillColor="#00000000" android:strokeColor="#FFFFFF" android:strokeWidth="3.2" android:strokeLineCap="round"
        android:pathData="M12,3.5 A8.5,8.5 0 1,1 3.5,12"/>
    <path android:fillColor="#FFFFFF" android:pathData="M6.2,5.2 m-1.7,0 a1.7,1.7 0 1,0 3.4,0 a1.7,1.7 0 1,0 -3.4,0"/>
</vector>
`);

// Ikona aplikacji: ciemne tło, szary pierścień i limonkowy łuk (trzy czwarte), jak pasek „zostało” w aplikacji.
writeFileSync(`${drawable}/ic_kalorio_foreground.xml`, `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">
    <path android:fillColor="#00000000" android:strokeColor="#34342F" android:strokeWidth="8.5"
        android:pathData="M54,32 A22,22 0 1,1 54,76 A22,22 0 1,1 54,32"/>
    <path android:fillColor="#00000000" android:strokeColor="#C6EA4F" android:strokeWidth="8.5" android:strokeLineCap="round"
        android:pathData="M54,32 A22,22 0 1,1 32,54"/>
</vector>
`);
writeFileSync(`${drawable}/ic_kalorio_background.xml`, `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="#141414"/>
</shape>
`);
const adaptive = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/ic_kalorio_background"/>
    <foreground android:drawable="@drawable/ic_kalorio_foreground"/>
</adaptive-icon>
`;
mkdirSync('android/app/src/main/res/mipmap-anydpi-v26', {recursive:true});
writeFileSync('android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml', adaptive);
writeFileSync('android/app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml', adaptive);

// Uprawnienia
const manifestPath = 'android/app/src/main/AndroidManifest.xml';
let m = readFileSync(manifestPath, 'utf8');
const permissions = [
  '<uses-permission android:name="android.permission.CAMERA" />',
  '<uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />',
  '<uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="29" />',
];
for (const line of permissions) {
  const name = line.match(/android:name="([^"]+)"/)[1];
  if (!m.includes(name)) m = m.replace('<uses-permission android:name="android.permission.INTERNET" />', `<uses-permission android:name="android.permission.INTERNET" />\n    ${line}`);
}
if (!m.includes('android.hardware.camera')) {
  m = m.replace('<uses-permission android:name="android.permission.INTERNET" />', `<uses-permission android:name="android.permission.INTERNET" />\n    <uses-feature android:name="android.hardware.camera" android:required="false" />`);
}
if (!m.includes('requestLegacyExternalStorage')) m = m.replace('<application', '<application\n        android:requestLegacyExternalStorage="true"');
if (!m.includes('android.permission.CAMERA') || !m.includes('requestLegacyExternalStorage')) throw new Error('Nie udało się dopisać uprawnień do AndroidManifest.xml.');
writeFileSync(manifestPath, m);

console.log(`Android: wersja ${versionName} (${versionCode}), podpis, ikony i uprawnienia gotowe.`);
