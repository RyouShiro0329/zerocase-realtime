// 樣品的遊戲規則（網頁測試場景用）。Godot 那邊的 sim.gd 是同一套規則逐行對照寫的：
// 固定每秒 60 步、同一個亂數種子、同一張碰撞格子圖，所以兩邊的感染者數量與行為一致。
// 距離的單位是遊戲的格子（1 格約 1.9 公尺，跟即時版相同）
export const TICK = 1 / 60, PLAYER_SPEED = 1.7, INF_SPEED = .7, INF_R = .3, REACH = .45, WINDUP = .45, ATTACK_CD = 1.3;
export const FIRE_CD = .12, FIRE_RANGE = 13, FIRE_DMG = 34, HIT_R = .2, INF_HP = 100, DEAD_T = 2.6, RESPAWN_MIN = 4;
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export class Sim {
  constructor(room, grid) {
    this.room = room; this.g = grid; this.rand = rng(20261218);
    this.p = { x: room.spawn[0], z: room.spawn[1], fx: 1, fz: 0, mx: 0, mz: 0, aim: false, fireCd: 0, moving: false, bites: 0 };
    this.inf = []; this.kills = 0; this.shots = 0; this.t = 0; this.events = [];   // events：這一步發生的事（開槍、命中），畫面那邊拿去畫彈道和火光
    this.auto = false; this.wp = 0;
    const r = room.room; this.path = [[r.x0 + 2.2, r.z0 + 1.5], [r.x1 - 2.2, r.z0 + 1.5], [r.x1 - 2.2, r.z1 - 1.5], [r.x0 + 2.2, r.z1 - 1.5]];
  }
  blocked(x, z) { const g = this.g, i = Math.floor((x - g.x0) / g.step), j = Math.floor((z - g.z0) / g.step); return i < 0 || j < 0 || i >= g.w || j >= g.h || g.data[j * g.w + i] === 1; }
  move(u, dx, dz) { if (!this.blocked(u.x + dx, u.z)) u.x += dx; if (!this.blocked(u.x, u.z + dz)) u.z += dz; }
  freeSpot(minD) { for (let k = 0; k < 400; k++) { const r = this.room.room, x = r.x0 + this.rand() * (r.x1 - r.x0), z = r.z0 + this.rand() * (r.z1 - r.z0); if (!this.blocked(x, z) && Math.hypot(x - this.p.x, z - this.p.z) >= minD) return [x, z]; } return [this.p.x, this.p.z]; }
  setCount(n) {
    while (this.inf.length > n) this.inf.pop();
    while (this.inf.length < n) { const id = this.inf.length, [x, z] = this.freeSpot(RESPAWN_MIN); this.inf.push({ id, x, z, fx: 0, fz: 1, hp: INF_HP, dead: 0, wind: 0, cd: 0, sp: INF_SPEED * (.85 + .3 * this.rand()), look: id, moving: false, phase: this.rand() * 6.28 }); }
  }
  // 自動測試：沿著房間繞圈，瞄準最近的感染者開槍
  autopilot() {
    const p = this.p, w = this.path[this.wp], dx = w[0] - p.x, dz = w[1] - p.z, d = Math.hypot(dx, dz);
    if (d < .4) this.wp = (this.wp + 1) % this.path.length; p.mx = dx / (d || 1); p.mz = dz / (d || 1);
    let best = null, bd = 6; for (const e of this.inf) { if (e.dead) continue; const q = Math.hypot(e.x - p.x, e.z - p.z); if (q < bd) { bd = q; best = e; } }
    p.aim = !!best; if (best) { p.fx = (best.x - p.x) / bd; p.fz = (best.z - p.z) / bd; }
  }
  step() {
    const p = this.p, dt = TICK; this.t += dt; this.events.length = 0;
    if (this.auto) this.autopilot();
    const ml = Math.hypot(p.mx, p.mz); p.moving = ml > .05;
    if (p.moving) { const k = Math.min(1, ml) / ml * PLAYER_SPEED * dt; this.move(p, p.mx * k, p.mz * k); if (!p.aim) { p.fx = p.mx / ml; p.fz = p.mz / ml; } }
    p.fireCd -= dt;
    if (p.aim && p.fireCd <= 0) {
      p.fireCd = FIRE_CD; this.shots++;
      let hit = null, ht = FIRE_RANGE;
      for (const e of this.inf) { if (e.dead) continue; const rx = e.x - p.x, rz = e.z - p.z, t = rx * p.fx + rz * p.fz; if (t < 0 || t > ht) continue; if (Math.abs(rx * p.fz - rz * p.fx) < HIT_R) { ht = t; hit = e; } }
      if (hit) { hit.hp -= FIRE_DMG; if (hit.hp <= 0) { hit.dead = dt; this.kills++; } }
      this.events.push({ k: 'fire', x: p.x, z: p.z, fx: p.fx, fz: p.fz, len: ht, hit: hit ? hit.id : -1 });
    }
    for (const e of this.inf) {
      if (e.dead) { e.dead += dt; if (e.dead > DEAD_T) { const [x, z] = this.freeSpot(RESPAWN_MIN); e.x = x; e.z = z; e.hp = INF_HP; e.dead = 0; e.wind = 0; e.cd = 0; e.look = (e.look + 1) % 1000; } continue; }
      const dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz) || 1e-6; e.fx = dx / d; e.fz = dz / d; e.cd -= dt; e.phase += dt * 4;
      if (e.wind > 0) { e.wind -= dt; e.moving = false; if (e.wind <= 0) { if (d < REACH + .25) p.bites++; e.cd = ATTACK_CD; } continue; }
      if (d < REACH && e.cd <= 0) { e.wind = WINDUP; e.moving = false; continue; }
      e.moving = d > REACH * .8; if (e.moving) this.move(e, e.fx * e.sp * dt, e.fz * e.sp * dt);
    }
    // 互相推開，不要疊在一起
    const L = this.inf, n = L.length;
    for (let i = 0; i < n; i++) { const a = L[i]; if (a.dead) continue; for (let j = i + 1; j < n; j++) { const b = L[j]; if (b.dead) continue; const dx = b.x - a.x, dz = b.z - a.z, q = dx * dx + dz * dz; if (q >= INF_R * INF_R || q < 1e-8) continue; const d = Math.sqrt(q), k = (INF_R - d) * .5 / d; this.move(a, -dx * k, -dz * k); this.move(b, dx * k, dz * k); } }
  }
}
