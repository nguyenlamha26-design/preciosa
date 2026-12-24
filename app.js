// =====================================================================
//  Preciosa — nhật ký cá nhân : web đã đọc, phim đã xem (xếp hạng),
//  album ảnh, quốc gia đã đến, thành tích.
//  Hồ sơ nằm trong trình duyệt này : tên, biểu tượng, mã bí mật (đã băm).
//  Dữ liệu chữ : localStorage. Ảnh, video : IndexedDB + kho trực tuyến (xem media.js).
// =====================================================================
(() => {
  'use strict';

  // ------------------------------------------------------------ lưu trữ
  const P = 'preciosa.';
  let store;
  try { store = window.localStorage; store.setItem(P + 't', '1'); store.removeItem(P + 't'); }
  catch (e) { const m = new Map(); store = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; }
  const lire = (k, d) => { try { const v = JSON.parse(store.getItem(P + k)); return v == null ? d : v; } catch (e) { return d; } };
  const ecrire = (k, v) => { try { store.setItem(P + k, JSON.stringify(v)); return true; } catch (e) { toast(t('loi.day')); return false; } };
  const effacer = (k) => store.removeItem(P + k);

  // ------------------------------------------------------------ outils
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const homNay = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
  const goc = $('#goc');

  // ------------------------------------------------------------ réglages, langue, thème
  const LANGUES = [['vi', 'Tiếng Việt'], ['fr', 'Français'], ['en', 'English']];
  const reg = lire('reglages', {});
  let langue = reg.langue || (() => { const n = (navigator.language || 'vi').slice(0, 2); return LANGUES.some((l) => l[0] === n) ? n : 'vi'; })();
  const THEMES = [
    { id: 'hoang-hon', mau: ['#ffc8b4', '#f49ac1', '#b98cf0'], meta: '#b4405a' },
    { id: 'dai-duong', mau: ['#a8e6f0', '#5fb4e8', '#7c8cf0'], meta: '#0d6e8a' },
    { id: 'rung', mau: ['#d4f0c0', '#8fd0a8', '#f0e3a0'], meta: '#2f6b45' },
    { id: 'oai-huong', mau: ['#e6d8ff', '#c3a6f5', '#f5b8e0'], meta: '#6a4bb3' },
    { id: 'ho-phach', mau: ['#ffe2a8', '#f7b26a', '#f08a7a'], meta: '#a35a12' },
    { id: 'dem', mau: ['#1d1b3a', '#3b2b6b', '#0f3b5a'], meta: '#1d1b3a' },
  ];
  let theme = THEMES.some((x) => x.id === reg.theme) ? reg.theme : 'hoang-hon';
  const luuReg = () => ecrire('reglages', { langue, theme });

  function t(k, v) {
    const D = window.TU_DIEN;
    if (v && v.n === 1 && D[k + '.1']) k += '.1';
    const e = D[k];
    let s = e ? (e[{ vi: 0, fr: 1, en: 2 }[langue]] ?? e[0]) : k;
    if (v) s = s.replace(/\{(\w+)\}/g, (_, x) => (v[x] ?? ''));
    return s;
  }
  const ngayMay = (d) => { const x = new Date(d); return [x.getFullYear(), x.getMonth() + 1, x.getDate()].map((n) => String(n).padStart(2, '0')).join('-'); }; // date locale
  const fmtNgay = (d) => { if (!d) return ''; try { return new Intl.DateTimeFormat(langue, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(d + 'T12:00')); } catch (e) { return d; } };
  const fmtSo = (n, k = 1) => new Intl.NumberFormat(langue, { maximumFractionDigits: k }).format(n);

  function apDungTheme() {
    document.documentElement.dataset.theme = theme;
    document.documentElement.lang = langue;
    $('meta[name=theme-color]').content = THEMES.find((x) => x.id === theme).meta;
    $('#lien-evitement').textContent = t('evitement');
  }

  // ------------------------------------------------------------ comptes
  const AVATARS = ['💎', '🌸', '🦋', '🌙', '⭐', '🍀', '🐱', '🦊', '🌊', '🎬', '📚', '✈️', '🌻', '🐼', '🎧', '☕'];
  // Anciens profils locaux (avant les comptes en ligne) : code haché, gardés pour pouvoir les ouvrir et les importer.
  async function hacher(code, sel) {
    const o = new TextEncoder().encode(sel + ':' + code);
    if (window.crypto && crypto.subtle) {
      const h = await crypto.subtle.digest('SHA-256', o);
      return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    let h = 2166136261; o.forEach((b) => { h ^= b; h = Math.imul(h, 16777619); });
    return 'f' + (h >>> 0).toString(16);
  }
  const profils = () => lire('profils', []);

  // Comptes en ligne : Supabase (même projet que l'Univers créatif), par l'API REST, sans bibliothèque.
  // La clé est la clé publique, faite pour le navigateur ; la sécurité vient des règles RLS (voir supabase.sql).
  const SB = { url: 'https://zcqrcxnudltzxeuuaidl.supabase.co', key: 'sb_publishable_QkfPwvBMJ1iA__2I-u6hJg_0mdyRDll', kho: 'preciosa' };
  let phien = lire('auth', null);
  const ganPhien = (s) => { phien = s; if (s) ecrire('auth', s); else effacer('auth'); };
  const hetHan = (s) => Object.assign({}, phien && phien.user ? { user: phien.user } : {}, s, { expires_at: +s.expires_at || Math.floor(Date.now() / 1000) + (+s.expires_in || 3600) });
  async function api(duong, { methode = 'GET', corps, xacThuc = true, dau = {}, tho = false } = {}) {
    const h = { apikey: SB.key, ...dau };
    if (xacThuc && phien) h.Authorization = 'Bearer ' + phien.access_token;
    let than = corps;
    if (corps !== undefined && !(corps instanceof Blob)) { h['Content-Type'] = 'application/json'; than = JSON.stringify(corps); }
    const r = await fetch(SB.url + duong, { method: methode, headers: h, body: than });
    if (tho && r.ok) return r;
    const txt = await r.text();
    let j = null; try { j = txt ? JSON.parse(txt) : null; } catch (e) { /* vide */ }
    if (!r.ok) { const e = new Error((j && (j.msg || j.error_description || j.message || j.error)) || 'HTTP ' + r.status); e.ma = r.status; throw e; }
    return j;
  }
  function dichLoi(e) {
    const m = String((e && e.message) || e);
    if (/Invalid login credentials/i.test(m)) return t('tk.loi.sai');
    if (/code-secret-invalide/.test(m)) return t('ma.loi.sai');
    if (/service-code|preciosa_code|Requested function was not found/i.test(m)) return t('ma.loi.dich-vu');
    if (/Email not confirmed/i.test(m)) return t('tk.loi.chua-xac-nhan');
    if (/already registered|already exists|already been registered/i.test(m)) return t('tk.loi.da-co');
    if (/at least 6|Password should/i.test(m)) return t('tk.loi.mk-ngan');
    if (/rate limit|too many|security purposes/i.test(m)) return t('tk.loi.nhieu');
    if (/Failed to fetch|NetworkError|Load failed|network/i.test(m)) return t('tk.loi.mang');
    if (/preciosa_journaux|Could not find the table|Bucket not found|bucket/i.test(m)) return t('tk.loi.chua-cai');
    return m;
  }
  async function phienHopLe() {
    if (!phien) return null;
    if (phien.expires_at - 60 > Date.now() / 1000) return phien;
    try { ganPhien(hetHan(await api('/auth/v1/token?grant_type=refresh_token', { methode: 'POST', xacThuc: false, corps: { refresh_token: phien.refresh_token } }))); }
    catch (e) { if (e.ma >= 400 && e.ma < 500) ganPhien(null); return null; }
    return phien;
  }
  // Code secret : majuscules sans séparateur ; O, I et L sont lus comme 0, 1 et 1.
  const chuanMa = (s) => String(s).toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  const dinhMa = (s) => (chuanMa(s).match(/.{1,4}/g) || []).join('-');
  const veLai = () => location.origin + location.pathname;
  const Cloud = {
    async dangNhap(email, mk) { ganPhien(hetHan(await api('/auth/v1/token?grant_type=password', { methode: 'POST', xacThuc: false, corps: { email, password: mk } }))); },
    // Code secret : la fonction « preciosa-code » rend un jeton à usage unique, échangé contre une session.
    async dangNhapMa(ma) {
      const { jeton } = await api('/functions/v1/preciosa-code', { methode: 'POST', xacThuc: false, corps: { code: ma } });
      ganPhien(hetHan(await api('/auth/v1/verify', { methode: 'POST', xacThuc: false, corps: { type: 'magiclink', token_hash: jeton } })));
    },
    async ma(viec) { await phienHopLe(); return api('/rest/v1/rpc/preciosa_code_' + viec, { methode: 'POST', corps: {} }); },
    async dangKy(email, mk, ten, avatar) {
      const r = await api('/auth/v1/signup?redirect_to=' + encodeURIComponent(veLai()), { methode: 'POST', xacThuc: false, corps: { email, password: mk, data: { preciosa_ten: ten, preciosa_avatar: avatar } } });
      if (r && r.access_token) { ganPhien(hetHan(r)); return true; }
      if (r && Array.isArray(r.identities) && !r.identities.length) throw new Error('already registered');
      return false;
    },
    quenMk: (email) => api('/auth/v1/recover?redirect_to=' + encodeURIComponent(veLai()), { methode: 'POST', xacThuc: false, corps: { email } }),
    async doiMk(mk) { await phienHopLe(); await api('/auth/v1/user', { methode: 'PUT', corps: { password: mk } }); },
    async dangXuat() { try { await phienHopLe(); await api('/auth/v1/logout', { methode: 'POST' }); } catch (e) { /* déjà déconnecté */ } ganPhien(null); },
    async lay() { await phienHopLe(); const r = await api(`/rest/v1/preciosa_journaux?user_id=eq.${phien.user.id}&select=ten,avatar,donnees,maj`); return r && r[0]; },
    async day(dong) { await phienHopLe(); await api('/rest/v1/preciosa_journaux?on_conflict=user_id', { methode: 'POST', dau: { Prefer: 'resolution=merge-duplicates,return=minimal' }, corps: { user_id: phien.user.id, ...dong } }); },
    async xoaJournal() { await phienHopLe(); await api(`/rest/v1/preciosa_journaux?user_id=eq.${phien.user.id}`, { methode: 'DELETE' }); },
    duong: (id) => `${phien.user.id}/${id}`,
    async taiLen(id, blob) { await phienHopLe(); await api(`/storage/v1/object/${SB.kho}/${Cloud.duong(id)}`, { methode: 'POST', corps: blob, dau: { 'Content-Type': blob.type || 'application/octet-stream', 'x-upsert': 'true' } }); },
    // Gros fichiers : envoi par morceaux de 6 Mo (protocole tus), repris là où il s'était arrêté.
    async taiLenLon(id, blob, tienDo, con) {
      const goi = async (u, methode, dau = {}, corps) => {
        await phienHopLe();
        if (!phien) throw new Error(t('tk.loi.mang'));
        const r = await fetch(u, { method: methode, body: corps, headers: { apikey: SB.key, Authorization: 'Bearer ' + phien.access_token, 'Tus-Resumable': '1.0.0', ...dau } });
        if (!r.ok) { const e = new Error((await r.text().catch(() => '')) || 'HTTP ' + r.status); e.ma = r.status; throw e; }
        return r;
      };
      const b64 = (x) => btoa(unescape(encodeURIComponent(x))), MANH = 6 * 1024 * 1024;
      let u = lire('tus.' + id, null), vt = 0;
      if (u) { try { vt = +(await goi(u, 'HEAD')).headers.get('Upload-Offset') || 0; } catch (e) { if (!e.ma) throw e; u = null; } }
      if (!u) {
        const r = await goi(SB.url + '/storage/v1/upload/resumable', 'POST', { 'x-upsert': 'true', 'Upload-Length': String(blob.size),
          'Upload-Metadata': `bucketName ${b64(SB.kho)},objectName ${b64(Cloud.duong(id))},contentType ${b64(blob.type || 'application/octet-stream')}` });
        const l = new URL(r.headers.get('Location') || '', SB.url + '/storage/v1/upload/resumable');
        if (!l.hostname.endsWith('.supabase.co')) throw new Error('tus');
        l.protocol = 'https:'; u = l.href; ecrire('tus.' + id, u);
      }
      for (let loi = 0; vt < blob.size;) {
        if (!con()) { effacer('tus.' + id); return; }
        tienDo(vt / blob.size);
        try {
          const r = await goi(u, 'PATCH', { 'Upload-Offset': String(vt), 'Content-Type': 'application/offset+octet-stream' }, blob.slice(vt, vt + MANH));
          vt = +r.headers.get('Upload-Offset') || vt + MANH; loi = 0;
        } catch (e) {
          if (e.ma === 413 || ++loi > 3) { if (e.ma) effacer('tus.' + id); throw e; }
          await new Promise((ok) => setTimeout(ok, 1500 * loi));
          vt = +(await goi(u, 'HEAD')).headers.get('Upload-Offset') || 0;
        }
      }
      effacer('tus.' + id);
    },
    // Adresse temporaire : la vidéo se lit au fur et à mesure, sans tout télécharger.
    async diaChiTam(id) { await phienHopLe(); const r = await api(`/storage/v1/object/sign/${SB.kho}/${Cloud.duong(id)}`, { methode: 'POST', corps: { expiresIn: 14400 } }); return SB.url + '/storage/v1' + r.signedURL; },
    async taiVe(id) { await phienHopLe(); return (await api(`/storage/v1/object/authenticated/${SB.kho}/${Cloud.duong(id)}`, { tho: true })).blob(); },
    async xoaTep(ids) { if (!ids.length) return; await phienHopLe(); await api(`/storage/v1/object/${SB.kho}`, { methode: 'DELETE', corps: { prefixes: ids.map(Cloud.duong) } }); },
    async dsTep() { await phienHopLe(); return ((await api(`/storage/v1/object/list/${SB.kho}`, { methode: 'POST', corps: { prefix: phien.user.id + '/', limit: 10000 } })) || []).map((o) => o.name); },
  };

  function actuel() {
    const id = lire('session', null);
    if (id === 'khach') return { id: 'khach', ten: t('khach'), avatar: '🌟', khach: true };
    if (id === 'cloud') {
      if (!phien || !phien.user) return null;
      const u = phien.user, hs = lire('hs.' + u.id, {}), md = u.user_metadata || {};
      return { id: u.id, ten: hs.ten || md.preciosa_ten || (u.email || '').split('@')[0], avatar: hs.avatar || md.preciosa_avatar || '💎', email: u.email, cloud: true };
    }
    return profils().find((p) => p.id === id) || null;
  }

  // ------------------------------------------------------------ dữ liệu + synchronisation
  const vide = () => ({ web: [], phim: [], album: [], quocGia: [], giai: [], muc: [], anh: [] });
  let D = vide();
  let soAnh = 0;
  function demAnh() { soAnh = (D.anh || []).length; }
  const taiDuLieu = () => { D = Object.assign(vide(), lire('d.' + actuel().id, {})); demAnh(); };
  let henDay = null, trangThai = '', loiDongBo = '';
  function datTrangThai(k, msg = '') {
    trangThai = k; loiDongBo = msg;
    const el = document.getElementById('trang-thai');
    if (!el) return;
    el.dataset.k = k;
    el.innerHTML = `<span aria-hidden="true">${{ cho: '⏳', 'dong-bo': '🔄', xong: '☁️', loi: '⚠️' }[k] || '☁️'}</span><span class="an-di">${t('tk.tt.' + (k || 'xong'))}</span>`;
    el.title = t('tk.tt.' + (k || 'xong')) + (msg ? ' — ' + msg : '');
  }
  function luu() {
    const p = actuel(); if (!p) return;
    ecrire('d.' + p.id, D); demAnh();
    if (p.cloud) { ecrire('maj.' + p.id, new Date().toISOString()); datTrangThai('cho'); clearTimeout(henDay); henDay = setTimeout(day, 1500); }
  }
  async function day() {
    const p = actuel(); clearTimeout(henDay); henDay = null;
    if (!p || !p.cloud) return;
    try {
      datTrangThai('dong-bo');
      await Cloud.day({ ten: p.ten, avatar: p.avatar, donnees: D, maj: lire('maj.' + p.id, null) || new Date().toISOString() });
      await guiChoTai();
      datTrangThai('xong');
    } catch (e) { datTrangThai('loi', dichLoi(e)); }
  }
  // Récupère la version en ligne si elle est plus récente que celle de l'appareil (dernier enregistrement gagnant).
  async function dongBo({ imLang = false } = {}) {
    const p = actuel();
    if (!p || !p.cloud || henDay || hop.open) return;
    try {
      datTrangThai('dong-bo');
      const r = await Cloud.lay();
      const ml = lire('maj.' + p.id, null);
      if (r && (r.ten || r.avatar)) ecrire('hs.' + p.id, { ten: r.ten || p.ten, avatar: r.avatar || p.avatar });
      if (r && (!ml || new Date(r.maj) > new Date(ml))) {
        if (hop.open) { datTrangThai('xong'); return; }
        D = Object.assign(vide(), r.donnees || {}); ecrire('d.' + p.id, D); ecrire('maj.' + p.id, r.maj); demAnh();
        datTrangThai('xong'); ve();
      } else if (!r || new Date(ml) > new Date(r.maj)) await day();
      else { await guiChoTai(); datTrangThai('xong'); }
    } catch (e) { datTrangThai('loi', dichLoi(e)); if (!imLang) toast(dichLoi(e)); }
  }
  // File d'envoi : tout fichier est d'abord gardé sur l'appareil, puis envoyé en arrière-plan, trois à la fois.
  // La file est dans localStorage : un envoi interrompu reprend à la prochaine ouverture.
  let dangGui = null;
  const hangCho = (id) => lire('cho.' + id, []);
  function guiChoTai() {
    return (dangGui ||= (async () => {
      const p = actuel(); if (!p || !p.cloud) return;
      const loi = new Set(), dang = new Set();
      let loiCuoi = null;
      const con = (id) => actuel()?.id === p.id && hangCho(p.id).includes(id);
      const tho = async () => {
        for (;;) {
          const id = hangCho(p.id).find((x) => !loi.has(x) && !dang.has(x));
          if (!id || actuel()?.id !== p.id) return;
          dang.add(id);
          try {
            const rec = await idb.lay(id);
            if (rec) {
              if (rec.blob.size > 6 * 1024 * 1024) await Cloud.taiLenLon(id, rec.blob, (k) => tienTrinh('g' + id, t('video.gui'), k), () => con(id));
              else await Cloud.taiLen(id, rec.blob);
              if (actuel()?.id === p.id && !con(id)) await Cloud.xoaTep([id]); // supprimé pendant l'envoi
            }
            ecrire('cho.' + p.id, hangCho(p.id).filter((x) => x !== id));
          } catch (e) { loi.add(id); loiCuoi = e; } finally { dang.delete(id); tienTrinh('g' + id); }
        }
      };
      await Promise.all([tho(), tho(), tho()]);
      const n = hangCho(p.id).filter((x) => loi.has(x)).length;
      if (n) throw new Error(t('tk.cho-tai', { n }) + (loiCuoi ? ' — ' + dichLoi(loiCuoi) : ''));
    })().finally(() => { dangGui = null; }));
  }
  function guiNen() {
    datTrangThai('dong-bo');
    guiChoTai().then(() => { if (!henDay) datTrangThai('xong'); }, (e) => datTrangThai('loi', dichLoi(e)));
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') dongBo({ imLang: true }); });
  window.addEventListener('online', () => dongBo({ imLang: true }));

  // ------------------------------------------------------------ fichiers : cache IndexedDB + stockage en ligne
  let dbP;
  const db = () => (dbP ||= new Promise((ok, ko) => {
    const r = indexedDB.open('preciosa', 2);
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains('anh')) { const s = d.createObjectStore('anh', { keyPath: 'id' }); s.createIndex('album', 'albumId'); s.createIndex('chu', 'chu'); }
      if (!d.objectStoreNames.contains('tep')) { const s = d.createObjectStore('tep', { keyPath: 'id' }); s.createIndex('chu', 'chu'); }
    };
    r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
  }));
  const req = (r) => new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
  const kho = async (k, mode) => (await db()).transaction(k, mode).objectStore(k);
  const idb = {
    async lay(id) { for (const k of ['tep', 'anh']) { const r = await req((await kho(k, 'readonly')).get(id)); if (r) return r; } return null; },
    luu: async (rec) => req((await kho('tep', 'readwrite')).put(rec)),
    async xoa(id) { for (const k of ['tep', 'anh']) await req((await kho(k, 'readwrite')).delete(id)); },
    cuaChu: async (k, chu) => req((await kho(k, 'readonly')).index('chu').getAll(chu)),
  };
  // Tous les fichiers (photos, vidéos et pièces jointes) : { id, blob }. La miniature porte le même id suivi de « -m ».
  const dangLay = new Map();
  const motLan = (k, fn) => { if (!dangLay.has(k)) dangLay.set(k, fn().finally(() => dangLay.delete(k))); return dangLay.get(k); };
  const Tep = {
    lay: (id) => motLan(id, async () => {
      const r = await idb.lay(id).catch(() => null);
      if (r) return r;
      const p = actuel();
      if (!p || !p.cloud) return null;
      try { const rec = { id, chu: p.id, blob: await Cloud.taiVe(id) }; await idb.luu(rec).catch(() => {}); return rec; } catch (e) { return null; }
    }),
    // Miniature ; pour les anciennes photos qui n'en ont pas, elle est fabriquée une fois puis gardée.
    mini: (id, { coMini = false, video = false } = {}) => motLan(id + '-m?', async () => {
      const m = coMini ? await Tep.lay(id + '-m') : await idb.lay(id + '-m').catch(() => null);
      if (m || video) return m;
      const r = await Tep.lay(id);
      if (!r) return null;
      try { const rec = { id: id + '-m', chu: r.chu || actuel().id, blob: await Media.mini(r.blob) }; await idb.luu(rec).catch(() => {}); return rec; } catch (e) { return r; }
    }),
    async luu({ id, blob, mini }) {
      const p = actuel(), ds = mini ? [[id + '-m', mini], [id, blob]] : [[id, blob]];
      for (const [i, b] of ds) await idb.luu({ id: i, chu: p.id, blob: b });
      if (p.cloud) { ecrire('cho.' + p.id, [...new Set(hangCho(p.id).concat(ds.map((x) => x[0])))]); guiNen(); }
    },
    async xoa(...ids) {
      const p = actuel(), tat = ids.flatMap((id) => [id, id + '-m']);
      for (const id of tat) await idb.xoa(id).catch(() => {});
      if (!p || !ids.length) return;
      ecrire('cho.' + p.id, hangCho(p.id).filter((x) => !tat.includes(x)));
      if (p.cloud) Cloud.xoaTep(tat).catch(() => {});
    },
  };
  // Photos d'album : métadonnées dans le journal (synchronisées), image dans Tep.
  const Anh = {
    theoAlbum: (id) => D.anh.filter((a) => a.albumId === id).sort((a, b) => a.thuTu - b.thuTu),
    async them(meta, blob, mini) { await Tep.luu({ id: meta.id, blob, mini }); if (mini) meta.m = 1; D.anh.push(meta); },
    xoa(id) { D.anh = D.anh.filter((a) => a.id !== id); return Tep.xoa(id); },
  };
  const xoaTepCua = (x) => (x?.tep || []).forEach((p) => { if (p.loai !== 'lien') Tep.xoa(p.id).catch(() => {}); });
  const boTep = (ds, laNo) => { ds.filter(laNo).forEach(xoaTepCua); return ds.filter((x) => !laNo(x)); };
  // Identifiants de tous les fichiers d'un journal.
  const coMini = (p) => (p.m ? [p.id, p.id + '-m'] : [p.id]);
  const tepCua = (x) => (x.tep || []).filter((p) => p.loai !== 'lien').flatMap(coMini);
  const idTep = (d) => [...(d.anh || []).flatMap(coMini),
    ...['web', 'phim', 'quocGia', 'giai'].flatMap((k) => (d[k] || []).flatMap(tepCua)),
    ...(d.muc || []).flatMap((m) => m.muc.flatMap(tepCua))];
  // Journal d'un ancien profil local (les métadonnées des photos étaient dans IndexedDB).
  async function duLieuCu(id) {
    const raw = lire('d.' + id, {});
    if (!raw.anh) { try { raw.anh = (await idb.cuaChu('anh', id)).map(({ id: i, albumId, chuThich, ngay, thuTu }) => ({ id: i, albumId, chuThich, ngay, thuTu })); } catch (e) { raw.anh = []; } }
    return Object.assign(vide(), raw);
  }
  async function xoaBanSao(id) {
    ['d.', 'maj.', 'hs.', 'cho.'].forEach((k) => effacer(k + id));
    for (const k of ['tep', 'anh']) { try { for (const r of await idb.cuaChu(k, id)) await req((await kho(k, 'readwrite')).delete(r.id)); } catch (e) { /* rien */ } }
  }
  const urlAnh = new Map(), urlMini = new Map();
  const url = (a) => { if (!urlAnh.has(a.id)) urlAnh.set(a.id, URL.createObjectURL(a.blob)); return urlAnh.get(a.id); };
  const xoaUrl = () => { urlAnh.forEach((u) => URL.revokeObjectURL(u)); urlAnh.clear(); urlMini.clear(); };

  // Vidéo : aperçu et durée ; compressée seulement si elle dépasse la limite du stockage. Rend null si elle est refusée.
  async function chuanBiVideo(file) {
    let blob = file;
    if (file.size > Media.VIDEO_TOI_DA) {
      const huy = new AbortController(), k = 'v' + uid(), chu = t('video.nen', { ten: file.name });
      const bao = (x) => tienTrinh(k, chu, x, () => huy.abort());
      bao(0);
      try { blob = await Media.nenVideo(file, { huy: huy.signal, tienDo: bao }); }
      catch (e) { if (e.message !== 'huy') toast(t(e.message === 'qua-dai' ? 'video.qua-dai' : 'video.loi', { ten: file.name })); return null; }
      finally { tienTrinh(k); }
      if (!blob.size || blob.size > Media.VIDEO_TOI_DA) { toast(t('video.loi', { ten: file.name })); return null; }
    } else if (!file.type) blob = new Blob([file], { type: 'video/mp4' });
    const { dai, mini } = await Media.thongTin(blob);
    if (blob !== file && file.size > Media.VIDEO_TOI_DA && !mini) { toast(t('video.loi', { ten: file.name })); return null; }
    return { blob, mini, dai };
  }
  const fmtDai = (s) => (s ? Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0') : '');
  // Image (miniature) d'une photo ou d'une vidéo, chargée quand elle approche de l'écran.
  const htmlAnh = (x, alt = '') => `<img data-tep-id="${x.id}"${x.m ? ' data-m' : ''}${x.loai === 'video' ? ' data-v' : ''} alt="${esc(alt)}" decoding="async">${x.loai === 'video' ? `<span class="dau-video" aria-hidden="true">▶ ${fmtDai(x.dai)}</span>` : ''}`;

  // ------------------------------------------------------------ thông báo
  let hen;
  function toast(s) { const b = $('#thong-bao'); b.textContent = s; b.classList.add('hien'); clearTimeout(hen); hen = setTimeout(() => b.classList.remove('hien'), 2600); }

  // Travaux longs (compression, envoi de vidéos) : une barre par travail. Sans texte, la barre est retirée.
  const viec = new Map();
  function tienTrinh(k, chu, muc, huy) {
    let o = viec.get(k);
    if (chu == null) { o?.remove(); viec.delete(k); return; }
    if (!o) {
      o = document.createElement('div'); o.className = 'viec';
      o.innerHTML = '<span class="viec-chu"></span><progress max="1"></progress>';
      o.firstChild.textContent = chu;
      $('progress', o).setAttribute('aria-label', chu);
      if (huy) { const b = document.createElement('button'); b.type = 'button'; b.className = 'nut nhe nut-nho'; b.textContent = t('video.huy'); b.addEventListener('click', huy); o.append(b); }
      viec.set(k, o);
    }
    $('progress', o).value = muc;
    const bang = $('#tien-trinh'), cha = hop.open ? hop : document.body; // une fenêtre ouverte passe devant tout le reste
    if (bang.parentNode !== cha) cha.append(bang);
    if (o.parentNode !== bang) bang.append(o);
  }

  // ------------------------------------------------------------ composants communs
  function htmlNgonNgu(id) {
    return `<label class="chon-nn"><span class="an-di">${t('ngon-ngu')}</span><span aria-hidden="true">🌐</span>
      <select id="${id}">${LANGUES.map(([m, n]) => `<option value="${m}" ${m === langue ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`;
  }
  function htmlTheme(ten) {
    return `<fieldset class="chon-theme"><legend class="an-di">${t('theme')}</legend>
      ${THEMES.map((x) => `<label title="${t('theme.' + x.id)}"><input type="radio" name="${ten}" value="${x.id}" ${x.id === theme ? 'checked' : ''}>
        <span class="mau" style="background:linear-gradient(135deg,${x.mau.join(',')})"></span><span class="an-di">${t('theme.' + x.id)}</span></label>`).join('')}
    </fieldset>`;
  }
  function ganChung() {
    $$('.chon-nn select').forEach((s) => s.addEventListener('change', () => { langue = s.value; luuReg(); apDungTheme(); ve(); }));
    $$('.chon-theme input').forEach((r) => r.addEventListener('change', () => { theme = r.value; luuReg(); apDungTheme(); $$(`.chon-theme input[value="${theme}"]`).forEach((x) => (x.checked = true)); }));
  }
  const htmlSao = (n) => (n ? `<span class="sao" role="img" aria-label="${t('sao.aria', { n })}">${'★'.repeat(n)}<span class="sao-tat">${'★'.repeat(5 - n)}</span></span>` : '');
  // Drapeaux : image (flagcdn) car Windows n'affiche pas les drapeaux emoji ; repli sur le code ISO.
  const htmlCo = (ma) => `<img class="co" src="https://flagcdn.com/${ma.toLowerCase()}.svg" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'co-chu',textContent:'${ma}'}))">`;
  const coEmoji = !/Windows/i.test(navigator.userAgent);
  const trong = (bieu, chu) => `<div class="trong kinh"><span class="to" aria-hidden="true">${bieu}</span>${chu}</div>`;

  // =====================================================================
  //  CỔNG ĐĂNG NHẬP
  // =====================================================================
  function vePortal() {
    const cu = profils();
    document.title = 'Preciosa — ' + t('cong.tieu-de');
    goc.innerHTML = `
      <main class="cong" id="noi-dung">
        <div class="cong-tren">${htmlNgonNgu('nn-cong')}${htmlTheme('theme-cong')}</div>
        <section class="cong-hop hep kinh">
          <div class="cong-dau">
            <span class="logo-lon" aria-hidden="true">💎</span>
            <h1>Preciosa</h1>
            <p>${t('cong.cau')}</p>
          </div>
          <div class="chon-che-do" role="tablist" aria-label="${t('cong.tieu-de')}">
            <button type="button" role="tab" id="tab-dn" aria-controls="f-dn" aria-selected="true">🔑 ${t('tk.dang-nhap')}</button>
            <button type="button" role="tab" id="tab-dk" aria-controls="f-dk" aria-selected="false" tabindex="-1">✨ ${t('tk.dang-ky')}</button>
          </div>
          <form id="f-dn" class="f-cot" role="tabpanel" aria-labelledby="tab-dn">
            <label>${t('tk.email')}<input type="email" id="dn-email" autocomplete="email" required></label>
            <label>${t('tk.mk')}<input type="password" id="dn-mk" autocomplete="current-password" required></label>
            <button class="nut">${t('tk.vao-nut')}</button>
            <button type="button" class="lien-nut" id="quen-mk">${t('tk.quen')}</button>
            <p class="hoac" aria-hidden="true"><span>${t('ma.hoac')}</span></p>
            <button type="button" class="nut nhe" id="sang-ma">🔐 ${t('ma.vao')}</button>
          </form>
          <form id="f-ma" class="f-cot" hidden>
            <label>${t('ma.ten')}<input id="ma-bi-mat" class="o-ma" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" maxlength="40" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX" aria-describedby="ma-goi-y" required></label>
            <p class="nhat nho" id="ma-goi-y">${t('ma.goi-y')}</p>
            <button class="nut">${t('tk.vao-nut')}</button>
            <button type="button" class="lien-nut" id="ve-mk">${t('ma.ve-mk')}</button>
          </form>
          <form id="f-dk" class="f-cot" role="tabpanel" aria-labelledby="tab-dk" hidden>
            <label>${t('cong.ten')}<input id="dk-ten" maxlength="30" autocomplete="nickname" required></label>
            <fieldset class="chon-av"><legend>${t('cong.bieu-tuong')}</legend>
              ${AVATARS.map((a, i) => `<label><input type="radio" name="av" value="${a}" ${i ? '' : 'checked'}><span>${a}</span></label>`).join('')}
            </fieldset>
            <label>${t('tk.email')}<input type="email" id="dk-email" autocomplete="email" required></label>
            <label>${t('tk.mk')} <small>${t('tk.mk-min')}</small><input type="password" id="dk-mk" autocomplete="new-password" minlength="6" required></label>
            <button class="nut">${t('tk.tao-nut')}</button>
          </form>
          <p class="bang-tin" id="cong-tin" role="status" hidden></p>
          <p class="nhat nho">☁️ ${t('tk.dong-bo-giai-thich')}</p>
          <div class="cong-khach">
            <button class="nut nhe" id="vao-khach">🌟 ${t('cong.khach')}</button>
            <p class="nhat nho">${t('tk.khach-ghi-chu')}</p>
            ${cu.length ? `<details class="cu"><summary>${t('tk.cu')}</summary>
              <p class="nhat nho">${t('tk.cu-giai-thich')}</p>
              <div class="ds-ho-so" role="list">${cu.map((p) => `
                <button type="button" class="ho-so kinh-nhe" role="listitem" data-id="${p.id}" aria-pressed="false">
                  <span class="av" aria-hidden="true">${esc(p.avatar)}</span><span>${esc(p.ten)}</span></button>`).join('')}</div>
              <form id="f-cu" class="f-cot" hidden>
                <label>${t('cong.ma')}<input type="password" id="cu-ma" autocomplete="off" required></label>
                <button class="nut nhe">${t('cong.vao')}</button>
              </form></details>` : ''}
          </div>
        </section>
      </main>`;
    ganChung();
    const tin = (s) => { const e = $('#cong-tin'); e.textContent = s; e.hidden = !s; };
    const doiTab = (dk) => {
      $('#f-dn').hidden = dk; $('#f-dk').hidden = !dk; $('#f-ma').hidden = true;
      $('#tab-dn').setAttribute('aria-selected', String(!dk)); $('#tab-dk').setAttribute('aria-selected', String(dk));
      $('#tab-dn').tabIndex = dk ? -1 : 0; $('#tab-dk').tabIndex = dk ? 0 : -1;
      tin('');
    };
    $('#tab-dn').addEventListener('click', () => doiTab(false));
    $('#tab-dk').addEventListener('click', () => doiTab(true));
    $('.chon-che-do').addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const dk = $('#tab-dn').getAttribute('aria-selected') === 'true';
      doiTab(dk); $(dk ? '#tab-dk' : '#tab-dn').focus();
    });
    const ban = (form, b) => $$('button, input', form).forEach((x) => { x.disabled = b; });
    $('#f-dn').addEventListener('submit', async (e) => {
      e.preventDefault(); ban(e.target, true); tin('');
      try { await Cloud.dangNhap($('#dn-email').value.trim(), $('#dn-mk').value); ecrire('session', 'cloud'); await batDau(); }
      catch (er) { ban(e.target, false); tin(dichLoi(er)); }
    });
    $('#sang-ma').addEventListener('click', () => { $('#f-dn').hidden = true; $('#f-ma').hidden = false; tin(''); $('#ma-bi-mat').focus(); });
    $('#ve-mk').addEventListener('click', () => { doiTab(false); $('#dn-email').focus(); });
    $('#f-ma').addEventListener('submit', async (e) => {
      e.preventDefault(); tin('');
      const ma = chuanMa($('#ma-bi-mat').value);
      if (ma.length !== 20) { tin(t('ma.loi.dai')); $('#ma-bi-mat').focus(); return; }
      ban(e.target, true);
      try { await Cloud.dangNhapMa(ma); ecrire('session', 'cloud'); await batDau(); }
      catch (er) { ban(e.target, false); tin(dichLoi(er)); $('#ma-bi-mat').select(); }
    });
    $('#quen-mk').addEventListener('click', async () => {
      const email = $('#dn-email').value.trim();
      if (!email || !$('#dn-email').checkValidity()) { tin(t('tk.quen-can-email')); $('#dn-email').focus(); return; }
      try { await Cloud.quenMk(email); tin(t('tk.quen-gui', { email })); } catch (er) { tin(dichLoi(er)); }
    });
    $('#f-dk').addEventListener('submit', async (e) => {
      e.preventDefault(); ban(e.target, true); tin('');
      const email = $('#dk-email').value.trim(), ten = $('#dk-ten').value.trim().slice(0, 30), av = $('input[name=av]:checked').value;
      try {
        const vao = await Cloud.dangKy(email, $('#dk-mk').value, ten, av);
        if (vao) { ecrire('session', 'cloud'); await batDau(); toast(t('cong.chao', { ten })); return; }
        ban(e.target, false); doiTab(false); $('#dn-email').value = email; tin(t('tk.xac-nhan-thu', { email }));
      } catch (er) { ban(e.target, false); tin(dichLoi(er)); }
    });
    $('#vao-khach').addEventListener('click', () => { ecrire('session', 'khach'); batDau(); });
    let chon = null;
    $$('.ho-so').forEach((b) => b.addEventListener('click', () => {
      chon = b.dataset.id;
      $$('.ho-so').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      $('#f-cu').hidden = false; $('#cu-ma').value = ''; $('#cu-ma').focus();
    }));
    $('#f-cu')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const p = profils().find((x) => x.id === chon);
      if (!p) return;
      if ((await hacher($('#cu-ma').value, p.sel)) !== p.hash) { toast(t('cong.sai-ma')); $('#cu-ma').select(); return; }
      ecrire('session', p.id); batDau();
    });
  }

  async function batDau() {
    xoaUrl(); taiDuLieu();
    const p = actuel();
    if (!p.cloud && !lire('d.' + p.id, {}).anh) { D = await duLieuCu(p.id); ecrire('d.' + p.id, D); demAnh(); }
    history.replaceState(null, '', '#/tong-quan');
    ve();
    if (p.cloud) dongBo();
  }
  async function dangXuat() {
    const p = actuel();
    if (p && p.cloud) {
      if (henDay) await day();
      try { await guiChoTai(); } catch (e) { /* gardé pour la prochaine connexion */ }
      if (!lire('cho.' + p.id, []).length) await xoaBanSao(p.id);
      await Cloud.dangXuat();
    }
    effacer('session'); xoaUrl(); D = vide(); trangThai = '';
    history.replaceState(null, '', location.pathname); ve();
  }
  // Retour depuis un lien reçu par courriel (confirmation du compte, mot de passe oublié).
  let datLaiMk = false;
  async function xuLyLienThu() {
    const h = location.hash;
    if (/error_description=/.test(h)) {
      const q = new URLSearchParams(h.slice(1));
      history.replaceState(null, '', location.pathname);
      setTimeout(() => toast(q.get('error_description')), 400);
      return;
    }
    if (!/access_token=/.test(h)) return;
    const q = new URLSearchParams(h.slice(1));
    history.replaceState(null, '', location.pathname + '#/tong-quan');
    ganPhien(hetHan({ access_token: q.get('access_token'), refresh_token: q.get('refresh_token'), expires_in: q.get('expires_in'), expires_at: q.get('expires_at') }));
    try { const u = await api('/auth/v1/user'); ganPhien({ ...phien, user: u }); ecrire('session', 'cloud'); }
    catch (e) { ganPhien(null); setTimeout(() => toast(dichLoi(e)), 400); return; }
    if (q.get('type') === 'recovery') datLaiMk = true;
  }

  // =====================================================================
  //  KHUNG ỨNG DỤNG
  // =====================================================================
  const TABS = [['tong-quan', '✦'], ['web', '📖'], ['phim', '🎬'], ['album', '📷'], ['du-lich', '🌏'], ['giai', '🥇'], ['thanh-tich', '🏆']];
  function duongDan() {
    const [tab, id] = location.hash.replace(/^#\/?/, '').split('/');
    if (tab === 'muc' && D.muc.some((x) => x.id === id)) return { tab, id };
    return { tab: TABS.some((x) => x[0] === tab) ? tab : 'tong-quan', id };
  }

  function ve() {
    apDungTheme();
    const p = actuel();
    if (!p) { vePortal(); return; }
    const { tab, id } = duongDan();
    const mucHienTai = tab === 'muc' ? D.muc.find((x) => x.id === id) : null;
    document.title = `${mucHienTai ? mucHienTai.ten : t('tab.' + tab)} · Preciosa`;
    goc.innerHTML = `
      <header class="dau kinh">
        <a class="thuong-hieu" href="#/tong-quan"><span class="logo" aria-hidden="true">💎</span><span class="ten-site">Preciosa</span></a>
        <div class="cong-cu">
          ${htmlTheme('theme-dau')}
          ${htmlNgonNgu('nn-dau')}
          ${p.cloud ? '<span id="trang-thai" class="trang-thai" role="status"></span>' : ''}
          <button class="chip-ho-so" id="nut-ho-so" aria-haspopup="dialog"><span aria-hidden="true">${esc(p.avatar)}</span><span class="ten-chip">${esc(p.ten)}</span></button>
        </div>
      </header>
      <nav class="tab kinh" aria-label="${t('dieu-huong')}">
        ${TABS.map(([k, b]) => `<a href="#/${k}" ${k === tab ? 'aria-current="page"' : ''}><span aria-hidden="true">${b}</span> ${t('tab.' + k)}</a>`).join('')}
        ${D.muc.map((x) => `<a href="#/muc/${x.id}" ${tab === 'muc' && id === x.id ? 'aria-current="page"' : ''}><span aria-hidden="true">${esc(x.bieu)}</span> ${esc(x.ten)}</a>`).join('')}
        <button type="button" class="tab-them" id="tab-them" title="${t('muc.tao')}"><span aria-hidden="true">＋</span> ${t('muc.tao-ngan')}</button>
      </nav>
      <main id="noi-dung" tabindex="-1"></main>`;
    ganChung();
    $('#nut-ho-so').addEventListener('click', hopHoSo);
    if (p.cloud) datTrangThai(trangThai || 'xong', loiDongBo);
    $('#tab-them').addEventListener('click', () => hopMuc());
    const m = $('#noi-dung');
    ({ 'tong-quan': veTongQuan, web: veWeb, phim: vePhim, album: id ? veMotAlbum : veAlbum, 'du-lich': id ? veMotQuocGia : veDuLich, giai: veGiai, muc: veMuc, 'thanh-tich': veThanhTich })[tab](m, id);
  }

  // ------------------------------------------------------------ hộp thoại chung
  const hop = $('#hop-thoai'), bm = $('#bieu-mau');
  function moHop(tieuDe, than, khiGui, nutGui = t('luu'), tuyChon = {}) {
    bm.innerHTML = `<h2 id="tieu-de-hop">${tieuDe}</h2>${than}${tuyChon.tep ? htmlTepForm() : ''}
      <div class="chan-hop">${khiGui ? `<button type="button" class="nut nhe" data-dong>${t('huy')}</button><button class="nut" value="ok">${nutGui}</button>` : `<button class="nut" value="ok">${t('dong')}</button>`}</div>`;
    $('[data-dong]', bm)?.addEventListener('click', () => hop.close());
    bm.onsubmit = async (e) => {
      if (!khiGui) return;
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(bm));
      if (pj) fd.__tep = await pj.luu();
      if ((await khiGui(fd)) !== false) hop.close();
    };
    const pj = tuyChon.tep ? ganTepForm(tuyChon.tep) : null;
    $$('.chon-sao', bm).forEach(ganSao);
    $$('.diem-truot input', bm).forEach((i) => { const o = i.nextElementSibling; const f = () => (o.textContent = fmtSo(+i.value)); i.addEventListener('input', f); f(); });
    hop.showModal();
    $('input:not([type=radio]):not([type=hidden]), textarea, select', bm)?.focus();
  }
  // ------------------------------------------------------------ pièces jointes : formulaire
  const TOI_DA = 25 * 1024 * 1024;
  const coTep = (n) => (n < 1024 * 1024 ? fmtSo(Math.max(1, n / 1024), 0) + ' Ko' : fmtSo(n / 1048576, 1) + ' Mo');
  const bieuTep = (p) => ({ anh: '🖼️', video: '🎬', pdf: '📄', lien: '🔗' }[p.loai] || '📎');
  function htmlTepForm() {
    return `<fieldset class="khung-tep"><legend>📎 ${t('tep.tieu-de')}</legend>
      <ul class="ds-tep" id="ds-tep"></ul>
      <div class="them-tep">
        <label class="nut nhe nut-nho">📄 ${t('tep.them-tep')}<input type="file" id="tep-chon" accept="image/*,video/*,application/pdf,.pdf" multiple class="an-di"></label>
        <span class="hang-lien"><label class="an-di" for="tep-url">${t('tep.lien')}</label><input type="text" inputmode="url" id="tep-url" placeholder="https://…" autocomplete="off">
        <button type="button" class="nut nhe nut-nho" id="tep-them-lien">🔗 ${t('tep.them-lien')}</button></span>
      </div>
      <p class="nhat nho">${t('tep.goi-y')}</p></fieldset>`;
  }
  function ganTepForm(cu) {
    const ds = cu.map((p) => ({ ...p })), moi = new Map(), bo = [];
    const ul = $('#ds-tep', bm), o = $('#tep-url', bm);
    const veDs = () => {
      ul.innerHTML = ds.length ? ds.map((p, i) => `<li><span aria-hidden="true">${bieuTep(p)}</span><span class="ten-tep">${esc(p.ten)}</span>
        ${p.kichThuoc ? `<small class="nhat">${coTep(p.kichThuoc)}</small>` : ''}
        <button type="button" class="nut-icon" data-bo="${i}" aria-label="${t('tep.bo')} : ${esc(p.ten)}">✕</button></li>`).join('') : `<li class="nhat nho">${t('tep.chua')}</li>`;
      $$('[data-bo]', ul).forEach((b) => b.addEventListener('click', () => {
        const p = ds.splice(+b.dataset.bo, 1)[0];
        if (moi.has(p.id)) moi.delete(p.id); else if (p.loai !== 'lien') bo.push(p.id);
        veDs();
      }));
    };
    let dangXuLy = Promise.resolve();
    const themTep = async (files) => {
      for (const fi of files) {
        const laPdf = fi.type === 'application/pdf' || /\.pdf$/i.test(fi.name), laAnh = !laPdf && Media.laAnh(fi), laVideo = !laPdf && Media.laVideo(fi);
        if (!laPdf && !laAnh && !laVideo) { toast(t('tep.sai-kieu')); continue; }
        if (!laVideo && fi.size > TOI_DA) { toast(t('tep.qua-lon', { ten: fi.name })); continue; }
        let r = { blob: fi };
        if (laVideo) { r = await chuanBiVideo(fi); if (!r) continue; }
        else if (laAnh) { try { r = await Media.anh(fi, { nguyen: /gif|svg/.test(fi.type) || (fi.type !== 'image/jpeg' && fi.size <= 1.5 * 1024 * 1024) }); } catch (er) { /* fichier gardé tel quel */ } }
        const id = uid();
        moi.set(id, r);
        ds.push({ id, loai: laPdf ? 'pdf' : laVideo ? 'video' : 'anh', ten: fi.name, mime: r.blob.type || fi.type, kichThuoc: r.blob.size, ...(r.mini ? { m: 1 } : {}), ...(r.dai ? { dai: r.dai } : {}) });
        veDs();
      }
    };
    $('#tep-chon', bm).addEventListener('change', (e) => {
      const files = [...e.target.files]; e.target.value = '';
      dangXuLy = dangXuLy.then(() => themTep(files));
    });
    const themLien = () => {
      let v = o.value.trim(); if (!v) return;
      if (!/^https?:\/\//i.test(v)) v = 'https://' + v;
      let u; try { u = new URL(v); } catch (er) { toast(t('tep.lien-sai')); return; }
      ds.push({ id: uid(), loai: 'lien', ten: u.hostname.replace(/^www\./, '') + (u.pathname.length > 1 ? u.pathname.slice(0, 30) : ''), url: u.href });
      o.value = ''; veDs(); o.focus();
    };
    $('#tep-them-lien', bm).addEventListener('click', themLien);
    o.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); themLien(); } });
    veDs();
    return {
      async luu() {
        if (o.value.trim()) themLien();
        await dangXuLy; // un fichier choisi juste avant d'enregistrer n'est pas perdu
        for (const [id, r] of moi) await Tep.luu({ id, ...r });
        await Tep.xoa(...bo);
        return ds;
      },
    };
  }
  // ------------------------------------------------------------ pièces jointes : affichage
  function htmlTepHien(x) {
    const ds = x?.tep || [];
    if (!ds.length) return '';
    return `<div class="tep-hien">${ds.map((p) => p.loai === 'anh' || p.loai === 'video'
      ? `<button type="button" class="tep-anh" data-tep-anh="${p.id}" data-loai="${p.loai}" data-ten="${esc(p.ten)}" aria-label="${t(p.loai === 'video' ? 'video.xem' : 'tep.xem-anh')} : ${esc(p.ten)}">${htmlAnh({ ...p, dai: 0 })}</button>`
      : p.loai === 'pdf'
        ? `<button type="button" class="tep-chip" data-tep-pdf="${p.id}" data-ten="${esc(p.ten)}" title="${t('tep.mo-pdf')}">📄 <span>${esc(p.ten)}</span></button>`
        : `<a class="tep-chip" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer" title="${esc(p.url)}">🔗 <span>${esc(p.ten)}</span></a>`).join('')}</div>`;
  }
  document.addEventListener('click', async (e) => {
    const a = e.target.closest('[data-tep-anh]'), p = e.target.closest('[data-tep-pdf]');
    if (a) {
      const ls = $$('[data-tep-anh]', a.closest('.tep-hien')).map((b) => ({ id: b.dataset.tepAnh, loai: b.dataset.loai, chuThich: b.dataset.ten }));
      dsXem = ls; moXem(Math.max(0, ls.findIndex((x) => x.id === a.dataset.tepAnh)), a);
    } else if (p) {
      const rec = await Tep.lay(p.dataset.tepPdf);
      if (!rec) { toast(t('tep.mat')); return; }
      const lien = document.createElement('a');
      lien.href = url(rec); lien.target = '_blank'; lien.rel = 'noopener';
      if (!window.open(lien.href, '_blank')) { lien.download = p.dataset.ten || 'document.pdf'; lien.click(); }
    }
  });
  // Les miniatures ne sont chargées que lorsqu'elles approchent de l'écran.
  async function napAnh(img) {
    const { tepId: id } = img.dataset, video = 'v' in img.dataset;
    const rec = await Tep.mini(id, { coMini: 'm' in img.dataset, video }).catch(() => null);
    if (rec) { urlMini.set(id, url(rec)); img.src = urlMini.get(id); }
    else if (!video) img.closest('.tep-anh')?.remove();
  }
  const quanSat = new IntersectionObserver((ds) => ds.forEach((d) => { if (d.isIntersecting) { quanSat.unobserve(d.target); napAnh(d.target); } }), { rootMargin: '500px' });
  new MutationObserver(() => {
    $$('img[data-tep-id]:not([data-charge])').forEach((img) => {
      img.dataset.charge = '1';
      const u = urlMini.get(img.dataset.tepId); // déjà vue : affichée aussitôt, sans clignotement
      if (u) img.src = u; else quanSat.observe(img);
    });
  }).observe(goc, { childList: true, subtree: true });

  function htmlChonSao(ten, gt = 0) {
    return `<fieldset class="chon-sao"><legend>${t('danh-gia')}</legend>
      <label><input type="radio" name="${ten}" value="0" ${gt ? '' : 'checked'}><span class="an-di">${t('khong-sao')}</span><span aria-hidden="true">∅</span></label>
      ${[1, 2, 3, 4, 5].map((n) => `<label><input type="radio" name="${ten}" value="${n}" ${n === gt ? 'checked' : ''}><span aria-hidden="true">★</span><span class="an-di">${t('sao.aria', { n })}</span></label>`).join('')}
    </fieldset>`;
  }
  function ganSao(fs) {
    const f = () => { const v = +($('input:checked', fs)?.value || 0); $$('label', fs).forEach((l, i) => l.classList.toggle('bat', i > 0 && i <= v)); };
    fs.addEventListener('change', f); f();
  }
  function xacNhan(chu, khiDong) { moHop(t('xac-nhan'), `<p>${chu}</p>`, () => khiDong(), t('xoa')); $('.chan-hop .nut:last-child', bm).classList.add('nguy'); }

  // ------------------------------------------------------------ hộp hồ sơ
  function hopHoSo() {
    const p = actuel();
    const coCu = profils().length > 0 || Object.values(lire('d.khach', {})).some((v) => Array.isArray(v) && v.length);
    moHop(`<span aria-hidden="true">${esc(p.avatar)}</span> ${esc(p.ten)}`, `
      ${p.cloud ? `<p class="nhat nho">✉️ ${esc(p.email)}</p>
        <p class="bang-tin hang-dong-bo"><span id="hs-tt">${t('tk.tt.' + (trangThai || 'xong'))}${loiDongBo ? ' — ' + esc(loiDongBo) : ''}</span>
          <button type="button" class="nut nhe nut-nho" id="hs-dong-bo">🔄 ${t('tk.dong-bo-ngay')}</button></p>` : ''}
      ${p.khach ? `<p class="bang-tin">🌟 ${t('tk.khach-tao')}</p>` : ''}
      <div class="nut-cot">
        ${p.cloud ? `<button type="button" class="nut nhe" id="hs-sua">✎ ${t('tk.sua-ho-so')}</button>
          <button type="button" class="nut nhe" id="hs-mk">🔑 ${t('tk.doi-mk')}</button>
          <button type="button" class="nut nhe" id="hs-ma">🔐 ${t('ma.ten')}</button>` : ''}
        <button type="button" class="nut nhe" id="hs-xuat">⭳ ${t('ho-so.xuat')}</button>
        <label class="nut nhe">⭱ ${t('ho-so.nhap')}<input type="file" id="hs-nhap" accept=".json,application/json" class="an-di"></label>
        ${p.cloud && coCu ? `<button type="button" class="nut nhe" id="hs-cu">⇩ ${t('tk.nhap-cu')}</button>` : ''}
        <button type="button" class="nut nhe" id="hs-doi">⇥ ${p.cloud ? t('tk.dang-xuat') : t('ho-so.doi')}</button>
        <button type="button" class="nut nguy" id="hs-xoa">🗑 ${p.cloud ? t('tk.xoa-cloud') : p.khach ? t('ho-so.xoa-khach') : t('ho-so.xoa')}</button>
      </div>
      <p class="nhat nho">${p.cloud ? '☁️ ' + t('tk.dong-bo-giai-thich') : '🔒 ' + t('cong.rieng')}</p>`, null);
    $('#hs-dong-bo')?.addEventListener('click', async () => { $('#hs-tt').textContent = t('tk.tt.dong-bo'); hop.close(); if (henDay) await day(); else await dongBo(); toast(t('tk.tt.' + trangThai) + (loiDongBo ? ' — ' + loiDongBo : '')); });
    $('#hs-sua')?.addEventListener('click', hopSuaHoSo);
    $('#hs-mk')?.addEventListener('click', () => hopDoiMk(false));
    $('#hs-ma')?.addEventListener('click', hopMa);
    $('#hs-cu')?.addEventListener('click', hopNhapCu);
    $('#hs-xuat').addEventListener('click', xuat);
    $('#hs-nhap').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) nhap(f); });
    $('#hs-doi').addEventListener('click', () => { hop.close(); dangXuat(); });
    $('#hs-xoa').addEventListener('click', () => xacNhan(p.cloud ? t('tk.xoa-cloud-hoi') : t('ho-so.xoa-hoi'), async () => {
      if (p.cloud) {
        try { clearTimeout(henDay); henDay = null; const ds = await Cloud.dsTep(); if (ds.length) await Cloud.xoaTep(ds); await Cloud.xoaJournal(); }
        catch (e) { toast(dichLoi(e)); return false; }
        await xoaBanSao(p.id); D = vide(); ecrire('d.' + p.id, D); ve(); toast(t('da-xoa')); return;
      }
      await Tep.xoa(...idTep(D));
      await xoaBanSao(p.id);
      if (!p.khach) ecrire('profils', profils().filter((x) => x.id !== p.id));
      dangXuat(); toast(t('da-xoa'));
    }));
  }
  function hopSuaHoSo() {
    const p = actuel();
    moHop(t('tk.sua-ho-so'), `
      <label>${t('cong.ten')}<input name="ten" maxlength="30" required value="${esc(p.ten)}"></label>
      <fieldset class="chon-av"><legend>${t('cong.bieu-tuong')}</legend>
        ${AVATARS.map((a) => `<label><input type="radio" name="av" value="${a}" ${a === p.avatar ? 'checked' : ''}><span>${a}</span></label>`).join('')}
      </fieldset>`, (f) => {
      ecrire('hs.' + p.id, { ten: f.ten.trim().slice(0, 30) || p.ten, avatar: f.av || p.avatar });
      luu(); ve(); toast(t('da-luu'));
    });
  }
  function hopDoiMk(datLai) {
    moHop(datLai ? t('tk.mk-dat-lai') : t('tk.doi-mk'), `
      <label>${t('tk.mk-moi')} <small>${t('tk.mk-min')}</small><input type="password" name="mk" autocomplete="new-password" minlength="6" required></label>
      <label>${t('tk.mk-lai')}<input type="password" name="mk2" autocomplete="new-password" minlength="6" required></label>`, async (f) => {
      if (f.mk !== f.mk2) { toast(t('tk.mk-khac')); return false; }
      try { await Cloud.doiMk(f.mk); toast(t('tk.mk-da-doi')); } catch (e) { toast(dichLoi(e)); return false; }
    });
  }
  // Code secret du compte : créé par la base, montré une seule fois, remplaçable ou supprimable.
  async function hopMa() {
    let e;
    try { e = await Cloud.ma('etat'); } catch (er) { toast(dichLoi(er)); return; }
    if (hop.open) hop.close();
    const ngay = (d) => fmtNgay(ngayMay(d));
    moHop('🔐 ' + t('ma.ten'), `
      <p>${t('ma.giai-thich')}</p>
      <p class="bang-tin">${e ? '✓ ' + t('ma.co', { ngay: ngay(e.cree) }) + ' · ' + (e.utilise ? t('ma.dung', { ngay: ngay(e.utilise) }) : t('ma.chua-dung')) : t('ma.chua-co')}</p>
      ${e ? `<p class="nhat nho">${t('ma.thay')}</p>` : ''}
      <div class="nut-cot">
        <button type="button" class="nut" id="ma-tao">✨ ${e ? t('ma.tao-moi') : t('ma.tao')}</button>
        ${e ? `<button type="button" class="nut nguy" id="ma-xoa">🗑 ${t('ma.xoa')}</button>` : ''}
      </div>`, null);
    $('#ma-tao').addEventListener('click', async (ev) => {
      ev.target.disabled = true;
      try { const ma = dinhMa(await Cloud.ma('creer')); hop.close(); hopMaMoi(ma); }
      catch (er) { ev.target.disabled = false; toast(dichLoi(er)); }
    });
    $('#ma-xoa')?.addEventListener('click', async (ev) => {
      ev.target.disabled = true;
      try { await Cloud.ma('effacer'); hop.close(); toast(t('ma.da-xoa')); }
      catch (er) { ev.target.disabled = false; toast(dichLoi(er)); }
    });
  }
  function hopMaMoi(ma) {
    moHop('🔐 ' + t('ma.cua-ban'), `
      <p class="ma-lon" id="ma-lon" tabindex="0">${ma}</p>
      <p><strong>${t('ma.mot-lan')}</strong> ${t('ma.giu-kin')}</p>
      <div class="nut-cot">
        <button type="button" class="nut nhe" id="ma-chep">📋 ${t('ma.chep')}</button>
        <button type="button" class="nut nhe" id="ma-tai">⭳ ${t('ma.tai')}</button>
      </div>`, null);
    $('#ma-chep').addEventListener('click', async (ev) => {
      try { await navigator.clipboard.writeText(ma); ev.target.textContent = '✓ ' + t('ma.da-chep'); }
      catch (e) { const r = document.createRange(); r.selectNodeContents($('#ma-lon')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
    });
    $('#ma-tai').addEventListener('click', () => {
      const a = document.createElement('a'), u = URL.createObjectURL(new Blob([`Preciosa — ${t('ma.ten')}\n\n${ma}\n\n${veLai()}\n`], { type: 'text/plain' }));
      a.href = u; a.download = 'preciosa-code.txt'; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000);
    });
  }
  // Ajoute au compte en ligne un ancien profil local ou le contenu invité de cet appareil.
  function hopNhapCu() {
    const ds = profils();
    const khach = lire('d.khach', null);
    moHop(t('tk.nhap-cu'), `
      <p class="nhat nho">${t('tk.nhap-cu-giai-thich')}</p>
      <label>${t('tk.chon-ho-so')}<select name="id" required>
        ${ds.map((p) => `<option value="${p.id}">${esc(p.avatar)} ${esc(p.ten)}</option>`).join('')}
        ${khach ? `<option value="khach">🌟 ${t('khach')}</option>` : ''}
      </select></label>
      <label id="nc-ma-nhan">${t('cong.ma')}<input type="password" name="ma" autocomplete="off"></label>`, async (f) => {
      const cu = ds.find((p) => p.id === f.id);
      if (cu && (await hacher(f.ma || '', cu.sel)) !== cu.hash) { toast(t('cong.sai-ma')); return false; }
      const nguon = await duLieuCu(f.id);
      const truoc = Object.keys(vide()).reduce((n, k) => n + D[k].length, 0);
      for (const k of Object.keys(vide())) {
        const khoa = k === 'quocGia' ? 'ma' : 'id';
        const co = new Set(D[k].map((x) => x[khoa]));
        nguon[k].forEach((x) => { if (!co.has(x[khoa])) D[k].push(x); });
      }
      const ids = idTep(nguon);
      let i = 0;
      for (const id of ids) {
        toast(t('tk.dang-gui', { i: ++i, n: ids.length }));
        const rec = await idb.lay(id).catch(() => null);
        if (rec) await Tep.luu({ id, blob: rec.blob });
      }
      luu(); day(); ve();
      toast(t('tk.da-nhap-cu', { n: Object.keys(vide()).reduce((n, k) => n + D[k].length, 0) - truoc }));
    }, t('tk.nhap-cu-nut'));
    const sel = $('select[name=id]', bm), nhan = $('#nc-ma-nhan', bm);
    const f = () => { nhan.hidden = sel.value === 'khach'; };
    sel.addEventListener('change', f); f();
  }

  const docTep = (blob) => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => ko(r.error); r.readAsDataURL(blob); });
  async function xuat() {
    const p = actuel(), manh = [];
    let nang = 0, boQua = 0;
    toast(t('ho-so.dang-xuat'));
    for (const id of idTep(D)) {
      const rec = await Tep.lay(id);
      if (!rec) continue;
      // Au-delà d'environ 300 Mo, un navigateur ne pourrait plus relire le fichier : les vidéos en trop sont laissées de côté.
      if (rec.blob.type.startsWith('video/') && nang + rec.blob.size > 300 * 1048576) { boQua++; continue; }
      nang += rec.blob.size;
      manh.push(new Blob([(manh.length ? ',' : '') + JSON.stringify({ id, data: await docTep(rec.blob) })]));
    }
    const dau = JSON.stringify({ app: 'preciosa', version: 2, ten: p.ten, avatar: p.avatar, ngay: new Date().toISOString(), duLieu: D });
    const blob = new Blob([dau.slice(0, -1), ',"tep":[', ...manh, ']}'], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `preciosa-${p.ten.replace(/[^\p{L}\p{N}]+/gu, '-')}-${homNay()}.json`;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    toast(boQua ? t('ho-so.bo-video', { n: boQua }) : t('ho-so.da-xuat'));
  }
  async function nhap(file) {
    let o;
    try { o = JSON.parse(await file.text()); } catch (e) { o = null; }
    if (!o || o.app !== 'preciosa' || !o.duLieu) { toast(t('ho-so.tep-sai')); return; }
    xacNhan(t('ho-so.nhap-hoi'), async () => {
      const giu = new Set([...(o.anh || []), ...(o.tep || [])].map((a) => a.id));
      await Tep.xoa(...idTep(D).filter((id) => !giu.has(id) && !id.endsWith('-m')));
      const moi = Object.assign(vide(), o.duLieu);
      // Sauvegardes de la version 1 : les légendes des photos étaient à côté du journal.
      if (!o.duLieu.anh && o.anh) moi.anh = o.anh.map(({ id, albumId, chuThich, ngay, thuTu }) => ({ id, albumId, chuThich: chuThich || '', ngay, thuTu: thuTu || 0 }));
      const ds = [...(o.anh || []), ...(o.tep || [])];
      for (const a of ds) await Tep.luu({ id: a.id, blob: await (await fetch(a.data)).blob() });
      D = moi; luu(); xoaUrl();
      toast(t('ho-so.da-nhap')); ve();
    });
    $('.chan-hop .nut:last-child', bm).textContent = t('ho-so.nhap');
  }

  // =====================================================================
  //  THỐNG KÊ & THÀNH TÍCH
  // =====================================================================
  function thongKe() {
    const chau = new Set(D.quocGia.map((q) => QuocGia.tim(q.ma, langue)?.chau).filter(Boolean));
    return {
      web: D.web.length, phim: D.phim.length, anh: soAnh, album: D.album.length, qg: D.quocGia.length, chau: chau.size,
      phim10: D.phim.filter((p) => +p.diem >= 10).length,
      nhanXet: D.phim.filter((p) => (p.ghiChu || '').trim().length >= 20).length,
      giai: D.giai.length, giaiNhat: D.giai.filter((g) => g.hang === 'nhat' || g.hang === 'dac-biet').length,
      mucTao: D.muc.length, mucGhi: D.muc.reduce((n, x) => n + x.muc.length, 0),
      toanDien: [D.web.length, D.phim.length, soAnh, D.quocGia.length].filter((n) => n > 0).length,
    };
  }
  const THANH_TICH = [
    ['web1', '📄', 'web', 1], ['web10', '📰', 'web', 10], ['web50', '🗞️', 'web', 50], ['web100', '🏛️', 'web', 100],
    ['phim1', '🎟️', 'phim', 1], ['phim10', '🍿', 'phim', 10], ['phim50', '🎞️', 'phim', 50], ['phim100', '📽️', 'phim', 100],
    ['kiet-tac', '🌟', 'phim10', 1], ['ngoi-but', '🖋️', 'nhanXet', 10],
    ['anh1', '📸', 'anh', 1], ['anh100', '🖼️', 'anh', 100], ['album5', '📚', 'album', 5],
    ['qg1', '🛂', 'qg', 1], ['qg5', '🧭', 'qg', 5], ['qg10', '🗺️', 'qg', 10], ['qg25', '✈️', 'qg', 25], ['qg50', '🌐', 'qg', 50],
    ['chau3', '🏔️', 'chau', 3], ['chau6', '🌍', 'chau', 6], ['toan-dien', '💎', 'toanDien', 4],
    ['giai1', '🎖️', 'giai', 1], ['giai5', '🏅', 'giai', 5], ['giai10', '🏆', 'giai', 10], ['giai-vang', '🥇', 'giaiNhat', 1],
    ['sang-tao', '🧩', 'mucTao', 1], ['suu-tam', '🗂️', 'mucGhi', 25],
  ];
  function thanhTich() {
    const s = thongKe();
    return THANH_TICH.map(([id, bieu, k, muc]) => ({ id, bieu, k, muc, gt: Math.min(s[k], muc), mo: s[k] >= muc }));
  }
  function capDo() {
    const s = thongKe(), tt = thanhTich().filter((x) => x.mo).length;
    const diem = s.web + s.phim * 2 + Math.floor(s.anh / 5) + s.qg * 5 + s.giai * 8 + s.mucGhi + tt * 10;
    const BUOC = 40;
    return { diem, cap: Math.floor(diem / BUOC) + 1, trongCap: diem % BUOC, buoc: BUOC };
  }

  // =====================================================================
  //  TỔNG QUAN
  // =====================================================================
  function veTongQuan(m) {
    const p = actuel(), s = thongKe(), tt = thanhTich(), cd = capDo();
    const gan = [
      ...D.web.map((x) => ({ ngay: x.ngay, bieu: '📖', chu: esc(x.tieuDe || x.url), loai: t('tab.web') })),
      ...D.phim.map((x) => ({ ngay: x.ngay, bieu: '🎬', chu: `${esc(x.ten)} · <b>${fmtSo(+x.diem)}</b>/10`, loai: t('tab.phim') })),
      ...D.quocGia.map((x) => { const q = QuocGia.tim(x.ma, langue); return { ngay: x.ngay, bieu: q ? htmlCo(q.ma) : '🌏', chu: esc(q?.ten || x.ma), loai: t('tab.du-lich') }; }),
      ...D.album.map((x) => ({ ngay: x.ngay, bieu: '📷', chu: esc(x.ten), loai: t('tab.album') })),
      ...D.muc.flatMap((m) => m.muc.map((x) => ({ ngay: x.ngay, bieu: esc(m.bieu), chu: esc(tieuDeMuc(m, x)), loai: esc(m.ten) }))),
      ...D.giai.map((x) => ({ ngay: x.ngay, bieu: HANG_GIAI[x.hang] || '🏅', chu: `${esc(x.ten)} · ${t('hang.' + x.hang)}`, loai: t('tab.giai') })),
    ].sort((a, b) => (b.ngay || '').localeCompare(a.ngay || '')).slice(0, 8);
    const top = [...D.phim].sort((a, b) => b.diem - a.diem).slice(0, 3);
    m.innerHTML = `
      <section class="chao kinh">
        <div><p class="nhat">${fmtNgay(homNay())}</p><h1>${t('tq.chao', { ten: esc(p.ten) })}</h1><p>${t('tq.cau')}</p></div>
        <a class="cap-nho" href="#/thanh-tich" aria-label="${t('tt.cap', { n: cd.cap })}"><span>${t('tt.cap-ngan')}</span><b>${cd.cap}</b></a>
      </section>
      <div class="so-lieu">
        ${[['web', '📖', s.web], ['phim', '🎬', s.phim], ['album', '📷', s.anh, 'tq.anh'], ['du-lich', '🌏', s.qg, 'tq.qg'], ['giai', '🥇', s.giai, 'tq.giai'], ['thanh-tich', '🏆', `${tt.filter((x) => x.mo).length}/${tt.length}`]].map(([k, b, n, nhan]) =>
          `<a class="the-so kinh" href="#/${k}"><span class="b" aria-hidden="true">${b}</span><span class="so">${n}</span><span class="nhan">${t(nhan || 'tab.' + k)}</span></a>`).join('')}
      </div>
      <div class="hai-cot">
        <section class="khoi kinh"><h2>${t('tq.gan-day')}</h2>
          ${gan.length ? `<ul class="dong-thoi-gian">${gan.map((g) => `<li><span class="ngay">${fmtNgay(g.ngay)}</span><span aria-hidden="true">${g.bieu}</span><span><span class="an-di">${g.loai} : </span>${g.chu}</span></li>`).join('')}</ul>` : `<p class="nhat">${t('tq.trong')}</p>`}
        </section>
        <section class="khoi kinh"><h2>${t('tq.top')}</h2>
          ${top.length ? `<ol class="top-nho">${top.map((x, i) => `<li><span aria-hidden="true">${['🥇', '🥈', '🥉'][i]}</span><span>${esc(x.ten)}</span><b>${fmtSo(+x.diem)}</b></li>`).join('')}</ol>` : `<p class="nhat">${t('phim.trong')}</p>`}
          <h2 class="mt">${t('tq.moi-mo')}</h2>
          <div class="huy-nho">${tt.filter((x) => x.mo).slice(-6).reverse().map((x) => `<span title="${t('tt.' + x.id)}" role="img" aria-label="${t('tt.' + x.id)}">${x.bieu}</span>`).join('') || `<p class="nhat">${t('tt.chua')}</p>`}</div>
        </section>
      </div>`;
  }

  // =====================================================================
  //  WEB ĐÃ ĐỌC
  // =====================================================================
  const bo = { web: { tim: '', sx: 'moi', the: '' }, phim: { tim: '', sx: 'diem', loai: '' }, giai: { lv: '' } };
  function veWeb(m) {
    const b = bo.web;
    const tags = [...new Set(D.web.flatMap((x) => x.the || []))].sort();
    m.innerHTML = `
      <div class="thanh-cong-cu">
        <h1>📖 ${t('tab.web')} <span class="dem">${D.web.length}</span></h1>
        <label class="an-nhan"><span class="an-di">${t('tim')}</span><input type="search" class="tim" id="w-tim" placeholder="${t('tim')}…" value="${esc(b.tim)}"></label>
        <label class="an-nhan"><span class="an-di">${t('sap-xep')}</span><select class="loc" id="w-sx">
          ${['moi', 'cu', 'sao', 'ten'].map((k) => `<option value="${k}" ${b.sx === k ? 'selected' : ''}>${t('sx.' + k)}</option>`).join('')}</select></label>
        ${tags.length ? `<label class="an-nhan"><span class="an-di">${t('the')}</span><select class="loc" id="w-the"><option value="">${t('moi-the')}</option>
          ${tags.map((x) => `<option ${b.the === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>` : ''}
        <button class="nut" id="w-them">＋ ${t('web.them')}</button>
      </div>
      <div class="danh-sach" id="w-ds"></div>`;
    const veDs = () => {
      const q = b.tim.toLowerCase();
      let ds = D.web.filter((x) => (!b.the || (x.the || []).includes(b.the)) && (!q || [x.tieuDe, x.url, x.ghiChu, ...(x.the || [])].join(' ').toLowerCase().includes(q)));
      ds.sort({ moi: (a, c) => (c.ngay || '').localeCompare(a.ngay || ''), cu: (a, c) => (a.ngay || '').localeCompare(c.ngay || ''), sao: (a, c) => (c.sao || 0) - (a.sao || 0), ten: (a, c) => (a.tieuDe || a.url).localeCompare(c.tieuDe || c.url, langue) }[b.sx]);
      $('#w-ds').innerHTML = ds.length ? ds.map((x) => {
        let mien = ''; try { mien = new URL(x.url).hostname.replace(/^www\./, ''); } catch (e) { mien = x.url; }
        return `<article class="muc-web kinh">
          <span class="bieu-tuong" aria-hidden="true">${esc((mien[0] || '?').toUpperCase())}</span>
          <div class="than">
            <h2><a class="tieu-de" href="${esc(/^https?:\/\//i.test(x.url) ? x.url : 'https://' + x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.tieuDe || mien)}</a></h2>
            <div class="mien">${esc(mien)} · ${fmtNgay(x.ngay)} ${htmlSao(x.sao)}</div>
            ${x.ghiChu ? `<p class="ghi-chu">${esc(x.ghiChu)}</p>` : ''}
            ${(x.the || []).map((g) => `<span class="nhan-the">${esc(g)}</span>`).join('')}${htmlTepHien(x)}
          </div>
          <div class="hanh-dong">
            <button class="nut-icon" data-sua="${x.id}" aria-label="${t('sua')} : ${esc(x.tieuDe || mien)}">✎</button>
            <button class="nut-icon" data-xoa="${x.id}" aria-label="${t('xoa')} : ${esc(x.tieuDe || mien)}">🗑</button>
          </div></article>`;
      }).join('') : trong('📖', D.web.length ? t('khong-thay') : t('web.trong'));
      $$('[data-sua]', m).forEach((n) => n.addEventListener('click', () => hopWeb(D.web.find((x) => x.id === n.dataset.sua))));
      $$('[data-xoa]', m).forEach((n) => n.addEventListener('click', () => xacNhan(t('xoa-hoi'), () => { D.web = boTep(D.web, (x) => x.id === n.dataset.xoa); luu(); ve(); })));
    };
    $('#w-tim').addEventListener('input', (e) => { b.tim = e.target.value; veDs(); });
    $('#w-sx').addEventListener('change', (e) => { b.sx = e.target.value; veDs(); });
    $('#w-the')?.addEventListener('change', (e) => { b.the = e.target.value; veDs(); });
    $('#w-them').addEventListener('click', () => hopWeb());
    veDs();
  }
  function hopWeb(x) {
    moHop(x ? t('web.sua') : t('web.them'), `
      <label>${t('web.url')}<input name="url" type="url" required placeholder="https://…" value="${esc(x?.url || '')}"></label>
      <label>${t('web.tieu-de')}<input name="tieuDe" value="${esc(x?.tieuDe || '')}"></label>
      <div class="hang-truong">
        <label>${t('ngay-doc')}<input name="ngay" type="date" value="${esc(x?.ngay || homNay())}"></label>
        <label>${t('the')} <small>(${t('the.goi-y')})</small><input name="the" value="${esc((x?.the || []).join(', '))}"></label>
      </div>
      ${htmlChonSao('sao', x?.sao || 0)}
      <label>${t('ghi-chu')}<textarea name="ghiChu">${esc(x?.ghiChu || '')}</textarea></label>`, (f) => {
      const o = { id: x?.id || uid(), url: f.url.trim(), tieuDe: f.tieuDe.trim(), ngay: f.ngay || homNay(), sao: +f.sao || 0, ghiChu: f.ghiChu.trim(), the: f.the.split(',').map((s) => s.trim()).filter(Boolean), tep: f.__tep };
      if (x) Object.assign(x, o); else D.web.push(o);
      luu(); ve(); toast(t('da-luu'));
    }, undefined, { tep: x?.tep || [] });
  }

  // =====================================================================
  //  PHIM ĐÃ XEM + XẾP HẠNG
  // =====================================================================
  const LOAI_PHIM = ['phim', 'series', 'hoat-hinh', 'tai-lieu'];
  function vePhim(m) {
    const b = bo.phim;
    const tb = D.phim.length ? D.phim.reduce((s, x) => s + +x.diem, 0) / D.phim.length : 0;
    const xep = [...D.phim].sort((a, c) => c.diem - a.diem || (c.ngay || '').localeCompare(a.ngay || ''));
    const hang = new Map(xep.map((x, i) => [x.id, i + 1]));
    const top = xep.slice(0, 3);
    m.innerHTML = `
      <div class="thanh-cong-cu">
        <h1>🎬 ${t('tab.phim')} <span class="dem">${D.phim.length}</span></h1>
        <label class="an-nhan"><span class="an-di">${t('tim')}</span><input type="search" class="tim" id="p-tim" placeholder="${t('tim')}…" value="${esc(b.tim)}"></label>
        <label class="an-nhan"><span class="an-di">${t('phim.loai')}</span><select class="loc" id="p-loai"><option value="">${t('phim.moi-loai')}</option>
          ${LOAI_PHIM.map((k) => `<option value="${k}" ${b.loai === k ? 'selected' : ''}>${t('loai.' + k)}</option>`).join('')}</select></label>
        <label class="an-nhan"><span class="an-di">${t('sap-xep')}</span><select class="loc" id="p-sx">
          ${['diem', 'moi', 'ten', 'nam'].map((k) => `<option value="${k}" ${b.sx === k ? 'selected' : ''}>${t('sx.' + k)}</option>`).join('')}</select></label>
        <button class="nut" id="p-them">＋ ${t('phim.them')}</button>
      </div>
      ${top.length ? `<section aria-label="${t('phim.bang-vang')}" class="buc-vinh-danh">
        ${[1, 0, 2].filter((i) => top[i]).map((i) => `<div class="buc kinh hang-${i + 1}">
          <div class="huy-chuong" aria-hidden="true">${['🥇', '🥈', '🥉'][i]}</div><span class="an-di">${t('phim.hang', { n: i + 1 })}</span>
          <div class="ten">${esc(top[i].ten)}</div><div class="nhat nho">${top[i].nam || ''} · ${t('loai.' + (top[i].loai || 'phim'))}</div>
          <div class="diem">${fmtSo(+top[i].diem)}<small>/10</small></div></div>`).join('')}
      </section>
      <p class="nhat">${t('phim.tb', { n: fmtSo(tb), so: D.phim.length })}</p>` : ''}
      <div class="kinh cuon-bang" id="p-bang"></div>`;
    const veBang = () => {
      const q = b.tim.toLowerCase();
      const ds = xep.filter((x) => (!b.loai || (x.loai || 'phim') === b.loai) && (!q || [x.ten, x.ghiChu, x.nam].join(' ').toLowerCase().includes(q)));
      if (b.sx === 'moi') ds.sort((a, c) => (c.ngay || '').localeCompare(a.ngay || ''));
      if (b.sx === 'ten') ds.sort((a, c) => a.ten.localeCompare(c.ten, langue));
      if (b.sx === 'nam') ds.sort((a, c) => (+c.nam || 0) - (+a.nam || 0));
      $('#p-bang').innerHTML = ds.length ? `<table class="bang-xep-hang">
        <caption class="an-di">${t('phim.bang')}</caption>
        <thead><tr><th scope="col">#</th><th scope="col">${t('phim.ten')}</th><th scope="col">${t('phim.diem')}</th><th scope="col">${t('ngay-xem')}</th><th scope="col"><span class="an-di">${t('hanh-dong')}</span></th></tr></thead>
        <tbody>${ds.map((x) => `<tr>
          <td class="hang">${hang.get(x.id)}</td>
          <td><b>${esc(x.ten)}</b> <span class="loai">${x.nam ? esc(x.nam) + ' · ' : ''}${t('loai.' + (x.loai || 'phim'))}</span>${x.ghiChu ? `<p class="ghi-chu">${esc(x.ghiChu)}</p>` : ''}${htmlTepHien(x)}</td>
          <td><div class="thanh-diem"><span class="vach" aria-hidden="true"><i style="width:${x.diem * 10}%"></i></span><b>${fmtSo(+x.diem)}</b></div></td>
          <td class="nhat">${fmtNgay(x.ngay)}</td>
          <td class="hanh-dong"><button class="nut-icon" data-sua="${x.id}" aria-label="${t('sua')} : ${esc(x.ten)}">✎</button><button class="nut-icon" data-xoa="${x.id}" aria-label="${t('xoa')} : ${esc(x.ten)}">🗑</button></td>
        </tr>`).join('')}</tbody></table>` : trong('🎬', D.phim.length ? t('khong-thay') : t('phim.trong'));
      $$('[data-sua]', m).forEach((n) => n.addEventListener('click', () => hopPhim(D.phim.find((x) => x.id === n.dataset.sua))));
      $$('[data-xoa]', m).forEach((n) => n.addEventListener('click', () => xacNhan(t('xoa-hoi'), () => { D.phim = boTep(D.phim, (x) => x.id === n.dataset.xoa); luu(); ve(); })));
    };
    $('#p-tim').addEventListener('input', (e) => { b.tim = e.target.value; veBang(); });
    $('#p-loai').addEventListener('change', (e) => { b.loai = e.target.value; veBang(); });
    $('#p-sx').addEventListener('change', (e) => { b.sx = e.target.value; veBang(); });
    $('#p-them').addEventListener('click', () => hopPhim());
    veBang();
  }
  function hopPhim(x) {
    moHop(x ? t('phim.sua') : t('phim.them'), `
      <label>${t('phim.ten')}<input name="ten" required value="${esc(x?.ten || '')}"></label>
      <div class="hang-truong">
        <label>${t('phim.nam')}<input name="nam" type="number" min="1880" max="2100" value="${esc(x?.nam || '')}"></label>
        <label>${t('phim.loai')}<select name="loai">${LOAI_PHIM.map((k) => `<option value="${k}" ${(x?.loai || 'phim') === k ? 'selected' : ''}>${t('loai.' + k)}</option>`).join('')}</select></label>
      </div>
      <label>${t('phim.diem-ca-nhan')}<span class="diem-truot"><input name="diem" type="range" min="0.5" max="10" step="0.5" value="${x?.diem || 7}"><output aria-live="polite"></output></span></label>
      <label>${t('ngay-xem')}<input name="ngay" type="date" value="${esc(x?.ngay || homNay())}"></label>
      <label>${t('phim.nhan-xet')}<textarea name="ghiChu">${esc(x?.ghiChu || '')}</textarea></label>`, (f) => {
      const o = { id: x?.id || uid(), ten: f.ten.trim(), nam: f.nam, loai: f.loai, diem: +f.diem, ngay: f.ngay || homNay(), ghiChu: f.ghiChu.trim(), tep: f.__tep };
      const truoc = thanhTich().filter((y) => y.mo).length;
      if (x) Object.assign(x, o); else D.phim.push(o);
      luu(); ve(); baoThanhTich(truoc);
    }, undefined, { tep: x?.tep || [] });
  }
  function baoThanhTich(truoc) {
    const mo = thanhTich().filter((y) => y.mo);
    if (mo.length > truoc) { const m = mo[mo.length - 1]; toast(`${m.bieu} ${t('tt.moi')} : ${t('tt.' + m.id)}`); } else toast(t('da-luu'));
  }

  // =====================================================================
  //  ALBUM ẢNH
  // =====================================================================
  const demMedia = (ls) => { const v = ls.filter((x) => x.loai === 'video').length, a = ls.length - v; return [a || !v ? t('album.so-anh', { n: a }) : '', v ? t('album.so-video', { n: v }) : ''].filter(Boolean).join(' · '); };
  async function veAlbum(m) {
    m.innerHTML = `
      <div class="thanh-cong-cu"><h1>📷 ${t('tab.album')} <span class="dem">${D.album.length}</span></h1>
        <button class="nut" id="a-them">＋ ${t('album.them')}</button></div>
      <div class="luoi" id="a-luoi"></div>`;
    $('#a-them').addEventListener('click', () => hopAlbum());
    const luoi = $('#a-luoi');
    if (!D.album.length) { luoi.outerHTML = trong('📷', t('album.trong')); return; }
    const ds = [...D.album].sort((a, b) => (b.ngay || '').localeCompare(a.ngay || ''));
    const anhTheo = {};
    for (const a of ds) anhTheo[a.id] = Anh.theoAlbum(a.id);
    if (!luoi.isConnected) return;
    luoi.innerHTML = ds.map((a) => {
      const ls = anhTheo[a.id], bia = ls.find((x) => x.id === a.bia) || ls[0];
      return `<a class="the-album kinh" href="#/album/${a.id}">
        <div class="bia" aria-hidden="true">${bia ? htmlAnh({ ...bia, dai: 0 }) : '📷'}</div>
        <div class="chu"><h2>${esc(a.ten)}</h2><p class="nhat nho">${fmtNgay(a.ngay)} · ${demMedia(ls)}</p></div></a>`;
    }).join('');
  }
  function hopAlbum(x) {
    moHop(x ? t('album.sua') : t('album.them'), `
      <label>${t('album.ten')}<input name="ten" required value="${esc(x?.ten || '')}"></label>
      <label>${t('ngay')}<input name="ngay" type="date" value="${esc(x?.ngay || homNay())}"></label>
      <label>${t('album.mo-ta')}<textarea name="moTa">${esc(x?.moTa || '')}</textarea></label>`, (f) => {
      const o = { ten: f.ten.trim(), ngay: f.ngay || homNay(), moTa: f.moTa.trim() };
      if (x) { Object.assign(x, o); luu(); ve(); } else { const id = uid(); D.album.push({ id, ...o }); luu(); location.hash = '#/album/' + id; }
      toast(t('da-luu'));
    });
  }
  let dsXem = [], viTri = 0, nutTruoc = null;
  async function veMotAlbum(m, id) {
    const al = D.album.find((a) => a.id === id);
    if (!al) { location.hash = '#/album'; return; }
    m.innerHTML = `
      <a class="quay-lai" href="#/album">← ${t('tab.album')}</a>
      <div class="thanh-cong-cu"><h1>${esc(al.ten)}</h1>
        <button class="nut nhe" id="al-sua">✎ ${t('sua')}</button><button class="nut nguy" id="al-xoa">🗑 ${t('xoa')}</button></div>
      <p class="nhat">${fmtNgay(al.ngay)}${al.moTa ? ' · ' + esc(al.moTa) : ''}</p>
      <label class="vung-tha kinh" id="vung-tha">
        <span aria-hidden="true">⬆</span> ${t('album.tha')}
        <input type="file" id="tep-anh" accept="image/*,video/*" multiple class="an-di">
      </label>
      <div class="luoi-anh" id="luoi-anh"></div>`;
    $('#al-sua').addEventListener('click', () => hopAlbum(al));
    $('#al-xoa').addEventListener('click', () => xacNhan(t('album.xoa-hoi'), async () => {
      const cu = Anh.theoAlbum(id).map((a) => a.id);
      D.anh = D.anh.filter((a) => a.albumId !== id); await Tep.xoa(...cu);
      D.album = D.album.filter((a) => a.id !== id);
      D.quocGia.forEach((q) => { if (q.albumId === id) q.albumId = ''; });
      luu(); location.hash = '#/album';
    }));
    const vt = $('#vung-tha');
    const themTep = async (files) => {
      const ls = [...files].filter((f) => Media.laAnh(f) || Media.laVideo(f));
      if (!ls.length) return;
      const truoc = thanhTich().filter((y) => y.mo).length, thuTu = Date.now();
      toast(t('album.dang-them', { n: ls.length }));
      const them = async (f, i) => {
        try {
          const video = Media.laVideo(f), r = video ? await chuanBiVideo(f) : await Media.anh(f);
          if (!r) return;
          await Anh.them({ id: uid(), albumId: id, chuThich: f.name.replace(/\.[^.]+$/, ''), ngay: homNay(), thuTu: thuTu + i, ...(video ? { loai: 'video', dai: r.dai || 0 } : {}) }, r.blob, r.mini);
          luu();
          if (luoi.isConnected) veLuoi(); else if (duongDan().id === id && !hop.open) ve();
        } catch (e) { toast(t('album.loi')); }
      };
      const ds = ls.map((f, i) => [f, i]);
      await Media.songSong(ds.filter(([f]) => !Media.laVideo(f)), Media.THO, ([f, i]) => them(f, i)); // photos d'abord
      for (const [f, i] of ds) if (Media.laVideo(f)) await them(f, i);
      baoThanhTich(truoc);
    };
    $('#tep-anh').addEventListener('change', (e) => { const f = [...e.target.files]; e.target.value = ''; themTep(f); });
    ['dragenter', 'dragover'].forEach((ev) => vt.addEventListener(ev, (e) => { e.preventDefault(); vt.classList.add('dang-keo'); }));
    ['dragleave', 'drop'].forEach((ev) => vt.addEventListener(ev, () => vt.classList.remove('dang-keo')));
    vt.addEventListener('drop', (e) => { e.preventDefault(); themTep(e.dataTransfer.files); });
    const luoi = $('#luoi-anh');
    function veLuoi() {
      const ls = Anh.theoAlbum(id);
      dsXem = ls;
      const g = luoi;
      g.innerHTML = ls.length ? ls.map((a, i) => `<figure class="o-anh">
          <button class="mo-anh" data-i="${i}" aria-label="${t(a.loai === 'video' ? 'video.xem' : 'album.xem')} : ${esc(a.chuThich || i + 1)}">${htmlAnh(a, a.chuThich)}</button>
          <div class="nut-anh">
            <button data-bia="${a.id}" aria-label="${t('album.lam-bia')}" title="${t('album.lam-bia')}" ${al.bia === a.id ? 'aria-pressed="true"' : ''}>★</button>
            <button data-chu="${a.id}" aria-label="${t('album.chu-thich')}" title="${t('album.chu-thich')}">✎</button>
            <button data-xoa-anh="${a.id}" aria-label="${t('xoa')}" title="${t('xoa')}">🗑</button>
          </div></figure>`).join('') : `<p class="nhat">${t('album.chua-anh')}</p>`;
      $$('.mo-anh', g).forEach((b) => b.addEventListener('click', () => moXem(+b.dataset.i, b)));
      $$('[data-bia]', g).forEach((b) => b.addEventListener('click', () => { al.bia = b.dataset.bia; luu(); veLuoi(); toast(t('da-luu')); }));
      $$('[data-chu]', g).forEach((b) => b.addEventListener('click', () => {
        const a = ls.find((x) => x.id === b.dataset.chu);
        moHop(t('album.chu-thich'), `<label>${t('album.chu-thich')}<input name="c" value="${esc(a.chuThich)}"></label>`, async (f) => { a.chuThich = f.c.trim(); luu(); veLuoi(); });
      }));
      $$('[data-xoa-anh]', g).forEach((b) => b.addEventListener('click', () => xacNhan(t('album.xoa-anh'), async () => {
        await Anh.xoa(b.dataset.xoaAnh); luu(); veLuoi();
      })));
    }
    veLuoi();
  }
  const xem = $('#xem-anh');
  function moXem(i, nut) { nutTruoc = nut; viTri = i; xem.hidden = false; capNhatXem(); $('.dong', xem).focus(); document.body.style.overflow = 'hidden'; }
  const anhLon = $('#anh-lon'), phimLon = $('#phim-lon');
  let urlXem = null;
  const doiUrl = (blob) => { const cu = urlXem; urlXem = blob ? URL.createObjectURL(blob) : null; if (cu) URL.revokeObjectURL(cu); return urlXem; };
  const dungPhim = () => { phimLon.pause(); phimLon.removeAttribute('src'); phimLon.removeAttribute('poster'); phimLon.load(); };
  function capNhatXem() {
    const a = dsXem[viTri]; if (!a) return;
    const video = a.loai === 'video', dung = () => dsXem[viTri] === a && !xem.hidden, nho = urlMini.get(a.id);
    dungPhim(); anhLon.removeAttribute('src'); doiUrl(null);
    anhLon.hidden = video; phimLon.hidden = !video;
    if (video) {
      if (nho) phimLon.poster = nho;
      phimLon.setAttribute('aria-label', a.chuThich || t('video.xem'));
      (async () => {
        const rec = await idb.lay(a.id).catch(() => null);
        if (!dung()) return;
        if (rec) phimLon.src = doiUrl(rec.blob);
        else { try { const u = await Cloud.diaChiTam(a.id); if (dung()) phimLon.src = u; } catch (e) { if (dung()) toast(t('tep.mat')); return; } }
        if (dung()) phimLon.play().catch(() => {});
      })();
    } else {
      // La miniature s'affiche tout de suite, la photo entière la remplace dès qu'elle est prête.
      anhLon.alt = a.chuThich || '';
      if (nho) anhLon.src = nho;
      Tep.lay(a.id).then((rec) => {
        if (!dung()) return;
        if (rec) anhLon.src = doiUrl(rec.blob); else toast(t('tep.mat'));
        const sau = dsXem[(viTri + 1) % dsXem.length]; if (sau !== a && sau.loai !== 'video') Tep.lay(sau.id);
      });
    }
    $('#chu-anh').textContent = `${a.chuThich || ''} — ${viTri + 1}/${dsXem.length}`;
    xem.setAttribute('aria-label', a.chuThich || t(video ? 'video.xem' : 'album.xem'));
    $('.lui', xem).hidden = $('.toi', xem).hidden = dsXem.length < 2;
    $('.dong', xem).setAttribute('aria-label', t('dong')); $('.lui', xem).setAttribute('aria-label', t('album.truoc')); $('.toi', xem).setAttribute('aria-label', t('album.sau'));
  }
  phimLon.addEventListener('error', () => { if (!xem.hidden && phimLon.getAttribute('src')) toast(t('video.khong-doc')); });
  function dongXem() { xem.hidden = true; dungPhim(); anhLon.removeAttribute('src'); doiUrl(null); document.body.style.overflow = ''; nutTruoc?.focus(); }
  const buoc = (d) => { viTri = (viTri + d + dsXem.length) % dsXem.length; capNhatXem(); };
  xem.addEventListener('click', (e) => {
    const hd = e.target.closest('[data-hd]')?.dataset.hd;
    if (hd === 'dong-anh' || e.target === xem) dongXem(); else if (hd === 'anh-truoc') buoc(-1); else if (hd === 'anh-sau') buoc(1);
  });
  document.addEventListener('keydown', (e) => {
    if (xem.hidden) return;
    if (e.key === 'Escape') dongXem(); else if (e.target === phimLon && /^Arrow/.test(e.key)) return; else if (e.key === 'ArrowLeft') buoc(-1); else if (e.key === 'ArrowRight') buoc(1);
    else if (e.key === 'Tab') { const ns = $$('button, video', xem).filter((n) => !n.hidden); const i = ns.indexOf(document.activeElement); e.preventDefault(); ns[(i + (e.shiftKey ? -1 : 1) + ns.length) % ns.length].focus(); }
  });

  // =====================================================================
  //  DU LỊCH
  // =====================================================================
  function veDuLich(m) {
    const ds = QuocGia.danhSach(langue);
    const da = new Map(D.quocGia.map((q) => [q.ma, q]));
    const tong = ds.length;
    m.innerHTML = `
      <div class="thanh-cong-cu"><h1>🌏 ${t('tab.du-lich')} <span class="dem">${D.quocGia.length}/${tong}</span></h1>
        <button class="nut" id="q-them">＋ ${t('qg.them')}</button></div>
      <div class="tien-do">
        <div class="kinh the-tien-do tong"><span class="ten-chau">${t('qg.the-gioi')}</span><span class="so">${fmtSo(D.quocGia.length / tong * 100)} %</span>
          <span class="vach-tien-do" aria-hidden="true"><i style="width:${D.quocGia.length / tong * 100}%"></i></span></div>
        ${QuocGia.chau.map((c) => { const n = D.quocGia.filter((q) => QuocGia.tim(q.ma, langue)?.chau === c).length, s = QuocGia.soTheoChau(c); return `
          <div class="kinh the-tien-do"><span class="ten-chau">${t('chau.' + c)}</span><span class="so">${n}<small>/${s}</small></span>
          <span class="vach-tien-do" aria-hidden="true"><i style="width:${n / s * 100}%"></i></span></div>`; }).join('')}
      </div>
      <details class="kinh khoi ban-do"><summary>${t('qg.ban-do')}</summary>
        ${QuocGia.chau.map((c) => `<h2 class="nho-h">${t('chau.' + c)}</h2><div class="ban-do-co">${ds.filter((q) => q.chau === c).map((q) =>
          `<button class="${da.has(q.ma) ? 'da-den' : ''}" data-ma="${q.ma}" title="${esc(q.ten)}" aria-label="${esc(q.ten)}${da.has(q.ma) ? ' — ' + t('qg.da-den') : ''}">${htmlCo(q.ma)}</button>`).join('')}</div>`).join('')}
      </details>
      <div class="luoi" id="q-ds"></div>`;
    $('#q-them').addEventListener('click', () => hopQG());
    $$('.ban-do-co button', m).forEach((b) => b.addEventListener('click', () => hopQG(da.get(b.dataset.ma), b.dataset.ma)));
    const ls = [...D.quocGia].sort((a, b) => (b.ngay || '').localeCompare(a.ngay || ''));
    $('#q-ds').outerHTML = ls.length ? `<div class="luoi" id="q-ds">${ls.map((x) => {
      const q = QuocGia.tim(x.ma, langue) || { ten: x.ma, co: '🏳️', chau: '' };
      const al = D.album.find((a) => a.id === x.albumId);
      return `<article class="muc-quoc-gia kinh">
        <span class="co-lon" aria-hidden="true">${htmlCo(x.ma)}</span>
        <div class="than"><h2><a class="tieu-de" href="#/du-lich/${x.ma}">${esc(q.ten)}</a></h2>
          <div class="chu-nho">${t('chau.' + q.chau)} · ${fmtNgay(x.ngay)} ${htmlSao(x.sao)}</div>
          ${x.thanhPho ? `<p class="chu-nho">📍 ${esc(x.thanhPho)}</p>` : ''}
          ${x.ghiChu ? `<p class="ghi-chu">${esc(x.ghiChu)}</p>` : ''}
          <a class="nhan-the" href="#/du-lich/${x.ma}">🗺️ ${t('qg.xem-ban-do')}</a>${al ? `<a class="nhan-the" href="#/album/${al.id}">📷 ${esc(al.ten)}</a>` : ''}${htmlTepHien(x)}
        </div>
        <div class="hanh-dong"><button class="nut-icon" data-sua="${x.ma}" aria-label="${t('sua')} : ${esc(q.ten)}">✎</button><button class="nut-icon" data-xoa="${x.ma}" aria-label="${t('xoa')} : ${esc(q.ten)}">🗑</button></div>
      </article>`; }).join('')}</div>` : trong('🌏', t('qg.trong'));
    $$('[data-sua]', m).forEach((n) => n.addEventListener('click', () => hopQG(da.get(n.dataset.sua))));
    $$('[data-xoa]', m).forEach((n) => n.addEventListener('click', () => xacNhan(t('xoa-hoi'), () => { D.quocGia = boTep(D.quocGia, (x) => x.ma === n.dataset.xoa); luu(); ve(); })));
  }
  // ---------------------------------------------------------------------
  //  Bản đồ từng nước : các vùng được tô màu theo số thành phố đã đến
  // ---------------------------------------------------------------------
  const tachTP = (s) => [...new Set((s || '').split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean))];
  const BanDo = (() => {
    const nho = new Map();
    async function layJson(url) {
      let c = null;
      try { c = await caches.open('preciosa-ban-do'); const r = await c.match(url); if (r) return await r.json(); } catch { /* pas de cache */ }
      const r = await fetch(url);
      if (!r.ok) throw new Error('http ' + r.status);
      if (c) { try { await c.put(url, r.clone()); } catch { /* quota */ } }
      return r.json();
    }
    function vung(ma) {
      if (nho.has(ma)) return nho.get(ma);
      const p = (async () => {
        const i3 = QuocGia.iso3(ma);
        if (!i3) throw new Error('iso3');
        for (const cap of ['ADM1', 'ADM0']) {
          try {
            const meta = await layJson(`https://www.geoboundaries.org/api/current/gbOpen/${i3}/${cap}/`);
            const gj = await layJson(meta.simplifiedGeometryGeoJSON);
            if (gj?.features?.length) return { cap, features: gj.features };
          } catch { /* niveau suivant */ }
        }
        throw new Error('ban-do');
      })();
      nho.set(ma, p);
      p.catch(() => nho.delete(ma));
      return p;
    }
    // Ưu tiên thủ đô, tỉnh lỵ rồi thành phố đông dân (tránh nhầm với một làng cùng tên).
    const HANG_DIA_DANH = { PPLC: 6, PPLA: 5, PPLG: 4, PPLA2: 4, PPLA3: 3, PPLA4: 2, PPL: 1 };
    async function dinhVi(ten, ma) {
      const goc = ten.trim();
      const bo = goc.replace(/^(thành phố|thanh pho|tp\.?|tỉnh|city of|ville de|cité de|ciudad de|cidade de|città di|stadt)\s+/i, '');
      const khongDau = bo.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
      const diem = (k) => (HANG_DIA_DANH[k.feature_code] || 0) * 1e9 + (k.population || 0);
      let tot = null;
      for (const q of [...new Set([goc, bo, khongDau, khongDau.replace(/\s+/g, '')])]) {
        const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=10&countryCode=${ma}&language=${langue}&format=json`);
        if (!r.ok) throw new Error('http ' + r.status);
        for (const k of (await r.json()).results || []) if (HANG_DIA_DANH[k.feature_code] && (!tot || diem(k) > diem(tot))) tot = k;
        if (tot && HANG_DIA_DANH[tot.feature_code] >= 5) break;
      }
      if (tot) return [Math.round(tot.latitude * 1e4) / 1e4, Math.round(tot.longitude * 1e4) / 1e4];
      return 0;
    }
    return { vung, dinhVi };
  })();

  const daGiacCua = (f) => { const g = f.geometry; return !g ? [] : g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []; };
  function trongVong(x, y, v) {
    let c = false;
    for (let i = 0, j = v.length - 1; i < v.length; j = i++) {
      const [xi, yi] = v[i], [xj, yj] = v[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  const trongDaGiac = (lon, lat, p) => trongVong(lon, lat, p[0]) && !p.slice(1).some((h) => trongVong(lon, lat, h));

  // Đặt tên thành phố cạnh chấm, tránh chồng lên nhau : thử phải, trái, trên, dưới ; nếu không còn chỗ thì chỉ để chấm.
  function nhanTP(diem, P, co, W, H) {
    const hop = [], r = co * 0.32;
    const cham = diem.map((d) => { const [x, y] = P(d.lon, d.lat); return { d, x, y }; });
    cham.forEach(({ x, y }) => hop.push([x - r, y - r, x + r, y + r]));
    const de = (p, q) => p[0] < q[2] && p[2] > q[0] && p[1] < q[3] && p[3] > q[1];
    return cham.map(({ d, x, y }) => {
      const rong = [...d.ten].length * co * 0.58, cao = co;
      const thu = [[x + r * 1.6, y + cao * 0.35, 'start'], [x - r * 1.6, y + cao * 0.35, 'end'], [x, y - r * 1.8, 'middle'], [x, y + r * 1.8 + cao * 0.75, 'middle']];
      let nhan = '';
      for (const [tx, ty, neo] of thu) {
        const x1 = neo === 'start' ? tx : neo === 'end' ? tx - rong : tx - rong / 2;
        const o = [x1, ty - cao * 0.8, x1 + rong, ty + cao * 0.2];
        if (o[0] < 0 || o[2] > W || o[1] < 0 || o[3] > H || hop.some((q) => de(o, q))) continue;
        hop.push(o);
        nhan = `<text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="${neo}" stroke-width="${(co * 0.22).toFixed(1)}">${esc(d.ten)}</text>`;
        break;
      }
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}"><title>${esc(d.ten)}</title></circle>${nhan}`;
    }).join('');
  }

  function veSvgNuoc(data, diem) {
    const polys = data.features.flatMap((f, fi) => daGiacCua(f).map((p) => ({ fi, p })));
    // Vượt kinh tuyến 180 (Nga, Fiji, Mỹ…) : dời kinh độ âm sang +360 nếu bản đồ gọn hơn.
    let a = Infinity, b = -Infinity, a2 = Infinity, b2 = -Infinity;
    polys.forEach(({ p }) => p[0].forEach(([lon]) => { a = Math.min(a, lon); b = Math.max(b, lon); const l2 = lon < 0 ? lon + 360 : lon; a2 = Math.min(a2, l2); b2 = Math.max(b2, l2); }));
    const doi = b2 - a2 < b - a - 1;
    const L = (lon) => (doi && lon < 0 ? lon + 360 : lon);
    polys.forEach((o) => {
      let x1 = Infinity, x2 = -Infinity, y1 = Infinity, y2 = -Infinity;
      o.p[0].forEach(([lon, lat]) => { const l = L(lon); x1 = Math.min(x1, l); x2 = Math.max(x2, l); y1 = Math.min(y1, lat); y2 = Math.max(y2, lat); });
      Object.assign(o, { x1, x2, y1, y2, dt: (x2 - x1) * (y2 - y1) });
    });
    // Thành phố → vùng chứa nó
    const dem = data.features.map(() => []);
    diem.forEach((d) => { const o = polys.find((o) => trongDaGiac(d.lon, d.lat, o.p)); d.fi = o ? o.fi : -1; d.o = o; if (o) dem[o.fi].push(d.ten); });
    // Khung nhìn : phần đất chính, mở rộng dần tới các phần gần nó, rồi tới mọi thành phố đã đến
    const B = { ...polys.reduce((m, o) => (o.dt > m.dt ? o : m), polys[0]) };
    const chua = new Set();
    const nap = (o) => { B.x1 = Math.min(B.x1, o.x1); B.x2 = Math.max(B.x2, o.x2); B.y1 = Math.min(B.y1, o.y1); B.y2 = Math.max(B.y2, o.y2); chua.add(o); };
    for (let doiKhung = true; doiKhung;) {
      doiKhung = false;
      const m = Math.max(2, 0.25 * Math.max(B.x2 - B.x1, B.y2 - B.y1));
      polys.forEach((o) => { if (!chua.has(o) && o.x1 < B.x2 + m && o.x2 > B.x1 - m && o.y1 < B.y2 + m && o.y2 > B.y1 - m) { nap(o); doiKhung = true; } });
    }
    diem.forEach((d) => { if (d.o) nap(d.o); B.x1 = Math.min(B.x1, L(d.lon)); B.x2 = Math.max(B.x2, L(d.lon)); B.y1 = Math.min(B.y1, d.lat); B.y2 = Math.max(B.y2, d.lat); });
    const k = Math.max(0.2, Math.cos(((B.y1 + B.y2) / 2) * Math.PI / 180));
    const w = Math.max(0.01, (B.x2 - B.x1) * k), h = Math.max(0.01, B.y2 - B.y1);
    const s = Math.min(1000 / w, 1100 / h), pad = 24;
    const W = w * s + 2 * pad, H = h * s + 2 * pad;
    const P = (lon, lat) => [(L(lon) - B.x1) * k * s + pad, (B.y2 - lat) * s + pad];
    const vungTrong = (o) => o.x2 >= B.x1 - 1 && o.x1 <= B.x2 + 1 && o.y2 >= B.y1 - 1 && o.y1 <= B.y2 + 1;
    const duong = data.features.map(() => '');
    polys.filter(vungTrong).forEach(({ fi, p }) => p.forEach((v) => {
      const pts = []; let tr = null;
      v.forEach(([lon, lat]) => { const q = P(lon, lat); if (!tr || Math.abs(q[0] - tr[0]) + Math.abs(q[1] - tr[1]) > 0.9) { pts.push(q[0].toFixed(1) + ' ' + q[1].toFixed(1)); tr = q; } });
      if (pts.length > 2) duong[fi] += 'M' + pts.join('L') + 'Z';
    }));
    const co = Math.round(Math.max(W, H) / 30);
    const ten = (fi) => (data.features[fi].properties?.shapeName || '').trim();
    const svg = `<svg viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
      ${duong.map((d, fi) => d && `<path class="v lv${Math.min(3, dem[fi].length)}" fill-rule="evenodd" d="${d}"><title>${esc(ten(fi))}${dem[fi].length ? ' — ' + esc(dem[fi].join(', ')) : ''}</title></path>`).join('')}
      <g class="tp" font-size="${co}">${nhanTP(diem, P, co, W, H)}</g>
    </svg>`;
    const vung = data.cap === 'ADM1' ? dem.map((ds, fi) => ({ ten: ten(fi), ds })).filter((x) => x.ds.length).sort((p, q) => q.ds.length - p.ds.length || p.ten.localeCompare(q.ten, langue)) : [];
    return { svg, vung, tong: data.features.length };
  }

  function veMotQuocGia(m, ma) {
    const x = D.quocGia.find((q) => q.ma === ma);
    if (!x) { location.hash = '#/du-lich'; return; }
    const q = QuocGia.tim(ma, langue) || { ten: ma, chau: '' };
    document.title = `${q.ten} · Preciosa`;
    const tps = tachTP(x.thanhPho);
    m.innerHTML = `
      <a class="quay-lai" href="#/du-lich">← ${t('qg.tat-ca')}</a>
      <div class="thanh-cong-cu"><h1><span class="co-lon" aria-hidden="true">${htmlCo(ma)}</span> ${esc(q.ten)}</h1>
        <button class="nut nhe" id="q-sua">✎ ${t('sua')}</button></div>
      <p class="chu-nho tt-nuoc">${q.chau ? t('chau.' + q.chau) + ' · ' : ''}${fmtNgay(x.ngay)} ${htmlSao(x.sao)} · ${t('qg.so-tp', { n: tps.length })}<span id="q-tk"></span></p>
      <section class="kinh khoi khung-ban-do">
        <div id="q-bd" class="ban-do-nuoc" role="img" aria-label="${esc(t('qg.bd-nhan', { ten: q.ten }))}"><p class="nhat">${t('qg.bd-tai')}</p></div>
        <ul class="chu-giai" aria-hidden="true">${[0, 1, 2, 3].map((i) => `<li><i class="lv${i}"></i>${t('qg.cg-' + i)}</li>`).join('')}</ul>
        <form class="them-tp" id="q-them-tp"><label class="an-di" for="q-tp">${t('qg.them-tp')}</label>
          <input id="q-tp" class="tim" placeholder="📍 ${t('qg.them-tp')}" maxlength="60" autocomplete="off"><button class="nut">${t('qg.them-tp-nut')}</button></form>
        <ul class="ds-tp" id="q-ds-tp"></ul>
        <div id="q-vung"></div>
        <p class="nguon nhat">${t('qg.nguon')}</p>
      </section>`;
    $('#q-sua').addEventListener('click', () => hopQG(x));
    $('#q-them-tp').addEventListener('submit', (e) => {
      e.preventDefault();
      const v = $('#q-tp').value.trim();
      if (!v) return;
      const ds = tachTP(x.thanhPho);
      if (!ds.some((c) => c.toLowerCase() === v.toLowerCase())) { ds.push(v); x.thanhPho = ds.join(', '); luu(); }
      ve();
      setTimeout(() => $('#q-tp')?.focus(), 0);
    });
    capNhatBanDo(x, ma);
  }

  async function capNhatBanDo(x, ma) {
    const hop = $('#q-bd');
    if (!hop) return;
    const tps = tachTP(x.thanhPho);
    x.toaDo = x.toaDo || {};
    let doi = false;
    Object.keys(x.toaDo).forEach((c) => { if (!tps.includes(c)) { delete x.toaDo[c]; doi = true; } });
    const veDsTp = () => {
      const ul = $('#q-ds-tp');
      if (!ul) return;
      ul.innerHTML = tps.map((c) => `<li class="${x.toaDo[c] === 0 ? 'khong-thay' : ''}"><span>📍 ${esc(c)}${x.toaDo[c] === 0 ? ` <small>· ${t('qg.khong-tim')}</small>` : ''}</span><button type="button" class="nut-icon" data-bo-tp="${esc(c)}" aria-label="${esc(t('qg.xoa-tp', { ten: c }))}">✕</button></li>`).join('');
      $$('[data-bo-tp]', ul).forEach((n) => n.addEventListener('click', () => {
        x.thanhPho = tachTP(x.thanhPho).filter((c) => c !== n.dataset.boTp).join(', ');
        delete x.toaDo[n.dataset.boTp];
        luu(); ve();
      }));
    };
    veDsTp();
    if (!tps.length) $('#q-vung').innerHTML = `<p class="nhat">${t('qg.chua-tp')}</p>`;
    const thieu = tps.filter((c) => !(c in x.toaDo));
    if (thieu.length) $('#q-tk').textContent = ' · ' + t('qg.dang-tim');
    let data;
    try {
      [data] = await Promise.all([BanDo.vung(ma), (async () => {
        for (const c of thieu) { try { x.toaDo[c] = await BanDo.dinhVi(c, ma); doi = true; } catch { /* hors ligne : on réessaiera */ } }
      })()]);
    } catch {
      if (doi) luu();
      if ($('#q-bd') !== hop) return;
      $('#q-tk').textContent = '';
      hop.innerHTML = `<div class="loi-ban-do"><p class="nhat">${t('qg.bd-loi')}</p><button type="button" class="nut nhe nut-nho" id="q-thu-lai">${t('qg.bd-thu-lai')}</button></div>`;
      $('#q-thu-lai').addEventListener('click', () => { hop.innerHTML = `<p class="nhat">${t('qg.bd-tai')}</p>`; capNhatBanDo(x, ma); });
      return;
    }
    if (doi) luu();
    if ($('#q-bd') !== hop) return;
    veDsTp();
    const diem = tps.filter((c) => Array.isArray(x.toaDo[c])).map((c) => ({ ten: c, lat: x.toaDo[c][0], lon: x.toaDo[c][1] }));
    const kq = veSvgNuoc(data, diem);
    hop.innerHTML = kq.svg;
    $('#q-tk').textContent = data.cap === 'ADM1' ? ' · ' + t('qg.vung-da-den', { n: kq.vung.length, tong: kq.tong }) : '';
    if (kq.vung.length) $('#q-vung').innerHTML = `<h2 class="nho-h">${t('qg.ds-vung')}</h2><ul class="ds-vung">${kq.vung.map((v) => `<li><i class="lv${Math.min(3, v.ds.length)}" aria-hidden="true"></i><b>${esc(v.ten)}</b> <span class="nhat">${esc(v.ds.join(', '))}</span></li>`).join('')}</ul>`;
  }

  function hopQG(x, maMacDinh) {
    const ds = QuocGia.danhSach(langue);
    const da = new Set(D.quocGia.map((q) => q.ma));
    const chon = x?.ma || maMacDinh || '';
    moHop(x ? t('qg.sua') : t('qg.them'), `
      <label>${t('qg.quoc-gia')}<select name="ma" required ${x ? 'disabled' : ''}><option value="">—</option>
        ${QuocGia.chau.map((c) => `<optgroup label="${t('chau.' + c)}">${ds.filter((q) => q.chau === c).map((q) =>
          `<option value="${q.ma}" ${q.ma === chon ? 'selected' : ''} ${da.has(q.ma) && q.ma !== chon ? 'disabled' : ''}>${coEmoji ? q.co + ' ' : ''}${esc(q.ten)}</option>`).join('')}</optgroup>`).join('')}
      </select></label>
      <div class="hang-truong">
        <label>${t('qg.ngay')}<input name="ngay" type="date" value="${esc(x?.ngay || homNay())}"></label>
        <label>${t('qg.album')}<select name="albumId"><option value="">—</option>${D.album.map((a) => `<option value="${a.id}" ${x?.albumId === a.id ? 'selected' : ''}>${esc(a.ten)}</option>`).join('')}</select></label>
      </div>
      <label>${t('qg.thanh-pho')}<input name="thanhPho" value="${esc(x?.thanhPho || '')}" placeholder="${t('qg.thanh-pho-vd')}"></label>
      ${htmlChonSao('sao', x?.sao || 0)}
      <label>${t('ghi-chu')}<textarea name="ghiChu">${esc(x?.ghiChu || '')}</textarea></label>`, (f) => {
      const ma = x?.ma || f.ma;
      if (!ma) return false;
      const o = { ma, ngay: f.ngay || homNay(), albumId: f.albumId, thanhPho: f.thanhPho.trim(), sao: +f.sao || 0, ghiChu: f.ghiChu.trim(), tep: f.__tep };
      const truoc = thanhTich().filter((y) => y.mo).length;
      if (x) Object.assign(x, o); else D.quocGia.push(o);
      luu(); ve(); baoThanhTich(truoc);
    }, undefined, { tep: x?.tep || [] });
  }

  // =====================================================================
  //  THÀNH TÍCH
  // =====================================================================
  // =====================================================================
  //  GIẢI THƯỞNG
  // =====================================================================
  const HANG_GIAI = { 'dac-biet': '🏆', nhat: '🥇', nhi: '🥈', ba: '🥉', 'khuyen-khich': '🎖️', 'tham-gia': '📜' };
  const LINH_VUC = ['hoc-tap', 'the-thao', 'nghe-thuat', 'cong-viec', 'cong-dong', 'khac'];
  function veGiai(m) {
    const b = bo.giai;
    const ds = D.giai.filter((g) => !b.lv || g.linhVuc === b.lv).sort((a, c) => (c.ngay || '').localeCompare(a.ngay || ''));
    const nam = [...new Set(ds.map((g) => (g.ngay || '').slice(0, 4)))];
    const dem = (h) => D.giai.filter((g) => g.hang === h).length;
    m.innerHTML = `
      <div class="thanh-cong-cu">
        <h1>🥇 ${t('tab.giai')} <span class="dem">${D.giai.length}</span></h1>
        <label class="an-nhan"><span class="an-di">${t('giai.linh-vuc')}</span><select class="loc" id="g-lv"><option value="">${t('giai.moi-linh-vuc')}</option>
          ${LINH_VUC.map((k) => `<option value="${k}" ${b.lv === k ? 'selected' : ''}>${t('lv.' + k)}</option>`).join('')}</select></label>
        <button class="nut" id="g-them">＋ ${t('giai.them')}</button>
      </div>
      ${D.giai.length ? `<div class="tu-huy-chuong kinh" aria-label="${t('giai.tong')}">
        ${Object.keys(HANG_GIAI).map((h) => `<div><span aria-hidden="true">${HANG_GIAI[h]}</span><b>${dem(h)}</b><small>${t('hang.' + h)}</small></div>`).join('')}
      </div>` : ''}
      ${ds.length ? nam.map((y) => `<h2 class="nam-giai">${esc(y || '—')}</h2>
        <div class="luoi">${ds.filter((g) => (g.ngay || '').slice(0, 4) === y).map((g) => `
          <article class="the-giai kinh hang-${g.hang}">
            <div class="huy" aria-hidden="true">${HANG_GIAI[g.hang] || '🏅'}</div>
            <div class="than">
              <p class="hang-chu">${t('hang.' + g.hang)}</p>
              <h3>${esc(g.ten)}</h3>
              <p class="chu-nho">${g.toChuc ? esc(g.toChuc) + ' · ' : ''}${fmtNgay(g.ngay)}</p>
              <span class="nhan-the">${t('lv.' + (g.linhVuc || 'khac'))}</span>
              ${g.moTa ? `<p class="ghi-chu">${esc(g.moTa)}</p>` : ''}
              ${/^https?:\/\//i.test(g.lienKet || '') ? `<p><a href="${esc(g.lienKet)}" target="_blank" rel="noopener noreferrer">🔗 ${t('giai.xem')}</a></p>` : ''}${htmlTepHien(g)}
            </div>
            <div class="hanh-dong"><button class="nut-icon" data-sua="${g.id}" aria-label="${t('sua')} : ${esc(g.ten)}">✎</button><button class="nut-icon" data-xoa="${g.id}" aria-label="${t('xoa')} : ${esc(g.ten)}">🗑</button></div>
          </article>`).join('')}</div>`).join('') : trong('🥇', D.giai.length ? t('khong-thay') : t('giai.trong'))}`;
    $('#g-lv').addEventListener('change', (e) => { b.lv = e.target.value; ve(); });
    $('#g-them').addEventListener('click', () => hopGiai());
    $$('[data-sua]', m).forEach((n) => n.addEventListener('click', () => hopGiai(D.giai.find((x) => x.id === n.dataset.sua))));
    $$('[data-xoa]', m).forEach((n) => n.addEventListener('click', () => xacNhan(t('xoa-hoi'), () => { D.giai = boTep(D.giai, (x) => x.id === n.dataset.xoa); luu(); ve(); })));
  }
  function hopGiai(x) {
    moHop(x ? t('giai.sua') : t('giai.them'), `
      <label>${t('giai.ten')}<input name="ten" required value="${esc(x?.ten || '')}" placeholder="${t('giai.ten-vd')}"></label>
      <label>${t('giai.to-chuc')}<input name="toChuc" value="${esc(x?.toChuc || '')}"></label>
      <div class="hang-truong">
        <label>${t('giai.hang')}<select name="hang">${Object.keys(HANG_GIAI).map((h) => `<option value="${h}" ${(x?.hang || 'nhat') === h ? 'selected' : ''}>${HANG_GIAI[h]} ${t('hang.' + h)}</option>`).join('')}</select></label>
        <label>${t('giai.linh-vuc')}<select name="linhVuc">${LINH_VUC.map((k) => `<option value="${k}" ${(x?.linhVuc || 'hoc-tap') === k ? 'selected' : ''}>${t('lv.' + k)}</option>`).join('')}</select></label>
      </div>
      <label>${t('giai.ngay')}<input name="ngay" type="date" value="${esc(x?.ngay || homNay())}"></label>
      <label>${t('giai.lien-ket')}<input name="lienKet" type="url" placeholder="https://…" value="${esc(x?.lienKet || '')}"></label>
      <label>${t('giai.mo-ta')}<textarea name="moTa">${esc(x?.moTa || '')}</textarea></label>`, (f) => {
      const o = { id: x?.id || uid(), ten: f.ten.trim(), toChuc: f.toChuc.trim(), hang: f.hang, linhVuc: f.linhVuc, ngay: f.ngay || homNay(), lienKet: f.lienKet.trim(), moTa: f.moTa.trim(), tep: f.__tep };
      const truoc = thanhTich().filter((y) => y.mo).length;
      if (x) Object.assign(x, o); else D.giai.push(o);
      luu(); ve(); baoThanhTich(truoc);
    }, undefined, { tep: x?.tep || [] });
  }

  // =====================================================================
  //  RUBRIQUES PERSONNALISÉES : l'utilisateur choisit le nom, l'icône et les champs.
  //  D.muc = [{ id, ten, bieu, truong: [{ id, ten, kieu, chon: [] }], muc: [{ id, ngay, gt: { idTruong: valeur } }] }]
  // =====================================================================
  const KIEU = ['chu', 'van-ban', 'so', 'ngay', 'sao', 'lien-ket', 'chon', 'co-khong'];
  const BIEU_MUC = ['📌', '📚', '🎵', '🎮', '🍜', '🏃', '🌱', '🎨', '✍️', '🎤', '🧁', '💡', '🎁', '🐾', '🏅', '🗒️'];
  const tieuDeMuc = (m, x) => { const tr = m.truong.find((y) => y.kieu === 'chu') || m.truong[0]; return (tr && x.gt?.[tr.id]) || fmtNgay(x.ngay); };
  const bo2 = {};

  function hopMuc(m) {
    const truong = m ? m.truong : [{ id: uid(), ten: t('muc.truong-mac-dinh'), kieu: 'chu', chon: [] }];
    const dong = (tr) => `<div class="dong-truong" data-id="${tr.id || ''}">
        <label>${t('muc.ten-truong')}<input class="tr-ten" required maxlength="40" value="${esc(tr.ten || '')}"></label>
        <label>${t('muc.kieu')}<select class="tr-kieu">${KIEU.map((k) => `<option value="${k}" ${tr.kieu === k ? 'selected' : ''}>${t('kieu.' + k)}</option>`).join('')}</select></label>
        <label class="tr-chon-nhan" ${tr.kieu === 'chon' ? '' : 'hidden'}>${t('muc.lua-chon')}<input class="tr-chon" value="${esc((tr.chon || []).join(', '))}" placeholder="${t('muc.lua-chon-vd')}"></label>
        <button type="button" class="nut-icon tr-xoa" aria-label="${t('muc.xoa-truong')}">✕</button>
      </div>`;
    moHop(m ? t('muc.sua') : t('muc.tao'), `
      <p class="nhat nho">${t('muc.giai-thich')}</p>
      <label>${t('muc.ten')}<input name="ten" required maxlength="30" value="${esc(m?.ten || '')}" placeholder="${t('muc.ten-vd')}"></label>
      <fieldset class="chon-av"><legend>${t('cong.bieu-tuong')}</legend>
        ${BIEU_MUC.map((a, i) => `<label><input type="radio" name="bieu" value="${a}" ${(m ? m.bieu === a : !i) ? 'checked' : ''}><span>${a}</span></label>`).join('')}
      </fieldset>
      <fieldset class="khung-truong"><legend>${t('muc.truong')}</legend>
        <div id="ds-truong">${truong.map(dong).join('')}</div>
        <button type="button" class="nut nhe" id="them-truong">＋ ${t('muc.them-truong')}</button>
      </fieldset>`, (f) => {
      const rows = $$('.dong-truong', bm);
      if (!rows.length) { toast(t('muc.can-truong')); return false; }
      const tr = rows.map((d) => ({ id: d.dataset.id || uid(), ten: $('.tr-ten', d).value.trim(), kieu: $('.tr-kieu', d).value, chon: $('.tr-chon', d).value.split(',').map((x) => x.trim()).filter(Boolean) }));
      const o = { ten: f.ten.trim(), bieu: f.bieu || '📌', truong: tr };
      const truoc = thanhTich().filter((y) => y.mo).length;
      if (m) { Object.assign(m, o); luu(); ve(); toast(t('da-luu')); }
      else { const id = uid(); D.muc.push({ id, ...o, muc: [] }); luu(); location.hash = '#/muc/' + id; baoThanhTich(truoc); }
    });
    const ds = $('#ds-truong', bm);
    const gan = (d) => {
      $('.tr-xoa', d).addEventListener('click', () => d.remove());
      $('.tr-kieu', d).addEventListener('change', (e) => { $('.tr-chon-nhan', d).hidden = e.target.value !== 'chon'; });
    };
    $$('.dong-truong', ds).forEach(gan);
    $('#them-truong', bm).addEventListener('click', () => {
      ds.insertAdjacentHTML('beforeend', dong({ ten: '', kieu: 'chu', chon: [] }));
      const d = ds.lastElementChild; gan(d); $('.tr-ten', d).focus();
    });
  }

  function hienGiaTri(tr, v) {
    if (v === undefined || v === null || v === '') return '';
    switch (tr.kieu) {
      case 'sao': return htmlSao(+v);
      case 'ngay': return esc(fmtNgay(v));
      case 'so': return esc(fmtSo(+v, 2));
      case 'co-khong': return v === '1' || v === true ? '✓ ' + t('co') : '✗ ' + t('khong');
      case 'lien-ket': return /^https?:\/\//i.test(v) ? `<a href="${esc(v)}" target="_blank" rel="noopener noreferrer">${esc(v.replace(/^https?:\/\/(www\.)?/, '').slice(0, 40))}</a>` : esc(v);
      default: return esc(v);
    }
  }

  function veMuc(m, id) {
    const muc = D.muc.find((x) => x.id === id);
    const b = (bo2[id] ||= { tim: '', sx: 'moi' });
    const trTieuDe = muc.truong.find((y) => y.kieu === 'chu') || muc.truong[0];
    const coSao = muc.truong.find((y) => y.kieu === 'sao');
    m.innerHTML = `
      <div class="thanh-cong-cu">
        <h1><span aria-hidden="true">${esc(muc.bieu)}</span> ${esc(muc.ten)} <span class="dem">${muc.muc.length}</span></h1>
        <label class="an-nhan"><span class="an-di">${t('tim')}</span><input type="search" class="tim" id="m-tim" placeholder="${t('tim')}…" value="${esc(b.tim)}"></label>
        <label class="an-nhan"><span class="an-di">${t('sap-xep')}</span><select class="loc" id="m-sx">
          ${['moi', 'cu', 'ten'].concat(coSao ? ['sao'] : []).map((k) => `<option value="${k}" ${b.sx === k ? 'selected' : ''}>${t('sx.' + k)}</option>`).join('')}</select></label>
        <button class="nut nhe" id="m-sua-muc">⚙ ${t('muc.sua-ngan')}</button>
        <button class="nut" id="m-them">＋ ${t('muc.them-muc')}</button>
      </div>
      <div class="luoi" id="m-ds"></div>
      <p class="xoa-muc"><button class="nut nguy" id="m-xoa-muc">🗑 ${t('muc.xoa')}</button></p>`;
    const veDs = () => {
      const q = b.tim.toLowerCase();
      const ds = muc.muc.filter((x) => !q || Object.values(x.gt).join(' ').toLowerCase().includes(q));
      ds.sort({ moi: (a, c) => (c.ngay || '').localeCompare(a.ngay || ''), cu: (a, c) => (a.ngay || '').localeCompare(c.ngay || ''),
        ten: (a, c) => String(tieuDeMuc(muc, a)).localeCompare(String(tieuDeMuc(muc, c)), langue), sao: (a, c) => (+c.gt[coSao?.id] || 0) - (+a.gt[coSao?.id] || 0) }[b.sx]);
      $('#m-ds').outerHTML = ds.length ? `<div class="luoi" id="m-ds">${ds.map((x) => `
        <article class="the-muc kinh">
          <div class="dau-the"><h2>${esc(tieuDeMuc(muc, x))}</h2>
            <div class="hanh-dong"><button class="nut-icon" data-sua="${x.id}" aria-label="${t('sua')}">✎</button><button class="nut-icon" data-xoa="${x.id}" aria-label="${t('xoa')}">🗑</button></div></div>
          <p class="chu-nho">${fmtNgay(x.ngay)}</p>
          <dl>${muc.truong.filter((tr) => tr !== trTieuDe && hienGiaTri(tr, x.gt[tr.id])).map((tr) => `<div class="${tr.kieu === 'van-ban' ? 'rong' : ''}"><dt>${esc(tr.ten)}</dt><dd>${hienGiaTri(tr, x.gt[tr.id])}</dd></div>`).join('')}</dl>${htmlTepHien(x)}
        </article>`).join('')}</div>` : `<div id="m-ds">${trong(esc(muc.bieu), muc.muc.length ? t('khong-thay') : t('muc.trong'))}</div>`;
      $$('[data-sua]', m).forEach((n) => n.addEventListener('click', () => hopMucGhi(muc, muc.muc.find((x) => x.id === n.dataset.sua))));
      $$('[data-xoa]', m).forEach((n) => n.addEventListener('click', () => xacNhan(t('xoa-hoi'), () => { muc.muc = boTep(muc.muc, (x) => x.id === n.dataset.xoa); luu(); ve(); })));
    };
    $('#m-tim').addEventListener('input', (e) => { b.tim = e.target.value; veDs(); });
    $('#m-sx').addEventListener('change', (e) => { b.sx = e.target.value; veDs(); });
    $('#m-them').addEventListener('click', () => hopMucGhi(muc));
    $('#m-sua-muc').addEventListener('click', () => hopMuc(muc));
    $('#m-xoa-muc').addEventListener('click', () => xacNhan(t('muc.xoa-hoi', { ten: esc(muc.ten) }), () => { muc.muc.forEach(xoaTepCua); D.muc = D.muc.filter((x) => x.id !== muc.id); luu(); location.hash = '#/tong-quan'; }));
    veDs();
  }

  function hopMucGhi(muc, x) {
    const o = (tr) => {
      const v = x?.gt[tr.id] ?? '', n = 'f-' + tr.id;
      switch (tr.kieu) {
        case 'van-ban': return `<label>${esc(tr.ten)}<textarea name="${n}">${esc(v)}</textarea></label>`;
        case 'so': return `<label>${esc(tr.ten)}<input name="${n}" type="number" step="any" value="${esc(v)}"></label>`;
        case 'ngay': return `<label>${esc(tr.ten)}<input name="${n}" type="date" value="${esc(v)}"></label>`;
        case 'lien-ket': return `<label>${esc(tr.ten)}<input name="${n}" type="url" placeholder="https://…" value="${esc(v)}"></label>`;
        case 'sao': return htmlChonSao(n, +v || 0).replace(`<legend>${t('danh-gia')}</legend>`, `<legend>${esc(tr.ten)}</legend>`);
        case 'chon': return `<label>${esc(tr.ten)}<select name="${n}"><option value="">—</option>${tr.chon.map((c) => `<option ${c === v ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>`;
        case 'co-khong': return `<label class="hang-co"><input type="checkbox" name="${n}" value="1" ${v === '1' ? 'checked' : ''}> ${esc(tr.ten)}</label>`;
        default: return `<label>${esc(tr.ten)}<input name="${n}" maxlength="200" value="${esc(v)}"></label>`;
      }
    };
    moHop(`${esc(muc.bieu)} ${x ? t('sua') : t('muc.them-muc')}`, muc.truong.map(o).join('') + `
      <label>${t('ngay')}<input name="__ngay" type="date" value="${esc(x?.ngay || homNay())}"></label>`, (f) => {
      const gt = {};
      muc.truong.forEach((tr) => { const v = f['f-' + tr.id]; if (v !== undefined && v !== '' && !(tr.kieu === 'sao' && v === '0')) gt[tr.id] = String(v).trim(); });
      const truoc = thanhTich().filter((y) => y.mo).length;
      if (x) Object.assign(x, { gt, ngay: f.__ngay || homNay(), tep: f.__tep }); else muc.muc.push({ id: uid(), ngay: f.__ngay || homNay(), gt, tep: f.__tep });
      luu(); ve(); baoThanhTich(truoc);
    }, undefined, { tep: x?.tep || [] });
  }

  function veThanhTich(m) {
    const tt = thanhTich(), cd = capDo(), mo = tt.filter((x) => x.mo).length;
    m.innerHTML = `
      <div class="thanh-cong-cu"><h1>🏆 ${t('tab.thanh-tich')} <span class="dem">${mo}/${tt.length}</span></h1></div>
      <section class="cap-do kinh">
        <div class="vong" style="background:conic-gradient(var(--nhan) ${cd.trongCap / cd.buoc * 360}deg, var(--kinh-vien) 0)" aria-hidden="true"><span>${cd.cap}</span></div>
        <div class="than"><h2>${t('tt.cap', { n: cd.cap })}</h2>
          <p>${t('tt.diem', { n: cd.diem })} · ${t('tt.con', { n: cd.buoc - cd.trongCap })}</p>
          <p class="nhat nho">${t('tt.cach-tinh')}</p></div>
      </section>
      <div class="luoi luoi-huy">${tt.map((x) => `
        <article class="huy-hieu kinh ${x.mo ? 'mo' : 'khoa'}">
          <div class="bieu" aria-hidden="true">${x.bieu}</div>
          <h2>${t('tt.' + x.id)}</h2>
          <p>${t('tt.m.' + x.k, { n: x.muc })}</p>
          <span class="an-di">${x.mo ? t('tt.da-mo') : t('tt.chua-mo')}</span>
          ${x.mo ? '<span class="dau-tich" aria-hidden="true">✓</span>' : `<div class="vach-tien-do" role="progressbar" aria-valuemin="0" aria-valuemax="${x.muc}" aria-valuenow="${x.gt}" aria-label="${t('tt.tien-do')}"><i style="width:${x.gt / x.muc * 100}%"></i></div><p class="nho">${x.gt}/${x.muc}</p>`}
        </article>`).join('')}</div>`;
  }

  // ------------------------------------------------------------ démarrage
  // Application gardée en cache (sw.js) ; en local seulement avec ?sw, pour ne pas gêner le développement.
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || /[?&]sw/.test(location.search))) {
    window.addEventListener('load', async () => {
      try {
        const sw = navigator.serviceWorker, cu = sw.controller;
        sw.addEventListener('message', (e) => { if (e.data === 'ban-moi') toast(t('app.moi')); });
        await sw.register('sw.js');
        if (cu) (sw.controller || cu).postMessage('lam-moi');
      } catch (e) { /* l'application marche aussi sans cache */ }
    });
  }
  window.addEventListener('hashchange', () => { ve(); const m = $('#noi-dung'); if (m && actuel()) { m.focus({ preventScroll: true }); window.scrollTo(0, 0); } });
  (async () => {
    await xuLyLienThu();
    const p = actuel();
    if (p) { taiDuLieu(); if (!p.cloud && !lire('d.' + p.id, {}).anh) { D = await duLieuCu(p.id); ecrire('d.' + p.id, D); demAnh(); } }
    ve();
    if (p && p.cloud) dongBo({ imLang: true });
    if (datLaiMk) hopDoiMk(true);
  })();
})();
