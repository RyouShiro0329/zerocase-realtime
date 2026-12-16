// 背景音樂（T-028，主人 2026-12-13）：照文字版。平常循環播探索曲（文字版的 bgm，〈Evil〉）；
// 只有 Boss（梟首、巨噬者）在追你的時候換成 Kevin MacLeod〈Hitman〉一般段（文字版的 bgm_hitman_battle，不用激戰段），
// Boss 倒下或甩掉之後等 4 秒，淡回探索曲。設定裡可以關。分頁切到背景時暫停。
const SRC = { explore: 'assets/sfx/bgm_explore.mp3', boss: 'assets/sfx/bgm_boss.mp3' };
const VOL = { explore: .45, boss: .35 }, FADE = .9, HOLD = 4;
export const MUSIC = { on: true, allowed: false, mode: 'explore', bossT: 0 };
let T = null;
function tracks() {
  if (T) return T;
  T = {};
  for (const [k, u] of Object.entries(SRC)) { const a = new Audio(u); a.loop = true; a.preload = 'auto'; a.volume = 0; T[k] = a; }
  return T;
}
// 第一次按「單人開始」或房主開始時呼叫（瀏覽器要求先有手指或滑鼠操作才能播聲音）
export function musicStart() { MUSIC.allowed = true; tracks(); musicTick(0, false); }
export function setMusic(on) { MUSIC.on = on; musicTick(0, false); }
// 每張畫面呼叫；dt 用真實時間（背包、設定開著時也要淡入淡出）；boss：有 Boss 在追你
export function musicTick(dt, boss) {
  if (!T) return;
  // 關掉背包、設定、卡片（含「取消」）時 main.js 把 last 設成 performance.now()，下一張畫面的時間可能比它早，dt 變成負的：
  // 原本負的 dt 會讓 bossT 變大、切成 Boss 戰鬥曲並一下子開到最大聲再淡掉，就是關閉後多出來的那段聲音（主人 2026-12-17）。負的就當這張畫面沒過時間、音量不動
  const neg = !(dt >= 0); if (neg) dt = 0;
  if (boss) MUSIC.bossT = HOLD; else MUSIC.bossT = Math.max(0, MUSIC.bossT - dt);
  const mode = MUSIC.bossT > 0 ? 'boss' : 'explore', live = MUSIC.allowed && MUSIC.on && !document.hidden;
  if (mode !== MUSIC.mode) { MUSIC.mode = mode; if (mode === 'boss') try { T.boss.currentTime = 0; } catch (e) { } }
  for (const [k, a] of Object.entries(T)) {
    const want = live && k === mode ? VOL[k] : 0;
    if (!live) { a.volume = 0; if (!a.paused) a.pause(); continue; }
    const step = neg ? 0 : dt > 0 ? dt / FADE * VOL[k] : 1;
    a.volume = Math.max(0, Math.min(1, a.volume < want ? Math.min(want, a.volume + step) : Math.max(want, a.volume - step)));
    if (want > 0 && a.paused) { const p = a.play(); if (p && p.catch) p.catch(() => { }); }
    else if (want === 0 && a.volume === 0 && !a.paused) a.pause();
  }
}
// 分頁切到背景時瀏覽器不再畫畫面（musicTick 不會被呼叫），要自己聽事件把音樂停掉；回來時下一張畫面會接著播
document.addEventListener('visibilitychange', () => { if (document.hidden && T) for (const a of Object.values(T)) { a.volume = 0; if (!a.paused) a.pause(); } });
window.addEventListener?.('pagehide', () => { if (T) for (const a of Object.values(T)) { a.volume = 0; if (!a.paused) a.pause(); } });
export const musicState = () => ({ on: MUSIC.on, mode: MUSIC.mode, playing: T ? Object.entries(T).filter(([, a]) => !a.paused).map(([k]) => k) : [] });
