// =====================================================================
//  Preciosa — nhật ký cá nhân : web đã đọc, phim đã xem (xếp hạng),
//  album ảnh, quốc gia đã đến, thành tích.
//  Hồ sơ nằm trong trình duyệt này : tên, biểu tượng, mã bí mật (đã băm).
//  Dữ liệu chữ : localStorage. Ảnh : IndexedDB (đã thu nhỏ).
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
  const fmtNgay = (d) => { if (!d) return ''; try { return new Intl.DateTimeFormat(langue, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(d + 'T12:00')); } catch (e) { return d; } };
  const fmtSo = (n, k = 1) => new Intl.NumberFormat(langue, { maximumFractionDigits: k }).format(n);

  function apDungTheme() {
    document.documentElement.dataset.theme = theme;
    document.documentElement.lang = langue;
    $('meta[name=theme-color]').content = THEMES.find((x) => x.id === theme).meta;
    $('#lien-evitement').textContent = t('evitement');
  }

  // ------------------------------------------------------------ hồ sơ (comptes)
  const AVATARS = ['💎', '🌸', '🦋', '🌙', '⭐', '🍀', '🐱', '🦊', '🌊', '🎬', '📚', '✈️', '🌻', '🐼', '🎧', '☕'];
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
  function actuel() {
    const id = lire('session', null);
    if (id === 'khach') return { id: 'khach', ten: t('khach'), avatar: '🌟', khach: true };
    return profils().find((p) => p.id === id) || null;
  }

  // ------------------------------------------------------------ dữ liệu
  const vide = () => ({ web: [], phim: [], album: [], quocGia: [], giai: [], muc: [] });
  let D = vide();
  let soAnh = 0;
  const taiDuLieu = () => { D = Object.assign(vide(), lire('d.' + actuel().id, {})); };
  const luu = () => ecrire('d.' + actuel().id, D);

  // ------------------------------------------------------------ ảnh (IndexedDB)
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
  const kho = async (mode) => (await db()).transaction('anh', mode).objectStore('anh');
  const Anh = {
    theoAlbum: async (id) => (await req((await kho('readonly')).index('album').getAll(id))).sort((a, b) => a.thuTu - b.thuTu),
    cuaChu: async (chu) => req((await kho('readonly')).index('chu').getAll(chu)),
    dem: async (chu) => req((await kho('readonly')).index('chu').count(chu)),
    lay: async (id) => req((await kho('readonly')).get(id)),
    luu: async (a) => req((await kho('readwrite')).put(a)),
    xoa: async (id) => req((await kho('readwrite')).delete(id)),
  };
  // Pièces jointes (PDF, images) des éléments : { id, chu, blob }. Les liens restent dans l'élément.
  const khoT = async (mode) => (await db()).transaction('tep', mode).objectStore('tep');
  const Tep = {
    cuaChu: async (chu) => req((await khoT('readonly')).index('chu').getAll(chu)),
    lay: async (id) => req((await khoT('readonly')).get(id)),
    luu: async (a) => req((await khoT('readwrite')).put(a)),
    xoa: async (id) => req((await khoT('readwrite')).delete(id)),
  };
  const xoaTepCua = (x) => (x?.tep || []).forEach((p) => { if (p.loai !== 'lien') Tep.xoa(p.id).catch(() => {}); });
  const boTep = (ds, laNo) => { ds.filter(laNo).forEach(xoaTepCua); return ds.filter((x) => !laNo(x)); };
  const urlAnh = new Map();
  const url = (a) => { if (!urlAnh.has(a.id)) urlAnh.set(a.id, URL.createObjectURL(a.blob)); return urlAnh.get(a.id); };
  const xoaUrl = () => { urlAnh.forEach((u) => URL.revokeObjectURL(u)); urlAnh.clear(); };
  async function demAnh() { try { soAnh = await Anh.dem(actuel().id); } catch (e) { soAnh = 0; } }

  async function nenAnh(file) {
    const u = URL.createObjectURL(file);
    try {
      const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = u; });
      const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      return await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.85));
    } finally { URL.revokeObjectURL(u); }
  }

  // ------------------------------------------------------------ thông báo
  let hen;
  function toast(s) { const b = $('#thong-bao'); b.textContent = s; b.classList.add('hien'); clearTimeout(hen); hen = setTimeout(() => b.classList.remove('hien'), 2600); }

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
    const ds = profils();
    document.title = 'Preciosa — ' + t('cong.tieu-de');
    goc.innerHTML = `
      <main class="cong" id="noi-dung">
        <div class="cong-tren">${htmlNgonNgu('nn-cong')}${htmlTheme('theme-cong')}</div>
        <section class="cong-hop kinh">
          <div class="cong-dau">
            <span class="logo-lon" aria-hidden="true">💎</span>
            <h1>Preciosa</h1>
            <p>${t('cong.cau')}</p>
          </div>
          <div class="cong-hai">
            <section aria-labelledby="h-dn">
              <h2 id="h-dn">🔑 ${t('cong.dang-nhap')}</h2>
              ${ds.length ? `<div class="ds-ho-so" role="list">${ds.map((p) => `
                <button class="ho-so kinh-nhe" role="listitem" data-id="${p.id}" aria-pressed="false">
                  <span class="av" aria-hidden="true">${esc(p.avatar)}</span><span>${esc(p.ten)}</span></button>`).join('')}</div>
                <form id="f-dn" class="f-cot" hidden>
                  <label>${t('cong.ma')}<input type="password" id="dn-ma" autocomplete="current-password" required></label>
                  <button class="nut">${t('cong.vao')}</button>
                </form>` : `<p class="nhat">${t('cong.chua-co')}</p>`}
            </section>
            <section aria-labelledby="h-tao">
              <h2 id="h-tao">✨ ${t('cong.tao')}</h2>
              <form id="f-tao" class="f-cot">
                <label>${t('cong.ten')}<input id="tao-ten" maxlength="30" autocomplete="username" required></label>
                <label>${t('cong.ma')} <small>(${t('cong.ma-min')})</small><input type="password" id="tao-ma" autocomplete="new-password" minlength="4" required></label>
                <fieldset class="chon-av"><legend>${t('cong.bieu-tuong')}</legend>
                  ${AVATARS.map((a, i) => `<label><input type="radio" name="av" value="${a}" ${i ? '' : 'checked'}><span>${a}</span></label>`).join('')}
                </fieldset>
                <button class="nut">${t('cong.tao-nut')}</button>
              </form>
            </section>
          </div>
          <div class="cong-khach">
            <button class="nut nhe" id="vao-khach">🌟 ${t('cong.khach')}</button>
            <p class="nhat nho">🔒 ${t('cong.rieng')}</p>
          </div>
        </section>
      </main>`;
    ganChung();
    let chon = null;
    $$('.ho-so').forEach((b) => b.addEventListener('click', () => {
      chon = b.dataset.id;
      $$('.ho-so').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      $('#f-dn').hidden = false; $('#dn-ma').value = ''; $('#dn-ma').focus();
    }));
    $('#f-dn')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const p = profils().find((x) => x.id === chon);
      if (!p) return;
      if ((await hacher($('#dn-ma').value, p.sel)) !== p.hash) { toast(t('cong.sai-ma')); $('#dn-ma').select(); return; }
      ecrire('session', p.id); batDau();
    });
    $('#f-tao').addEventListener('submit', async (e) => {
      e.preventDefault();
      const ten = $('#tao-ten').value.trim().slice(0, 30), ma = $('#tao-ma').value;
      if (!ten) return;
      if (ma.length < 4) { toast(t('cong.ma-min')); return; }
      if (profils().some((p) => p.ten.toLowerCase() === ten.toLowerCase())) { toast(t('cong.trung')); return; }
      const sel = uid() + uid();
      const p = { id: 'u' + uid(), ten, avatar: $('input[name=av]:checked').value, sel, hash: await hacher(ma, sel), tao: Date.now() };
      ecrire('profils', profils().concat(p));
      ecrire('session', p.id); batDau(); toast(t('cong.chao', { ten }));
    });
    $('#vao-khach').addEventListener('click', () => { ecrire('session', 'khach'); batDau(); });
  }

  async function batDau() {
    xoaUrl(); taiDuLieu(); await demAnh();
    history.replaceState(null, '', '#/tong-quan');
    ve();
  }
  function dangXuat() { effacer('session'); xoaUrl(); D = vide(); history.replaceState(null, '', location.pathname); ve(); }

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
    $('#tab-them').addEventListener('click', () => hopMuc());
    const m = $('#noi-dung');
    ({ 'tong-quan': veTongQuan, web: veWeb, phim: vePhim, album: id ? veMotAlbum : veAlbum, 'du-lich': veDuLich, giai: veGiai, muc: veMuc, 'thanh-tich': veThanhTich })[tab](m, id);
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
  const bieuTep = (p) => ({ anh: '🖼️', pdf: '📄', lien: '🔗' }[p.loai] || '📎');
  function htmlTepForm() {
    return `<fieldset class="khung-tep"><legend>📎 ${t('tep.tieu-de')}</legend>
      <ul class="ds-tep" id="ds-tep"></ul>
      <div class="them-tep">
        <label class="nut nhe nut-nho">📄 ${t('tep.them-tep')}<input type="file" id="tep-chon" accept="image/*,application/pdf,.pdf" multiple class="an-di"></label>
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
    $('#tep-chon', bm).addEventListener('change', async (e) => {
      for (const fi of [...e.target.files]) {
        const laPdf = fi.type === 'application/pdf' || /\.pdf$/i.test(fi.name), laAnh = fi.type.startsWith('image/');
        if (!laPdf && !laAnh) { toast(t('tep.sai-kieu')); continue; }
        if (fi.size > TOI_DA) { toast(t('tep.qua-lon', { ten: fi.name })); continue; }
        let blob = fi;
        if (laAnh && !/gif|svg/.test(fi.type) && (fi.type === 'image/jpeg' || fi.size > 1.5 * 1024 * 1024)) { try { blob = await nenAnh(fi); } catch (er) { blob = fi; } }
        const id = uid();
        moi.set(id, blob);
        ds.push({ id, loai: laPdf ? 'pdf' : 'anh', ten: fi.name, mime: blob.type || fi.type, kichThuoc: blob.size });
      }
      e.target.value = ''; veDs();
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
        for (const [id, blob] of moi) await Tep.luu({ id, chu: actuel().id, blob });
        for (const id of bo) await Tep.xoa(id).catch(() => {});
        return ds;
      },
    };
  }
  // ------------------------------------------------------------ pièces jointes : affichage
  function htmlTepHien(x) {
    const ds = x?.tep || [];
    if (!ds.length) return '';
    return `<div class="tep-hien">${ds.map((p) => p.loai === 'anh'
      ? `<button type="button" class="tep-anh" data-tep-anh="${p.id}" data-ten="${esc(p.ten)}" aria-label="${t('tep.xem-anh')} : ${esc(p.ten)}"><img data-tep-id="${p.id}" alt=""></button>`
      : p.loai === 'pdf'
        ? `<button type="button" class="tep-chip" data-tep-pdf="${p.id}" data-ten="${esc(p.ten)}" title="${t('tep.mo-pdf')}">📄 <span>${esc(p.ten)}</span></button>`
        : `<a class="tep-chip" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer" title="${esc(p.url)}">🔗 <span>${esc(p.ten)}</span></a>`).join('')}</div>`;
  }
  document.addEventListener('click', async (e) => {
    const a = e.target.closest('[data-tep-anh]'), p = e.target.closest('[data-tep-pdf]');
    if (a) {
      const nut = [...a.closest('.tep-hien').querySelectorAll('[data-tep-anh]')];
      const ls = [];
      for (const b of nut) { const rec = await Tep.lay(b.dataset.tepAnh); if (rec) ls.push({ id: rec.id, blob: rec.blob, chuThich: b.dataset.ten }); }
      if (!ls.length) return;
      dsXem = ls; moXem(Math.max(0, ls.findIndex((x) => x.id === a.dataset.tepAnh)), a);
    } else if (p) {
      const rec = await Tep.lay(p.dataset.tepPdf);
      if (!rec) { toast(t('tep.mat')); return; }
      const lien = document.createElement('a');
      lien.href = url(rec); lien.target = '_blank'; lien.rel = 'noopener';
      if (!window.open(lien.href, '_blank')) { lien.download = p.dataset.ten || 'document.pdf'; lien.click(); }
    }
  });
  // Charge les miniatures des pièces jointes dès qu'elles apparaissent.
  new MutationObserver(() => {
    $$('img[data-tep-id]:not([data-charge])').forEach(async (img) => {
      img.dataset.charge = '1';
      try { const rec = await Tep.lay(img.dataset.tepId); if (rec) img.src = url(rec); else img.closest('.tep-anh')?.remove(); } catch (er) { /* rien */ }
    });
  }).observe(document.getElementById('goc'), { childList: true, subtree: true });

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
    moHop(`<span aria-hidden="true">${esc(p.avatar)}</span> ${esc(p.ten)}`, `
      ${p.khach ? `<p class="bang-tin">🌟 ${t('ho-so.khach')}</p>` : ''}
      <div class="nut-cot">
        <button type="button" class="nut nhe" id="hs-xuat">⭳ ${t('ho-so.xuat')}</button>
        <label class="nut nhe">⭱ ${t('ho-so.nhap')}<input type="file" id="hs-nhap" accept=".json,application/json" class="an-di"></label>
        <button type="button" class="nut nhe" id="hs-doi">⇄ ${t('ho-so.doi')}</button>
        <button type="button" class="nut nguy" id="hs-xoa">🗑 ${p.khach ? t('ho-so.xoa-khach') : t('ho-so.xoa')}</button>
      </div>
      <p class="nhat nho">🔒 ${t('cong.rieng')}</p>`, null);
    $('#hs-xuat').addEventListener('click', xuat);
    $('#hs-nhap').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) nhap(f); });
    $('#hs-doi').addEventListener('click', () => { hop.close(); dangXuat(); });
    $('#hs-xoa').addEventListener('click', () => xacNhan(t('ho-so.xoa-hoi'), async () => {
      for (const a of await Anh.cuaChu(p.id)) await Anh.xoa(a.id);
      for (const a of await Tep.cuaChu(p.id)) await Tep.xoa(a.id);
      effacer('d.' + p.id);
      if (!p.khach) ecrire('profils', profils().filter((x) => x.id !== p.id));
      dangXuat(); toast(t('da-xoa'));
    }));
  }

  async function xuat() {
    const p = actuel();
    const anh = [];
    for (const a of await Anh.cuaChu(p.id)) {
      const data = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(a.blob); });
      anh.push({ id: a.id, albumId: a.albumId, chuThich: a.chuThich, ngay: a.ngay, thuTu: a.thuTu, data });
    }
    const tep = [];
    for (const a of await Tep.cuaChu(p.id)) {
      tep.push({ id: a.id, data: await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(a.blob); }) });
    }
    const blob = new Blob([JSON.stringify({ app: 'preciosa', version: 1, ten: p.ten, avatar: p.avatar, ngay: new Date().toISOString(), duLieu: D, anh, tep })], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `preciosa-${p.ten.replace(/[^\p{L}\p{N}]+/gu, '-')}-${homNay()}.json`;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast(t('ho-so.da-xuat'));
  }
  async function nhap(file) {
    let o;
    try { o = JSON.parse(await file.text()); } catch (e) { o = null; }
    if (!o || o.app !== 'preciosa' || !o.duLieu) { toast(t('ho-so.tep-sai')); return; }
    xacNhan(t('ho-so.nhap-hoi'), async () => {
      const p = actuel();
      for (const a of await Anh.cuaChu(p.id)) await Anh.xoa(a.id);
      for (const a of o.anh || []) {
        const blob = await (await fetch(a.data)).blob();
        await Anh.luu({ id: a.id, chu: p.id, albumId: a.albumId, chuThich: a.chuThich || '', ngay: a.ngay, thuTu: a.thuTu || 0, blob });
      }
      for (const a of await Tep.cuaChu(p.id)) await Tep.xoa(a.id);
      for (const a of o.tep || []) await Tep.luu({ id: a.id, chu: p.id, blob: await (await fetch(a.data)).blob() });
      D = Object.assign(vide(), o.duLieu); luu(); xoaUrl(); await demAnh();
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
    for (const a of ds) { try { anhTheo[a.id] = await Anh.theoAlbum(a.id); } catch (e) { anhTheo[a.id] = []; } }
    if (!luoi.isConnected) return;
    luoi.innerHTML = ds.map((a) => {
      const ls = anhTheo[a.id], bia = ls.find((x) => x.id === a.bia) || ls[0];
      return `<a class="the-album kinh" href="#/album/${a.id}">
        <div class="bia" ${bia ? `style="background-image:url(${url(bia)})"` : ''} aria-hidden="true">${bia ? '' : '📷'}</div>
        <div class="chu"><h2>${esc(a.ten)}</h2><p class="nhat nho">${fmtNgay(a.ngay)} · ${t('album.so-anh', { n: ls.length })}</p></div></a>`;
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
        <input type="file" id="tep-anh" accept="image/*" multiple class="an-di">
      </label>
      <div class="luoi-anh" id="luoi-anh"></div>`;
    $('#al-sua').addEventListener('click', () => hopAlbum(al));
    $('#al-xoa').addEventListener('click', () => xacNhan(t('album.xoa-hoi'), async () => {
      for (const a of await Anh.theoAlbum(id)) await Anh.xoa(a.id);
      D.album = D.album.filter((a) => a.id !== id);
      D.quocGia.forEach((q) => { if (q.albumId === id) q.albumId = ''; });
      luu(); await demAnh(); location.hash = '#/album';
    }));
    const vt = $('#vung-tha');
    const themTep = async (files) => {
      const ls = [...files].filter((f) => f.type.startsWith('image/'));
      if (!ls.length) return;
      const truoc = thanhTich().filter((y) => y.mo).length;
      toast(t('album.dang-them', { n: ls.length }));
      let thuTu = Date.now();
      for (const f of ls) {
        try { await Anh.luu({ id: uid(), chu: actuel().id, albumId: id, chuThich: f.name.replace(/\.[^.]+$/, ''), ngay: homNay(), thuTu: thuTu++, blob: await nenAnh(f) }); }
        catch (e) { toast(t('album.loi')); }
      }
      await demAnh(); veLuoi(); baoThanhTich(truoc);
    };
    $('#tep-anh').addEventListener('change', (e) => themTep(e.target.files));
    ['dragenter', 'dragover'].forEach((ev) => vt.addEventListener(ev, (e) => { e.preventDefault(); vt.classList.add('dang-keo'); }));
    ['dragleave', 'drop'].forEach((ev) => vt.addEventListener(ev, () => vt.classList.remove('dang-keo')));
    vt.addEventListener('drop', (e) => { e.preventDefault(); themTep(e.dataTransfer.files); });
    async function veLuoi() {
      const ls = await Anh.theoAlbum(id);
      dsXem = ls;
      const g = $('#luoi-anh');
      if (!g) return;
      g.innerHTML = ls.length ? ls.map((a, i) => `<figure class="o-anh">
          <button class="mo-anh" data-i="${i}" aria-label="${t('album.xem')} : ${esc(a.chuThich || i + 1)}"><img src="${url(a)}" alt="${esc(a.chuThich)}" loading="lazy"></button>
          <div class="nut-anh">
            <button data-bia="${a.id}" aria-label="${t('album.lam-bia')}" title="${t('album.lam-bia')}" ${al.bia === a.id ? 'aria-pressed="true"' : ''}>★</button>
            <button data-chu="${a.id}" aria-label="${t('album.chu-thich')}" title="${t('album.chu-thich')}">✎</button>
            <button data-xoa-anh="${a.id}" aria-label="${t('xoa')}" title="${t('xoa')}">🗑</button>
          </div></figure>`).join('') : `<p class="nhat">${t('album.chua-anh')}</p>`;
      $$('.mo-anh', g).forEach((b) => b.addEventListener('click', () => moXem(+b.dataset.i, b)));
      $$('[data-bia]', g).forEach((b) => b.addEventListener('click', () => { al.bia = b.dataset.bia; luu(); veLuoi(); toast(t('da-luu')); }));
      $$('[data-chu]', g).forEach((b) => b.addEventListener('click', () => {
        const a = ls.find((x) => x.id === b.dataset.chu);
        moHop(t('album.chu-thich'), `<label>${t('album.chu-thich')}<input name="c" value="${esc(a.chuThich)}"></label>`, async (f) => { a.chuThich = f.c.trim(); await Anh.luu(a); veLuoi(); });
      }));
      $$('[data-xoa-anh]', g).forEach((b) => b.addEventListener('click', () => xacNhan(t('album.xoa-anh'), async () => {
        await Anh.xoa(b.dataset.xoaAnh); await demAnh(); veLuoi();
      })));
    }
    veLuoi();
  }
  const xem = $('#xem-anh');
  function moXem(i, nut) { nutTruoc = nut; viTri = i; xem.hidden = false; capNhatXem(); $('.dong', xem).focus(); document.body.style.overflow = 'hidden'; }
  function capNhatXem() {
    const a = dsXem[viTri]; if (!a) return;
    $('#anh-lon').src = url(a); $('#anh-lon').alt = a.chuThich || '';
    $('#chu-anh').textContent = `${a.chuThich || ''} — ${viTri + 1}/${dsXem.length}`;
    xem.setAttribute('aria-label', a.chuThich || t('album.xem'));
    $('.dong', xem).setAttribute('aria-label', t('dong')); $('.lui', xem).setAttribute('aria-label', t('album.truoc')); $('.toi', xem).setAttribute('aria-label', t('album.sau'));
  }
  function dongXem() { xem.hidden = true; document.body.style.overflow = ''; nutTruoc?.focus(); }
  const buoc = (d) => { viTri = (viTri + d + dsXem.length) % dsXem.length; capNhatXem(); };
  xem.addEventListener('click', (e) => {
    const hd = e.target.closest('[data-hd]')?.dataset.hd;
    if (hd === 'dong-anh' || e.target === xem) dongXem(); else if (hd === 'anh-truoc') buoc(-1); else if (hd === 'anh-sau') buoc(1);
  });
  document.addEventListener('keydown', (e) => {
    if (xem.hidden) return;
    if (e.key === 'Escape') dongXem(); else if (e.key === 'ArrowLeft') buoc(-1); else if (e.key === 'ArrowRight') buoc(1);
    else if (e.key === 'Tab') { const ns = $$('button', xem); const i = ns.indexOf(document.activeElement); e.preventDefault(); ns[(i + (e.shiftKey ? -1 : 1) + ns.length) % ns.length].focus(); }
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
        <div class="than"><h2>${esc(q.ten)}</h2>
          <div class="chu-nho">${t('chau.' + q.chau)} · ${fmtNgay(x.ngay)} ${htmlSao(x.sao)}</div>
          ${x.thanhPho ? `<p class="chu-nho">📍 ${esc(x.thanhPho)}</p>` : ''}
          ${x.ghiChu ? `<p class="ghi-chu">${esc(x.ghiChu)}</p>` : ''}
          ${al ? `<a class="nhan-the" href="#/album/${al.id}">📷 ${esc(al.ten)}</a>` : ''}${htmlTepHien(x)}
        </div>
        <div class="hanh-dong"><button class="nut-icon" data-sua="${x.ma}" aria-label="${t('sua')} : ${esc(q.ten)}">✎</button><button class="nut-icon" data-xoa="${x.ma}" aria-label="${t('xoa')} : ${esc(q.ten)}">🗑</button></div>
      </article>`; }).join('')}</div>` : trong('🌏', t('qg.trong'));
    $$('[data-sua]', m).forEach((n) => n.addEventListener('click', () => hopQG(da.get(n.dataset.sua))));
    $$('[data-xoa]', m).forEach((n) => n.addEventListener('click', () => xacNhan(t('xoa-hoi'), () => { D.quocGia = boTep(D.quocGia, (x) => x.ma === n.dataset.xoa); luu(); ve(); })));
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
  const tieuDeMuc = (m, x) => { const tr = m.truong.find((y) => y.kieu === 'chu') || m.truong[0]; return (tr && x.gt[tr.id]) || fmtNgay(x.ngay); };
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
  window.addEventListener('hashchange', () => { ve(); const m = $('#noi-dung'); if (m && actuel()) { m.focus({ preventScroll: true }); window.scrollTo(0, 0); } });
  (async () => { if (actuel()) { taiDuLieu(); await demAnh(); } ve(); })();
})();
