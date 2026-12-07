# Dukaa

Boutique en ligne pour commerçants, commandes sur WhatsApp. Pages HTML/CSS/JS sans framework,
Supabase (base, comptes, stockage, temps réel), Resend (e-mails), Vercel (hébergement).

- `index.html` page de vente · `app.html` tableau de bord · `b.html` vitrine (`/b/nom-de-la-boutique`)
- `assets/` styles, scripts, logos · `vercel.json` réécriture `/b/:slug` et en-têtes de sécurité
- `supabase/` schéma SQL et fonction `notifier` (déjà déployés sur le projet)

**Aucune clé secrète dans ce dépôt.** Seule la clé publique `sb_publishable_…` est dans `assets/common.js`.
La clé Resend se met uniquement dans Supabase → Edge Functions → Secrets (`RESEND_API_KEY`).
Secrets optionnels : `FROM_EMAIL` (ex. `Dukaa <commandes@dukaa.com>`, après vérification du domaine) et `SITE_URL`.
