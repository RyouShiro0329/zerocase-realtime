// 頭像（第二頁，T-015；照文字版）：選一張圖片，切成正方形、縮到 80×80，存在這台裝置（localStorage 的 zc-rt-avatar）。
// 主頁、房間名單、遊戲左上角用它；連線時隊友送給房主、房主再轉給所有人（訊息在 mp.js 的 'av'）。沒有頭像時畫名字的第一個字。
export const AV_KEY = 'zc-rt-avatar', AV_SIZE = 80, AV_MAX = 9000;
// 合法的頭像：圖片的 data URL，長度有上限（別人送來的也用這個檢查）
export const avOk = s => typeof s === 'string' && s.length < 24000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s);
// mine：自己的；peers：連線時其他人的（連線編號 → data URL）
export const AV = { mine: null, peers: new Map() };
try { const a = localStorage.getItem(AV_KEY); if (avOk(a)) AV.mine = a; } catch (e) { }
export function setMine(u) { AV.mine = avOk(u) ? u : null; try { if (AV.mine) localStorage.setItem(AV_KEY, AV.mine); else localStorage.removeItem(AV_KEY); } catch (e) { } }
// 別人的頭像：不合法或 null 就拿掉
export function setPeer(id, u) { if (avOk(u)) AV.peers.set(id, u); else AV.peers.delete(id); }
const esc = s => String(s).replace(/[<>&"']/g, m => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[m]));
// 圓形頭像的 HTML：有圖放圖，沒有就放名字的第一個字（bg：底色）
export const avHtml = (u, name, bg) => avOk(u) ? `<span class="av pic"><img src="${u}" alt=""></span>` : `<span class="av"${bg ? ` style="background:${bg}"` : ''}>${esc([...String(name || '')][0] || '玩')}</span>`;
// 讀圖片檔 → 取中間的正方形、縮小、壓到 AV_MAX 個字以內。成功回傳 data URL；失敗丟出要給玩家看的字
export function fromFile(file) {
  return new Promise((res, rej) => {
    if (!file || !/^image\//.test(file.type || '')) return rej(new Error('請選擇圖片檔。'));
    const rd = new FileReader(); rd.onerror = () => rej(new Error('讀不到這張圖片。'));
    rd.onload = () => { const im = new Image(); im.onerror = () => rej(new Error('讀不到這張圖片。'));
      im.onload = () => { const S = AV_SIZE, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), m = Math.min(im.width, im.height);
        x.fillStyle = '#111'; x.fillRect(0, 0, S, S); x.drawImage(im, (im.width - m) / 2, (im.height - m) / 2, m, m, 0, 0, S, S);
        let q = .8, u = c.toDataURL('image/jpeg', q); while (u.length > AV_MAX && q > .3) { q -= .1; u = c.toDataURL('image/jpeg', q); }
        if (avOk(u)) res(u); else rej(new Error('這張圖片沒辦法用，換一張試試。')); };
      im.src = rd.result; };
    rd.readAsDataURL(file);
  });
}
