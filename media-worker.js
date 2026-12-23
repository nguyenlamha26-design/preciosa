// Réduit une photo hors du fil principal : la page reste fluide pendant l'ajout.
const CANH_ANH = 1600, CANH_MINI = 480;
function ve(nguon, w, h, canh) {
  const k = Math.min(1, canh / Math.max(w, h));
  const c = new OffscreenCanvas(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)));
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(nguon, 0, 0, c.width, c.height);
  return c;
}
async function ghi(c, type, quality) {
  const b = await c.convertToBlob({ type, quality });
  return b.type === type ? b : c.convertToBlob({ type: 'image/jpeg', quality });
}
onmessage = async ({ data: { id, file, nguyen } }) => {
  try {
    const b = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const c = ve(b, b.width, b.height, CANH_ANH);
    b.close();
    // Photo en JPEG, bien plus rapide à écrire que le WebP ; la miniature part de l'image déjà réduite.
    const [blob, mini] = await Promise.all([nguyen ? null : ghi(c, 'image/jpeg', 0.84), ghi(ve(c, c.width, c.height, CANH_MINI), 'image/webp', 0.76)]);
    postMessage({ id, blob, mini });
  } catch (e) { postMessage({ id, loi: String(e) }); }
};
