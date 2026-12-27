// Uses the app the way a person does, on a real Android, and reports what happens.
import { execSync, execFileSync, spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const sh = (c) => { try { return execSync(c, { encoding: 'utf8', maxBuffer: 1e8, timeout: 90000, stdio: ['ignore', 'pipe', 'pipe'] }).trim(); } catch (e) { return `! ${String(e.stderr || e.message).slice(0, 160)}`; } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), log = (...a) => console.log('LOG', ...a), APP = 'app.vortx';
mkdirSync('shots', { recursive: true });
const shot = (n) => { try { writeFileSync(`shots/${n}.png`, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1e8, timeout: 60000 })); } catch (e) { log('no picture', n, e.message.slice(0, 80)); } };
let js = async () => undefined;
async function link() {
  const pid = sh(`adb shell pidof ${APP}`).split(' ')[0]; sh(`adb forward tcp:9222 localabstract:webview_devtools_remote_${pid}`);
  const page = (await (await fetch('http://127.0.0.1:9222/json')).json()).find((p) => p.type === 'page'), ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r, no) => { ws.onopen = r; ws.onerror = no; });
  let n = 0; const waiting = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); waiting.get(d.id)?.(d.result); };
  js = (expression) => Promise.race([wait(30000).then(() => 'no answer'), new Promise((r) => { const id = ++n; waiting.set(id, (x) => r(x?.exceptionDetails ? 'ERR ' + (x.exceptionDetails.exception?.description || x.exceptionDetails.text).slice(0, 200) : x?.result?.value)); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, returnByValue: true, awaitPromise: true } })); })]);
}
const box = async (q) => { const v = await js(`(()=>{const e=document.querySelector(${JSON.stringify(q)});if(!e)return '';const r=e.getBoundingClientRect(),k=devicePixelRatio;return JSON.stringify([r.x*k,r.y*k,r.width*k,r.height*k])})()`); return v && v[0] === '[' ? JSON.parse(v) : null; };
const tap = async (q, fx = .5, fy = .5) => { const b = await box(q); if (!b) { log('not there:', q); return; } sh(`adb shell input tap ${Math.round(b[0] + b[2] * fx)} ${Math.round(b[1] + b[3] * fy)}`); };
const media = () => { const d = sh('adb shell dumpsys media_session'), i = d.indexOf(`package=${APP}`), s = i < 0 ? d : d.slice(i, i + 2500); return (/state=PlaybackState \{state=([^,]+), position=(\d+)/.exec(s) || []).slice(1).join(' at ') + ' | ' + (/description=([^\n]+)/.exec(s) || [])[1]; };

sh('adb shell settings put global hide_error_dialogs 1'); sh('adb logcat -c');
sh('adb shell wm size 720x1560'); sh('adb shell wm density 293'); // the same page on fewer pixels, because this machine has no graphics card
log('cores', sh('adb shell nproc'), sh('adb shell getprop ro.build.version.release'));
// A finger, step by step: a slow machine turns a quick swipe into a tap.
const finger = (...at) => { at.forEach(([x, y], i) => sh(`adb shell input motionevent ${i ? 'MOVE' : 'DOWN'} ${Math.round(x)} ${Math.round(y)}`)); return () => { const [x, y] = at.at(-1); sh(`adb shell input motionevent UP ${Math.round(x)} ${Math.round(y)}`); }; };
const steps = (x0, y0, x1, y1, n = 6) => Array.from({ length: n + 1 }, (_, i) => [x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n]);
const until = async (q, want, max = 20) => { for (let i = 0; i < max; i++) { if (await js(q) === want) return true; await wait(500); } log('never:', q); return false; };
const frames = (setup) => js(`(async()=>{${setup};await new Promise(r=>setTimeout(r,900));const v=[...document.querySelectorAll('.view')].find(e=>!e.hidden),f=[];let y=0;await new Promise(done=>{const s=performance.now(),t=(n)=>{f.push(n);y+=14;v.scrollTop=y%500;n-s<5000?requestAnimationFrame(t):done()};requestAnimationFrame(t)});v.scrollTop=0;const d=f.slice(1).map((t,i)=>t-f[i]).sort((a,b)=>a-b);return d.length?Math.round(d[d.length>>1])+' ms per frame':'none'})()`);
// Shared storage comes up a little after the emulator says it is ready.
sh('adb push tagged /data/local/tmp/');
for (let i = 0; i < 30; i++) { sh('adb shell "mkdir -p /sdcard/Music/Samples && cp /data/local/tmp/tagged/*.mp3 /sdcard/Music/Samples/"'); if (+sh('adb shell "ls /sdcard/Music/Samples | wc -l"') >= 13) break; await wait(4000); }
log('songs copied', sh('adb shell "ls /sdcard/Music/Samples | wc -l"')); await wait(3000);
log('media scan', sh('adb shell content call --uri content://media --method scan_volume --arg external_primary'));
log('install', sh('adb install -r android/app/build/outputs/apk/debug/app-debug.apk').split('\n').pop());
log('WebView', sh('adb shell dumpsys package com.google.android.webview | grep -m1 versionName'));
log('start', sh(`adb shell am start -W -n ${APP}/.Main`).match(/TotalTime: \d+/)?.[0]); await wait(9000); await link();
log('ready', await js('document.documentElement.dataset.ready'), 'bends', await js('Glass.canBend')); shot('1-hello');
await tap('[data-act=allow]'); await wait(3500); shot('2-question');
{ sh('adb shell uiautomator dump /sdcard/ui.xml'); const m = /text="Allow"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(sh('adb shell cat /sdcard/ui.xml')); if (m) sh(`adb shell input tap ${(+m[1] + +m[3]) >> 1} ${(+m[2] + +m[4]) >> 1}`); else { log('no Allow button'); sh(`adb shell pm grant ${APP} android.permission.READ_MEDIA_AUDIO`); } }
await wait(2500); if (!sh('adb shell dumpsys activity activities | grep -m1 topResumedActivity').includes(APP)) { log('the app was not in front'); sh(`adb shell am start -n ${APP}/.Main`); await wait(2500); } log('allowed', await js('Shell.access()'));
if (await js('document.querySelectorAll("#home .card").length') === 0) await js('window.__shown()');
await wait(6000); log('cards on Home', await js('document.querySelectorAll("#home .card").length'), 'song list', await js('Shell.songs().length'), 'bytes'); shot('3-home');
{ // hold the lens between two tabs, and look at it while it is held
  const b = await box('#hit'), y = b[1] + b[3] / 2, x = (i) => b[0] + b[2] * (i + .5) / 5;
  const up = finger(...steps(x(0), y, x(1.45), y)); await wait(1500); shot('4-lens'); up(); await wait(500);
  const go = finger(...steps(x(0), y, x(2), y, 8)); await wait(600); go(); await until('!document.querySelector("#albums").hidden', true); await wait(1200); shot('5-albums');
}
{ const up = finger(...steps(360, 1150, 360, 600, 8)); up(); await wait(2500); shot('6-folded'); log('folded', await js('document.getElementById("mini").offsetWidth<document.getElementById("hit").offsetWidth')); }
await tap('#albums .card:nth-child(5)'); await until('!document.querySelector("#page").hidden', true); await wait(1800); shot('7-album');
await tap('#page .big'); await wait(3500); log('playing', media()); log('page says', await js('document.getElementById("p-title").textContent+" "+document.getElementById("p-now").textContent+" "+document.getElementById("p-play").getAttribute("aria-label")'));
await tap('#mini', .4); await wait(4000); shot('8-player'); log('player', await js('document.getElementById("player").style.visibility'));
await tap('#p-next'); await wait(2500); log('next', media());
// With the app in the background: jump near the end and see that the next song starts by itself.
await js('document.querySelector("#p-shuffle").click();document.querySelector("#p-repeat").click()'); await wait(1500); log('shuffle and repeat', media());
await js('(()=>{const s=document.getElementById("p-left").textContent.replace(/[^0-9:]/g,"").split(":").reduce((a,b)=>a*60+ +b,0),n=document.getElementById("p-now").textContent.split(":").reduce((a,b)=>a*60+ +b,0);Shell.seek((s+n-8)*1000)})()'); await wait(800); const was = media();
sh('adb shell input keyevent 3'); await wait(1200); sh('adb shell input keyevent 223'); await wait(12000); log('screen off, before:', was); log('screen off, after :', media());
sh('adb shell input keyevent 224'); await wait(800); sh('adb shell wm dismiss-keyguard'); await wait(1500); sh('adb shell cmd statusbar expand-notifications'); await wait(2500); shot('9-notification'); sh('adb shell cmd statusbar collapse'); await wait(1000);
sh(`adb shell am start -n ${APP}/.Main`); await wait(6000); shot('10-back'); log('back in the app', await js('document.getElementById("p-title").textContent+" "+document.getElementById("p-now").textContent'));
sh('adb shell input keyevent 127'); await wait(1200); log('headphone pause', media());
sh('adb shell input keyevent 4'); await wait(3500); log('back button closes the player:', await js('document.getElementById("player").style.visibility')); shot('11-after-back');
await tap('[data-act=more]'); await wait(1200); await tap('[data-do=update]'); await wait(4000); shot('12-settings'); log('update row:', await js('document.querySelector("[data-do=update]")?.textContent')); sh('adb shell input keyevent 4'); await wait(900);
// Where the time goes on this machine, which draws everything without a graphics card.
await js('location.hash="#albums"'); await wait(2500);
log('scrolling with full glass   ', await frames('Glass.light=false'));
log('scrolling with light glass  ', await frames('Glass.light=true'));
log('scrolling with no glass     ', await frames('Glass.light=false;document.querySelectorAll(".glass,#frost,#lens").forEach(e=>e.style.backdropFilter="none")'));
log('and with no dock at all     ', await frames('document.getElementById("dock").style.display=document.getElementById("crown").style.display="none"'));
// The small, finished APK must start too.
sh(`adb shell am force-stop ${APP}`); log('release', sh('adb install -r android/app/build/outputs/apk/release/app-release.apk').split('\n').pop()); log(sh(`adb shell am start -W -n ${APP}/.Main`).match(/TotalTime: \d+/)?.[0]); await wait(15000); shot('13-release'); await wait(8000); shot('14-release-later'); log('alive', sh(`adb shell pidof ${APP}`));
log(sh(`adb logcat -d | grep -E "VORTX|FATAL|at ${APP}|chromium.*(ERROR|CONSOLE)" | tail -25`) || 'no errors'); process.exit(0);
