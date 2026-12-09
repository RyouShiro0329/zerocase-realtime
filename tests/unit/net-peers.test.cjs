// 加入房間時，第一份成員名單（裡面已經有房主）在程式登記接收之前就送到，不能漏掉。
// 2026-12-09 主人回報：房主看得到有人進來，加入的人卻一直「連線中」後顯示「找不到這個房間」。
// 這裡用假的 Firebase 模擬「名單只在有變動時才通知、第一次通知馬上送到」的行為。
const assert = require('assert'), path = require('path'), { pathToFileURL } = require('url');
global.location = { search: '?p2p=0' };   // 不開點對點，直接走轉送（Node 沒有 WebRTC）

function fakeFirebase(room) {
  return async () => {
    const me = 'f' + Math.random().toString(36).slice(2, 8); let peersCb = null, evCb = null, first;
    const firstP = new Promise(r => first = r);
    const fire = () => { const list = [...room.peers].map(([id, p]) => ({ id, p })); first(list); room.subs.forEach(f => f(list)); };
    room.subs.push(list => peersCb?.(list));
    room.evs.push((f, v) => { if (f !== me) evCb?.(f, v); });
    return {
      me, kind: 'fake', first: () => firstP,
      // Firebase：自己寫入後馬上通知（這時 openNet 還沒登記 onPeers）
      presence: async p => { room.peers.set(me, p); fire(); },
      onPeers: f => { peersCb = f; },   // 跟 Firebase 一樣：之前已經送過的名單不會再送
      onEv: f => evCb = f,
      emit: async o => room.evs.forEach(g => g(me, o)),
      leave: async () => { room.peers.delete(me); fire(); },
    };
  };
}

(async () => {
  const { openNet } = await import(pathToFileURL(path.resolve(__dirname, '../../src/net.js')).href);
  const room = { peers: new Map(), subs: [], evs: [] };
  const host = await openNet({ code: '1234', host: true, name: '房主', backend: fakeFirebase(room) });
  const t0 = Date.now();
  let client, err = null;
  try { client = await openNet({ code: '1234', host: false, name: '隊友', backend: fakeFirebase(room) }); } catch (e) { err = e; }
  const ms = Date.now() - t0;
  assert.ok(!err, '隊友加入不應該失敗：' + (err && err.message));
  assert.strictEqual(client.hostId, host.me, '隊友要認得房主');
  assert.ok(ms < 3000, `加入要很快找到房主（花了 ${ms} 毫秒）`);
  assert.deepStrictEqual(client.roster.map(x => x.name).sort(), ['房主', '隊友'], '隊友看得到兩人名單');
  await client.close(); await host.close();
  console.log('✓ net-peers：加入房間時第一份名單不會漏掉');
  process.exit(0);
})().catch(e => { console.error('✗ net-peers：', e.message); process.exit(1); });
