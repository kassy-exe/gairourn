// `npx cap add android` / `cap sync` の後に生成プロジェクトへ当てるパッチ。
// 生成物（android/android/）はリポジトリに入れず、CIで毎回生成+パッチする。
// 内容:
//  1. AndroidManifest: VIBRATE権限（navigator.vibrate用）+
//     カスタムスキーム com.kassy.subriginal の intent-filter（OAuth復帰）
//  2. SubSecureStorage プラグイン（Keystore AES-256-GCM）を注入し
//     MainActivity に登録
//  3. versionCode/versionName、ランチャーアイコン差し替え
// どれか1つでも当たらなければ即失敗させる（黙って壊れたAPKを出さない）。
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const here = dirname(fileURLToPath(import.meta.url));
const androidRoot = join(here, '..');
const repo = join(androidRoot, '..');
const proj = join(androidRoot, 'android');
const appMain = join(proj, 'app', 'src', 'main');
function fail(msg) { console.error('patch-android: ' + msg); process.exit(1); }
if (!existsSync(join(appMain, 'AndroidManifest.xml'))) fail('generated android project not found (run cap add android first)');

// ---- 1. AndroidManifest ----
const manifestPath = join(appMain, 'AndroidManifest.xml');
let manifest = readFileSync(manifestPath, 'utf8');
if (!manifest.includes('android.permission.VIBRATE')) {
  if (!manifest.includes('<application')) fail('manifest: <application not found');
  manifest = manifest.replace('<application',
    '<uses-permission android:name="android.permission.VIBRATE" />\n\n    <application');
}
if (!manifest.includes('com.kassy.subriginal')) {
  const intentFilter = [
    '            <intent-filter>',
    '                <action android:name="android.intent.action.VIEW" />',
    '                <category android:name="android.intent.category.DEFAULT" />',
    '                <category android:name="android.intent.category.BROWSABLE" />',
    '                <data android:scheme="com.kassy.subriginal" />',
    '            </intent-filter>'
  ].join('\n');
  // MainActivity の既存 intent-filter（LAUNCHER）の直後に足す
  const m = manifest.match(/<activity[^>]*MainActivity[\s\S]*?<\/intent-filter>/);
  if (!m) fail('manifest: MainActivity intent-filter not found');
  manifest = manifest.replace(m[0], m[0] + '\n' + intentFilter);
}
writeFileSync(manifestPath, manifest);
console.log('manifest patched');

// ---- 2. SubSecureStorage プラグイン ----
const javaDir = join(appMain, 'java', 'com', 'kassy', 'subriginal');
mkdirSync(javaDir, { recursive: true });
writeFileSync(join(javaDir, 'SubSecureStoragePlugin.java'), `package com.kassy.subriginal;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.nio.charset.StandardCharsets;
import java.security.KeyStore;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * セッション保存用プラグイン。
 * Android Keystore の AES-256-GCM 鍵で暗号化し、暗号文（IV+本文をBase64）
 * だけを SharedPreferences に置く。平文は保存しない。
 * 鍵は端末外に出ないため、バックアップ復元先では復号できず再ログインになる。
 */
@CapacitorPlugin(name = "SubSecureStorage")
public class SubSecureStoragePlugin extends Plugin {
    private static final String PREFS = "subriginal_secure";
    private static final String KEY_ALIAS = "subriginal_session_key";
    private static final int GCM_TAG_BITS = 128;
    private static final int IV_BYTES = 12;

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private SecretKey secretKey() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (ks.containsAlias(KEY_ALIAS)) {
            return ((KeyStore.SecretKeyEntry) ks.getEntry(KEY_ALIAS, null)).getSecretKey();
        }
        KeyGenerator gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        gen.init(new KeyGenParameterSpec.Builder(
                KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build());
        return gen.generateKey();
    }

    @PluginMethod
    public void set(PluginCall call) {
        String key = call.getString("key");
        String value = call.getString("value");
        if (key == null || value == null) {
            call.reject("key and value are required");
            return;
        }
        try {
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, secretKey());
            byte[] iv = cipher.getIV();
            byte[] body = cipher.doFinal(value.getBytes(StandardCharsets.UTF_8));
            byte[] packed = new byte[iv.length + body.length];
            System.arraycopy(iv, 0, packed, 0, iv.length);
            System.arraycopy(body, 0, packed, iv.length, body.length);
            prefs().edit().putString(key, Base64.encodeToString(packed, Base64.NO_WRAP)).apply();
            call.resolve();
        } catch (Exception e) {
            call.reject("secure storage set failed", e);
        }
    }

    @PluginMethod
    public void get(PluginCall call) {
        String key = call.getString("key");
        if (key == null) {
            call.reject("key is required");
            return;
        }
        String stored = prefs().getString(key, null);
        JSObject result = new JSObject();
        if (stored == null) {
            result.put("value", JSObject.NULL);
            call.resolve(result);
            return;
        }
        try {
            byte[] packed = Base64.decode(stored, Base64.NO_WRAP);
            byte[] iv = new byte[IV_BYTES];
            System.arraycopy(packed, 0, iv, 0, IV_BYTES);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, secretKey(), new GCMParameterSpec(GCM_TAG_BITS, iv));
            byte[] plain = cipher.doFinal(packed, IV_BYTES, packed.length - IV_BYTES);
            result.put("value", new String(plain, StandardCharsets.UTF_8));
            call.resolve(result);
        } catch (Exception e) {
            // 復号不可（鍵消失・バックアップ復元等）は「無い」扱いにして再ログインへ
            result.put("value", JSObject.NULL);
            call.resolve(result);
        }
    }

    @PluginMethod
    public void remove(PluginCall call) {
        String key = call.getString("key");
        if (key == null) {
            call.reject("key is required");
            return;
        }
        prefs().edit().remove(key).apply();
        call.resolve();
    }
}
`);

// MainActivity に登録（生成物の形に依存しないよう全文を書き直す）
const mainActivityPath = join(javaDir, 'MainActivity.java');
if (!existsSync(mainActivityPath)) fail('MainActivity.java not found at ' + mainActivityPath);
writeFileSync(mainActivityPath, `package com.kassy.subriginal;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SubSecureStoragePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
`);
console.log('SubSecureStorage plugin injected');

// ---- 3. バージョン + アイコン ----
const gradlePath = join(proj, 'app', 'build.gradle');
let gradle = readFileSync(gradlePath, 'utf8');
gradle = gradle
  .replace(/versionCode\s+\d+/, 'versionCode 350')
  .replace(/versionName\s+"[^"]*"/, 'versionName "3.5.0"');
if (!gradle.includes('versionCode 350') || !gradle.includes('versionName "3.5.0"')) {
  fail('build.gradle version patch did not apply');
}
writeFileSync(gradlePath, gradle);

const icon = Buffer.from(readFileSync(join(repo, 'assets', 'icon-512.png.b64'), 'utf8'), 'base64');
const resDir = join(appMain, 'res');
let replaced = 0;
for (const entry of readdirSync(resDir)) {
  if (!entry.startsWith('mipmap')) continue;
  for (const name of ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png']) {
    const p = join(resDir, entry, name);
    if (existsSync(p)) { writeFileSync(p, icon); replaced++; }
  }
}
console.log('launcher icons replaced:', replaced);
console.log('patch-android done');
