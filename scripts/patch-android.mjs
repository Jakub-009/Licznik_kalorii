// Dostosowuje wygenerowany projekt Androida (folder android/):
//  - numer i nazwa wersji (z package.json i numeru budowania),
//  - podpis wydania kluczem z sekretów GitHuba,
//  - ikona aplikacji (wektor) i ikonka powiadomień,
//  - uprawnienia: aparat (skaner kodów) i zapis kopii w Dokumentach (Android 10 i starsze),
//  - widżety na ekranie głównym (pliki z android-extra/, wpisy w manifeście, most w MainActivity).
// Można uruchamiać wiele razy – zmiany nie dublują się.
import {cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';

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
// Widżety: klasy Javy i zasoby z android-extra/ (nazwy kw_*, Kalorio*Widget* – nie nadpisują plików Capacitora).
if (!existsSync('android-extra')) throw new Error('Brak folderu android-extra/ (widżety).');
cpSync('android-extra/java', 'android/app/src/main/java', {recursive:true});
cpSync('android-extra/res', 'android/app/src/main/res', {recursive:true});
// Pliki z wersji 1.4 i 1.5, których już nie używamy – pomijane, nawet jeśli zostały w repozytorium.
for (const old of ['kw_pill_dark', 'kw_pill_lime', 'kw_water_progress', 'kw_ring_preview', 'kw_ring_drop', 'kw_text_drop']) {
  rmSync(`android/app/src/main/res/drawable/${old}.xml`, {force:true});
}
// Układy dla trybu ciemnego: te same, tylko obrazy trafiają do kw_ring_night i kw_text_night (KalorioWidgets.java rysuje oba).
mkdirSync('android/app/src/main/res/layout-night', {recursive:true});
for (const name of ['kalorio_widget_large', 'kalorio_widget_small']) {
  const day = readFileSync(`android-extra/res/layout/${name}.xml`, 'utf8');
  for (const id of ['kw_ring_day', 'kw_text_day']) if (!day.includes(`@+id/${id}"`)) throw new Error(`Brak ${id} w ${name}.xml.`);
  writeFileSync(`android/app/src/main/res/layout-night/${name}.xml`, day.replace(/@\+id\/kw_(ring|text)_day/g, '@+id/kw_$1_night'));
}
const receivers = `
        <receiver android:name=".KalorioWidgetLarge" android:exported="true" android:label="@string/kw_large_label">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
                <action android:name="android.intent.action.TIME_SET" />
                <action android:name="android.intent.action.TIMEZONE_CHANGED" />
            </intent-filter>
            <meta-data android:name="android.appwidget.provider" android:resource="@xml/kw_widget_large" />
        </receiver>
        <receiver android:name=".KalorioWidgetSmall" android:exported="true" android:label="@string/kw_small_label">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
            </intent-filter>
            <meta-data android:name="android.appwidget.provider" android:resource="@xml/kw_widget_small" />
        </receiver>
`;
if (!m.includes('KalorioWidgetLarge')) m = m.replace(/(\n\s*<\/application>)/, receivers.trimEnd() + '$1');
if (!m.includes('KalorioWidgetSmall')) throw new Error('Nie udało się dopisać widżetów do AndroidManifest.xml.');
writeFileSync(manifestPath, m);

// Most aplikacja → widżet: wtyczka KalorioWidget musi być zarejestrowana przed super.onCreate.
const activityPath = 'android/app/src/main/java/pl/jakub009/kalorio/MainActivity.java';
if (!existsSync(activityPath)) throw new Error('Brak MainActivity.java – sprawdź appId w capacitor.config.json.');
let activity = readFileSync(activityPath, 'utf8');
if (!activity.includes('registerPlugin(KalorioWidgetPlugin.class)')) {
  if (/super\.onCreate\(savedInstanceState\);/.test(activity)) {
    activity = activity.replace(/(\n(\s*)super\.onCreate\(savedInstanceState\);)/, '\n$2registerPlugin(KalorioWidgetPlugin.class);$1');
  } else {
    activity = activity.replace(/public class MainActivity extends BridgeActivity \{\s*\}/, `public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(android.os.Bundle savedInstanceState) {
        registerPlugin(KalorioWidgetPlugin.class);
        super.onCreate(savedInstanceState);
    }
}`);
  }
}
if (!activity.includes('registerPlugin(KalorioWidgetPlugin.class)')) throw new Error('Nie udało się dopisać widżetu do MainActivity.java.');
writeFileSync(activityPath, activity);

console.log(`Android: wersja ${versionName} (${versionCode}), podpis, ikony, uprawnienia i widżety gotowe.`);
