// =====================================================================
//  Preciosa — préparation des médias dans le navigateur, avant l'envoi :
//  photos réduites, miniatures, image d'aperçu et compression des vidéos.
// =====================================================================
const Media = (() => {
  'use strict';
  const CANH_ANH = 1600, CANH_MINI = 480;
  const VIDEO_TOI_DA = 50 * 1024 * 1024; // limite par fichier du stockage en ligne (voir supabase.sql)
  const VIDEO_DICH = 44 * 1024 * 1024;   // taille visée après compression

  const laVideo = (f) => /^video\//.test(f.type) || (!f.type && /\.(mp4|m4v|mov|webm|3gp|mkv)$/i.test(f.name || ''));
  const laAnh = (f) => /^image\//.test(f.type) || (!f.type && /\.(jpe?g|png|webp|gif|avif|heic|heif)$/i.test(f.name || ''));

  // Exécute fn sur chaque élément, n à la fois.
  async function songSong(ds, n, fn) {
    let i = 0;
    await Promise.all(Array.from({ length: Math.min(n, ds.length) }, async () => { while (i < ds.length) { const k = i++; await fn(ds[k], k); } }));
  }
  function cho(el, ev, ms = 20000) {
    return new Promise((ok, ko) => {
      const xong = (f, v) => { clearTimeout(h); el.removeEventListener(ev, a); el.removeEventListener('error', b); f(v); };
      const a = () => xong(ok), b = () => xong(ko, new Error('media')), h = setTimeout(b, ms);
      el.addEventListener(ev, a); el.addEventListener('error', b);
    });
  }

  // ------------------------------------------------------------ images
  async function giaiMa(blob) {
    if (window.createImageBitmap) { try { return await createImageBitmap(blob, { imageOrientation: 'from-image' }); } catch (e) { /* essai avec <img> */ } }
    const u = URL.createObjectURL(blob);
    try { const i = new Image(); i.src = u; await i.decode(); return i; } finally { URL.revokeObjectURL(u); }
  }
  function ve(nguon, w, h, canh) {
    const k = Math.min(1, canh / Math.max(w, h)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(nguon, 0, 0, c.width, c.height);
    return c;
  }
  async function ghi(c, kieu, q) {
    const ra = (k) => new Promise((ok) => c.toBlob(ok, k, q));
    // Safari ne sait pas écrire le WebP et rend un PNG : on prend alors le JPEG.
    let b = await ra(kieu);
    if (!b || b.type !== kieu) b = await ra('image/jpeg');
    if (!b) throw new Error('media');
    return b;
  }
  const veMini = (nguon, w, h) => ghi(ve(nguon, w, h, CANH_MINI), 'image/webp', 0.76);
  // Trois fils de calcul au plus (media-worker.js) ; si le navigateur ne le permet pas, tout se fait dans la page.
  const THO = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1));
  const tho = [], choTL = new Map();
  let luot = 0, coTho = !!(window.Worker && window.OffscreenCanvas && window.createImageBitmap);
  function boTho() { coTho = false; tho.forEach((w) => w.terminate()); choTL.forEach((f) => f({ loi: 'worker' })); choTL.clear(); }
  function goiTho(file, nguyen) {
    return new Promise((ok) => {
      const id = ++luot, i = id % THO;
      if (!tho[i]) {
        tho[i] = new Worker('media-worker.js');
        tho[i].onmessage = ({ data }) => { choTL.get(data.id)?.(data); choTL.delete(data.id); };
        tho[i].onerror = boTho;
      }
      choTL.set(id, ok); tho[i].postMessage({ id, file, nguyen });
    });
  }
  // Photo → { blob, mini }. nguyen : garder le fichier d'origine (GIF, SVG, petites images).
  async function anh(file, { nguyen = false } = {}) {
    if (coTho && !/svg/.test(file.type)) {
      const r = await goiTho(file, nguyen);
      if (r.mini) return { blob: nguyen ? file : r.blob, mini: r.mini };
    }
    const b = await giaiMa(file);
    try {
      const w = b.naturalWidth || b.width, h = b.naturalHeight || b.height;
      if (!w || !h) throw new Error('media');
      const c = ve(b, w, h, CANH_ANH);
      const [blob, mini] = await Promise.all([nguyen ? file : ghi(c, 'image/jpeg', 0.84), veMini(c, c.width, c.height)]);
      return { blob, mini };
    } finally { b.close?.(); }
  }
  const mini = async (blob) => (await anh(blob, { nguyen: true })).mini;

  // ------------------------------------------------------------ vidéos
  async function moVideo(file) {
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto';
    const u = URL.createObjectURL(file);
    const dong = () => { v.pause(); v.removeAttribute('src'); v.load(); URL.revokeObjectURL(u); };
    try {
      const sanSang = cho(v, 'loadeddata');
      v.src = u; v.load();
      await sanSang;
      // Certaines vidéos enregistrées par un navigateur n'indiquent pas leur durée.
      if (!isFinite(v.duration)) { const q = cho(v, 'seeked'); v.currentTime = 1e7; await q; const r = cho(v, 'seeked'); v.currentTime = 0; await r; }
    } catch (e) { dong(); throw e; }
    return { v, dong };
  }
  // Durée et image d'aperçu ; vide si le navigateur ne sait pas lire ce format.
  async function thongTin(file) {
    let m;
    try { m = await moVideo(file); } catch (e) { return {}; }
    try {
      const { v } = m, dai = isFinite(v.duration) ? v.duration : 0;
      const q = cho(v, 'seeked'); v.currentTime = Math.min(1, dai / 3) || 0.01; await q;
      return { dai: Math.max(1, Math.round(dai)), mini: v.videoWidth ? await veMini(v, v.videoWidth, v.videoHeight) : null };
    } catch (e) { return {}; } finally { m.dong(); }
  }
  // Certains navigateurs annoncent le MP4 mais n'y mettent que le son : un essai d'une demi-seconde le vérifie.
  let kieuTot;
  const chonKieu = () => (kieuTot ||= (async () => {
    for (const kieu of ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']) {
      if (!MediaRecorder.isTypeSupported(kieu)) continue;
      try {
        const c = document.createElement('canvas'); c.width = 640; c.height = 360;
        const g = c.getContext('2d'), r = new MediaRecorder(c.captureStream(30), { mimeType: kieu }), manh = [];
        r.ondataavailable = (e) => manh.push(e.data);
        const xong = new Promise((ok) => { r.onstop = ok; });
        r.start();
        for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#a33' : '#3a3'; g.fillRect(i * 9, 0, 640, 360); await new Promise((ok) => setTimeout(ok, 33)); }
        r.stop(); await xong;
        const { v, dong } = await moVideo(new Blob(manh, { type: kieu.split(';')[0] })), co = v.videoWidth > 0;
        dong();
        if (co) return kieu;
      } catch (e) { /* format suivant */ }
    }
    throw new Error('khong-ho-tro');
  })().catch((e) => { kieuTot = null; throw e; }));
  // Compression en 720p : la vidéo est relue une fois en entier, sans son dans les haut-parleurs.
  async function nenVideo(file, { tienDo = () => {}, huy } = {}) {
    if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) throw new Error('khong-ho-tro');
    const kieu = await chonKieu();
    const { v, dong } = await moVideo(file);
    let ac, rec;
    // Onglet caché : le navigateur ne dessine plus, on met donc tout en pause.
    const an = () => {
      if (!rec || rec.state === 'inactive') return;
      if (document.hidden) { v.pause(); if (rec.state === 'recording') rec.pause(); }
      else { if (rec.state === 'paused') rec.resume(); v.play().catch(() => {}); }
    };
    try {
      const dai = v.duration;
      if (!isFinite(dai) || !v.videoWidth) throw new Error('media');
      const bps = Math.min(4e6, (VIDEO_DICH * 8) / dai * 0.92 - 96000);
      if (bps < 500000) throw new Error('qua-dai');
      const k = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight));
      const c = document.createElement('canvas');
      c.width = 2 * Math.round(v.videoWidth * k / 2); c.height = 2 * Math.round(v.videoHeight * k / 2);
      const g = c.getContext('2d', { alpha: false });
      const luong = c.captureStream(30);
      // Le son doit être prêt avant d'enregistrer, sinon le fichier produit serait vide.
      ac = new (window.AudioContext || window.webkitAudioContext)();
      const dich = ac.createMediaStreamDestination();
      ac.createMediaElementSource(v).connect(dich);
      await Promise.race([ac.resume(), new Promise((ok) => setTimeout(ok, 8000))]);
      if (ac.state !== 'running') throw new Error('son');
      dich.stream.getAudioTracks().forEach((x) => luong.addTrack(x));
      v.muted = false;
      rec = new MediaRecorder(luong, { mimeType: kieu, videoBitsPerSecond: bps, audioBitsPerSecond: 96000 });
      const manh = [];
      rec.ondataavailable = (e) => { if (e.data.size) manh.push(e.data); };
      const xong = new Promise((ok, ko) => {
        rec.onstop = ok; rec.onerror = () => ko(new Error('media')); v.onerror = () => ko(new Error('media'));
        huy?.addEventListener('abort', () => ko(new Error('huy')));
      });
      xong.catch(() => {});
      const khung = () => {
        if (rec.state === 'inactive') return;
        g.drawImage(v, 0, 0, c.width, c.height); tienDo(Math.min(1, v.currentTime / dai));
        if (!v.ended) { if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(khung); else requestAnimationFrame(khung); }
      };
      const dau = cho(v, 'seeked'); v.currentTime = 0; await dau.catch(() => {});
      v.onended = () => { if (rec.state !== 'inactive') rec.stop(); };
      document.addEventListener('visibilitychange', an);
      rec.start(1000); khung();
      await v.play();
      await xong;
      return new Blob(manh, { type: kieu.split(';')[0] });
    } finally {
      document.removeEventListener('visibilitychange', an);
      if (rec && rec.state !== 'inactive') { try { rec.stop(); } catch (e) { /* rien */ } }
      dong(); ac?.close().catch(() => {});
    }
  }
  return { laVideo, laAnh, songSong, anh, mini, thongTin, nenVideo, VIDEO_TOI_DA, THO };
})();
