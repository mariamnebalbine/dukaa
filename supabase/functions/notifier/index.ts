// Dukaa — fonction « notifier » : e-mail de bienvenue + e-mail à chaque commande.
// Appelée par des déclencheurs de la base (pg_net). Elle ne reçoit qu'un type et un identifiant,
// relit tout dans la base, et n'envoie chaque e-mail qu'UNE seule fois (marquage atomique).
// La clé RESEND_API_KEY vient des secrets Supabase : elle n'est JAMAIS dans le code.
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const RESEND_KEY = Deno.env.get('RESEND_API_KEY');
const FROM = Deno.env.get('FROM_EMAIL') ?? 'Dukaa <onboarding@resend.dev>';
const SITE = (Deno.env.get('SITE_URL') ?? 'https://dukaa.com').replace(/\/+$/, '');

const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SYMBOLES: Record<string, string> = {
  CDF: 'FC', USD: '$', XAF: 'FCFA', XOF: 'FCFA', KES: 'KSh', RWF: 'FRw',
  UGX: 'USh', TZS: 'TSh', BIF: 'FBu', NGN: '₦', GHS: 'GH₵',
};

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

function montant(n: number, devise: string) {
  const txt = String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');
  return `${txt}\u00A0${SYMBOLES[devise] ?? devise}`;
}

function gabarit(titre: string, corps: string, libelleBouton: string, lien: string) {
  return `<!doctype html><html lang="fr"><body style="margin:0;background:#F6F1E9;font-family:Helvetica,Arial,sans-serif;color:#14110F">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" style="max-width:520px;background:#FFFFFF;border:1px solid #E3DCCF;border-radius:12px" cellpadding="0" cellspacing="0">
<tr><td style="padding:24px 24px 8px;font-size:22px;font-weight:800;letter-spacing:-0.02em;color:#0B6B4F">dukaa</td></tr>
<tr><td style="padding:8px 24px 0;font-size:20px;font-weight:700;letter-spacing:-0.02em">${esc(titre)}</td></tr>
<tr><td style="padding:12px 24px 0;font-size:16px;line-height:1.5">${corps}</td></tr>
<tr><td style="padding:24px"><a href="${esc(lien)}" style="display:inline-block;background:#0B6B4F;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:16px;padding:13px 22px;border-radius:10px">${esc(libelleBouton)}</a></td></tr>
</table>
<p style="font-size:13px;color:#5B5650;margin:16px 0 0">Dukaa ne touche jamais l'argent de vos clients.</p>
</td></tr></table></body></html>`;
}

async function envoyer(to: string, subject: string, html: string, text: string) {
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${RESEND_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: FROM, to: [to], subject, html, text }),
  });
  if (!r.ok) throw new Error(`resend ${r.status} ${(await r.text()).slice(0, 200)}`);
}

async function emailProprietaire(userId: string): Promise<string | null> {
  const { data, error } = await admin.auth.admin.getUserById(userId);
  return error || !data?.user?.email ? null : data.user.email;
}

async function notifierCommande(id: string) {
  const { data: c } = await admin.from('commandes')
    .update({ notifiee_le: new Date().toISOString() })
    .eq('id', id).is('notifiee_le', null).select('*').maybeSingle();
  if (!c) return { ok: true, deja: true };
  try {
    const { data: b } = await admin.from('boutiques').select('nom, devise, proprietaire').eq('id', c.boutique_id).single();
    const to = b ? await emailProprietaire(b.proprietaire) : null;
    if (!b || !to) throw new Error('destinataire introuvable');
    const total = montant(c.total, b.devise);
    const lignes = (Array.isArray(c.articles) ? c.articles : []) as Array<{ nom: string; prix: number; quantite: number }>;
    const liste = lignes.map((a) => `<tr><td style="padding:4px 0">${esc(a.quantite)} × ${esc(a.nom)}</td><td align="right" style="padding:4px 0">${esc(montant(a.prix * a.quantite, b.devise))}</td></tr>`).join('');
    const corps = `<p style="margin:0 0 12px"><span style="font-family:Menlo,Consolas,monospace;font-size:28px;letter-spacing:2px">${esc(c.numero)}</span></p>
<p style="margin:0 0 12px"><strong>${esc(c.client_nom)}</strong><br>${esc(c.client_tel)}${c.adresse ? '<br>' + esc(c.adresse) : ''}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #E3DCCF;border-bottom:1px solid #E3DCCF;margin:0 0 12px">${liste}</table>
<p style="margin:0;font-size:18px"><strong>Total : ${esc(total)}</strong></p>${c.note ? `<p style="margin:12px 0 0;color:#5B5650">Note : ${esc(c.note)}</p>` : ''}`;
    const texte = `Nouvelle commande ${c.numero}\n${c.client_nom} · ${c.client_tel}\n` +
      lignes.map((a) => `${a.quantite} × ${a.nom} : ${montant(a.prix * a.quantite, b.devise)}`).join('\n') + `\nTotal : ${total}\n${SITE}/app.html`;
    await envoyer(to, `Nouvelle commande ${c.numero} · ${total}`, gabarit(`Nouvelle commande chez ${b.nom}`, corps, 'Voir la commande', `${SITE}/app.html`), texte);
    return { ok: true };
  } catch (e) {
    await admin.from('commandes').update({ notifiee_le: null }).eq('id', id); // permet un nouvel essai
    throw e;
  }
}

async function notifierBienvenue(id: string) {
  const { data: b } = await admin.from('boutiques')
    .update({ bienvenue_envoyee_le: new Date().toISOString() })
    .eq('id', id).is('bienvenue_envoyee_le', null).select('nom, slug, proprietaire').maybeSingle();
  if (!b) return { ok: true, deja: true };
  try {
    const to = await emailProprietaire(b.proprietaire);
    if (!to) throw new Error('destinataire introuvable');
    const lien = `${SITE}/b/${b.slug}`;
    const corps = `<p style="margin:0 0 12px">Votre boutique <strong>${esc(b.nom)}</strong> est en ligne. Ajoutez vos premiers produits, puis partagez ce lien avec vos clients :</p>
<p style="margin:0;font-family:Menlo,Consolas,monospace;font-size:15px;word-break:break-all">${esc(lien)}</p>
<p style="margin:12px 0 0;color:#5B5650">Vous avez 14 jours d'essai gratuit.</p>`;
    await envoyer(to, `Bienvenue sur Dukaa, ${b.nom}`, gabarit('Votre boutique est prête', corps, 'Ajouter mes produits', `${SITE}/app.html`),
      `Votre boutique ${b.nom} est en ligne : ${lien}\nAjoutez vos produits : ${SITE}/app.html`);
    return { ok: true };
  } catch (e) {
    await admin.from('boutiques').update({ bienvenue_envoyee_le: null }).eq('id', id);
    throw e;
  }
}

Deno.serve(async (req) => {
  const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });
  if (req.method !== 'POST') return json({ erreur: 'méthode' }, 405);
  let corps: { type?: string; id?: string };
  try { corps = await req.json(); } catch { return json({ erreur: 'json' }, 400); }
  if (!corps.id || !UUID.test(corps.id) || (corps.type !== 'commande' && corps.type !== 'bienvenue')) return json({ erreur: 'requête' }, 400);
  if (!RESEND_KEY) return json({ erreur: 'RESEND_API_KEY manquante dans les secrets Supabase' }, 500);
  try {
    return json(corps.type === 'commande' ? await notifierCommande(corps.id) : await notifierBienvenue(corps.id));
  } catch (e) {
    console.error('notifier', (e as Error).message);
    return json({ erreur: 'envoi' }, 502);
  }
});
