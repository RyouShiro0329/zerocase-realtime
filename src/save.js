// 存檔與讀檔（T-024 第三個 PR，主人 2026-12-15 選的方案，見 docs/DESIGN.md「存檔與死亡」）
// - 存完整世界：角色（屬性、經驗、生命與傷勢、疲勞、背包、槍的狀態）、時間、站的位置、每一層（敵人位置與死活、門、搜過的點、地上的東西、營火、看過的地方）。
// - 躺下那一刻存（連線：全隊都躺下、開始快轉那一刻），死了刪檔（單人死亡；連線全隊倒下）。
// - 一台裝置一份存檔（localStorage 的 zc-rt-save）。連線時存在房主手機，全隊共用一份：team 裡每個隊友一筆，用裝置編號（devId）認人；
//   這次沒來的隊友那一筆原封不動留著（角色凍結），下次用同一台裝置加入就接回去。
// 這個檔只放資料的整理與檢查，不碰畫面（接線在 main.js 的 saveGame、loadGame），單元測試直接 import。
export const KEY = 'zc-rt-save', DEV_KEY = 'zc-rt-dev', VER = 1;

const ls = () => { try { return globalThis.localStorage || null; } catch (e) { return null; } };
// 裝置編號：連線時認出「上次的那個隊友」。測試用的 ?net=bc 是同一個瀏覽器的幾個分頁互連，共用 localStorage，所以改存在各分頁自己的 sessionStorage
const testNet = () => { try { return /[?&]net=bc\b/.test(globalThis.location?.search || ''); } catch (e) { return false; } };
let DEV = '';
export function devId() {
  if (DEV) return DEV;
  let st = null; try { st = testNet() ? globalThis.sessionStorage : ls(); } catch (e) { }
  try { DEV = st?.getItem(DEV_KEY) || ''; } catch (e) { }
  if (!/^[a-z0-9]{8,24}$/.test(DEV)) { DEV = 'd' + Math.random().toString(36).slice(2, 12).padEnd(10, '0'); try { st?.setItem(DEV_KEY, DEV); } catch (e) { } }
  return DEV;
}

const num = v => typeof v === 'number' && isFinite(v);
// 角色那一筆夠不夠完整
export function validChar(c) {
  return !!c && typeof c === 'object' && c.attr && typeof c.attr === 'object' && num(c.hp) && num(c.fat) && c.xp && num(c.xp.xp) && num(c.xp.spent) && c.inv && Array.isArray(c.inv.items);
}
// 整份存檔夠不夠完整（版本不同、缺欄位都當成沒有存檔，不會讀到一半壞掉）
export function valid(s) {
  if (!s || typeof s !== 'object' || s.v !== VER || !num(s.t) || typeof s.f !== 'string' || !s.fl || typeof s.fl !== 'object' || !s.team || typeof s.team !== 'object') return false;
  const me = s.team[s.host]; return !!me && num(me.x) && num(me.z) && validChar(me.ch);
}
export function read() { let s = null; try { s = JSON.parse(ls()?.getItem(KEY) || 'null'); } catch (e) { return null; } return valid(s) ? s : null; }
export const has = () => !!read();
export function write(s) { try { ls().setItem(KEY, JSON.stringify(s)); return true; } catch (e) { return false; } }   // 瀏覽器擋住儲存、空間滿了：回傳 false，遊戲照玩
export function remove() { try { ls()?.removeItem(KEY); } catch (e) { } }

// 背包：東西、手上的武器、每把槍的彈匣、狀態、卡彈、改裝（熱度不存：睡一覺早就涼了）
const clone = o => JSON.parse(JSON.stringify(o ?? null));
export function packInv(INV) {
  return { items: INV.items.map(it => ({ ...it })), firearm: INV.firearm, melee: INV.melee, hand: INV.hand, mags: clone(INV.mags) || {}, cond: clone(INV.cond) || {}, jam: clone(INV.jam) || {}, mods: clone(INV.mods) || {} };
}
// 讀回背包；known(id) 回傳這個道具還在不在（改版拿掉的道具直接略過，不會整個壞掉）
export function unpackInv(INV, o, known = () => true) {
  INV.items.length = 0; for (const it of o.items || []) if (it && known(it.id) && it.n > 0) INV.items.push({ ...it });
  for (const k of ['mags', 'cond', 'jam', 'mods']) { for (const id of Object.keys(INV[k])) delete INV[k][id]; for (const [id, v] of Object.entries(o[k] || {})) if (known(id)) INV[k][id] = clone(v); }
  for (const id of Object.keys(INV.heat)) delete INV.heat[id];
  INV.firearm = o.firearm && known(o.firearm) ? o.firearm : null; INV.melee = o.melee && (o.melee === 'fists' || known(o.melee)) ? o.melee : 'fists';
  INV.hand = o.hand === 'gun' && INV.firearm ? 'gun' : 'melee';
}

// 看過的地方（迷霧）：0／1 很長一串，存成「值,長度」交錯的數字，省空間
export function rle(a) { const o = []; let v = a[0] ? 1 : 0, n = 0; for (let i = 0; i < a.length; i++) { const x = a[i] ? 1 : 0; if (x === v) n++; else { o.push(n); v = x; n = 1; } } o.push(n); return (a[0] ? 1 : 0) + ':' + o.join(','); }
export function unrle(s, len) {
  if (typeof s !== 'string') return null; const [h, b] = s.split(':'); if (!b) return null; const out = new Uint8Array(len); let v = +h ? 1 : 0, i = 0;
  for (const t of b.split(',')) { const n = +t; if (!(n >= 0) || i + n > len) return null; if (v) out.fill(1, i, i + n); i += n; v ^= 1; }
  return i === len ? out : null;
}

// 合併隊伍：上一份存檔的每一筆先留著（這次沒來的隊友＝凍結），這次在場的人用最新的蓋過去
export function mergeTeam(prev, live) { const t = {}; for (const [k, v] of Object.entries(prev || {})) t[k] = v; for (const [k, v] of Object.entries(live || {})) if (v) t[k] = v; return t; }
// 讀檔時，這個裝置編號有沒有凍結中的角色；taken：這一局已經被認領的編號（同一個角色不能兩個人用）
export function claim(s, dev, taken) { if (!s || !dev || dev === s.host || taken?.has(dev)) return null; const e = s.team?.[dev]; return e && validChar(e.ch) ? e : null; }

// 主頁「繼續」那一行字：第幾天幾點、在哪裡、誰（連線的存檔另外寫幾個人）
export function summary(s, floorName, clock) {
  const me = s.team[s.host], n = Object.keys(s.team).length;
  return `第 ${clock.day} 天 ${clock.hhmm}・${floorName}・${me.name || '倖存者'}${n > 1 ? `（連線 ${n} 人）` : ''}`;
}
