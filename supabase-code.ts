// Fonction Supabase « preciosa-code » : échange le code secret d'un compte contre un jeton de connexion à usage unique.
// À déployer dans Supabase › Edge Functions. Aucun secret à ajouter : les clés du projet y sont déjà disponibles.
const ENTETES = {
  'Access-Control-Allow-Origin': 'https://nguyenlamha26-design.github.io',
  'Access-Control-Allow-Headers': 'apikey, authorization, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
};
const rep = (statut: number, corps: unknown) => new Response(JSON.stringify(corps), { status: statut, headers: ENTETES });
const URL_SB = Deno.env.get('SUPABASE_URL')!;

function cle(): string {
  try { const k = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}'); if (typeof k.default === 'string') return k.default; } catch (_) { /* ancienne clé */ }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
}
async function admin(chemin: string, methode = 'GET', corps?: unknown) {
  const k = cle();
  const h: Record<string, string> = { apikey: k, 'Content-Type': 'application/json' };
  if (!k.startsWith('sb_')) h.Authorization = 'Bearer ' + k; // les anciennes clés sont des jetons JWT
  const r = await fetch(URL_SB + chemin, { method: methode, headers: h, body: corps === undefined ? undefined : JSON.stringify(corps) });
  if (!r.ok) throw new Error(chemin.split('?')[0] + ' ' + r.status);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: ENTETES });
  if (req.method !== 'POST') return rep(405, { error: 'methode' });
  let code = '';
  try { code = String((await req.json()).code || ''); } catch (_) { /* code vide */ }
  if (!/^[0-9A-HJKMNP-TV-Z]{20}$/.test(code)) return rep(401, { error: 'code-secret-invalide' });
  try {
    const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code));
    const empreinte = [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
    const [ligne] = await admin('/rest/v1/preciosa_codes?select=user_id&empreinte=eq.' + empreinte);
    if (!ligne) return rep(401, { error: 'code-secret-invalide' });
    const u = await admin('/auth/v1/admin/users/' + ligne.user_id);
    if (!u?.email) return rep(401, { error: 'code-secret-invalide' });
    // Aucun courriel n'est envoyé : le jeton revient ici et le navigateur l'échange aussitôt contre une session.
    const lien = await admin('/auth/v1/admin/generate_link', 'POST', { type: 'magiclink', email: u.email });
    const jeton = lien.hashed_token || lien.properties?.hashed_token;
    if (!jeton) throw new Error('jeton absent');
    await admin('/rest/v1/preciosa_codes?user_id=eq.' + ligne.user_id, 'PATCH', { utilise: new Date().toISOString() });
    return rep(200, { jeton });
  } catch (e) {
    console.error(String(e));
    return rep(500, { error: 'service-code' });
  }
});
