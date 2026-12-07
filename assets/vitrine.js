/* Dukaa — vitrine publique d'une boutique */
(function () {
  'use strict';

  var h = DK.h, montant = DK.montant;
  var racine = document.getElementById('vitrine');
  var sb = DK.creerClient();

  var brut = (location.pathname.match(/^\/b\/([^\/?#]+)/) || [])[1] || new URLSearchParams(location.search).get('s') || '';
  var slug = '';
  try { slug = decodeURIComponent(brut).toLowerCase(); } catch (e) { slug = ''; }

  var etat = { boutique: null, produits: [], panier: {}, categorie: null, feuille: null };
  var zoneGrille = null, zoneBarre = null, zoneCats = null, derniereFocus = null;

  var ERREURS = {
    panier_vide: 'Votre panier est vide.',
    panier_trop_grand: 'Votre panier est trop grand. Commandez en deux fois.',
    nom_invalide: 'Écrivez votre nom.',
    telephone_invalide: 'Écrivez un numéro de téléphone valide.',
    adresse_invalide: 'Votre adresse est trop longue.',
    note_invalide: 'Votre note est trop longue.',
    boutique_introuvable: 'Cette boutique n\u2019existe pas.',
    trop_de_commandes: 'Trop de commandes en peu de temps. Attendez quelques minutes, puis réessayez.',
    articles_invalides: 'Votre panier contient une erreur. Rechargez la page.',
    numero_indisponible: 'Un problème est survenu. Réessayez dans un instant.'
  };

  /* ---------------- Chargement ---------------- */
  function erreurEcran(titre, texte, reessayer) {
    document.title = 'Boutique · Dukaa';
    racine.replaceChildren(h('div', { class: 'v-page' }, h('div', { class: 'v-vide' },
      h('strong', null, titre), texte,
      reessayer ? h('div', { class: 'v-ajout' }, h('button', { class: 'v-btn v-btn-accent', onclick: charger }, 'Réessayer')) : null)));
  }

  function charger() {
    if (!slug || !/^[a-z0-9-]{3,30}$/.test(slug)) { erreurEcran('Boutique introuvable', 'Vérifiez le lien que vous avez reçu.', false); return; }
    if (!sb) { erreurEcran('Chargement impossible', 'Vérifiez votre connexion internet.', true); return; }
    racine.replaceChildren(h('p', { class: 'v-chargement' }, 'Chargement…'));
    sb.from('boutiques').select('id,slug,nom,whatsapp,devise,description,ville,logo_url,theme_couleur,theme_mode')
      .eq('slug', slug).maybeSingle().then(function (r) {
        if (r.error) throw r.error;
        if (!r.data) { erreurEcran('Boutique introuvable', 'Vérifiez le lien que vous avez reçu.', false); return; }
        etat.boutique = r.data;
        appliquerTheme(r.data);
        return chargerProduits().then(function () { restaurerPanier(); dessiner(); });
      }).catch(function () { erreurEcran('Chargement impossible', 'Vérifiez votre connexion internet.', true); });
  }

  function chargerProduits() {
    return sb.from('produits').select('id,nom,description,prix,photo_url,categorie,ordre')
      .eq('boutique_id', etat.boutique.id).eq('actif', true)
      .order('ordre', { ascending: true }).order('created_at', { ascending: true })
      .then(function (r) { if (r.error) throw r.error; etat.produits = r.data || []; });
  }

  function appliquerTheme(b) {
    var sombre = b.theme_mode === 'sombre';
    var c = DK.couleurValide(b.theme_couleur) ? b.theme_couleur : '#0B6B4F';
    if (sombre && c.toUpperCase() === '#14110F') c = '#F6F1E9';
    var el = document.documentElement;
    if (sombre) el.setAttribute('data-mode', 'sombre');
    el.style.setProperty('--accent', c);
    el.style.setProperty('--accent-texte', DK.couleurTexteSur(c));
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', sombre ? '#14110F' : '#F6F1E9');
    document.title = b.nom;
  }

  /* ---------------- Panier ---------------- */
  function cleStock() { return 'dukaa-panier-' + slug; }
  function restaurerPanier() {
    var brutP = DK.stockageLire(cleStock()), obj = {};
    try { obj = JSON.parse(brutP || '{}') || {}; } catch (e) { obj = {}; }
    etat.panier = {};
    etat.produits.forEach(function (p) {
      var q = parseInt(obj[p.id], 10);
      if (q > 0) etat.panier[p.id] = Math.min(q, 99);
    });
  }
  function sauverPanier() { DK.stockageEcrire(cleStock(), JSON.stringify(etat.panier)); }
  function changer(id, delta) {
    var q = (etat.panier[id] || 0) + delta;
    if (q <= 0) delete etat.panier[id]; else etat.panier[id] = Math.min(q, 99);
    sauverPanier(); dessinerGrille(); dessinerBarre();
    if (etat.feuille === 'panier') dessinerFeuillePanier();
  }
  function lignes() {
    return etat.produits.filter(function (p) { return etat.panier[p.id] > 0; })
      .map(function (p) { return { p: p, q: etat.panier[p.id] }; });
  }
  function totalPanier() { return lignes().reduce(function (s, l) { return s + l.p.prix * l.q; }, 0); }
  function nbArticles() { return lignes().reduce(function (s, l) { return s + l.q; }, 0); }

  /* ---------------- Page ---------------- */
  function dessiner() {
    var b = etat.boutique;
    var logo = DK.urlHttps(b.logo_url)
      ? h('img', { class: 'v-logo', src: b.logo_url, alt: 'Logo ' + b.nom, referrerpolicy: 'no-referrer' })
      : h('div', { class: 'v-logo', 'aria-hidden': 'true' }, b.nom.slice(0, 1).toUpperCase());
    zoneCats = h('nav', { class: 'v-cats', 'aria-label': 'Catégories' });
    zoneGrille = h('main', { id: 'produits' });
    zoneBarre = h('div', { class: 'v-barre cache' });

    racine.replaceChildren(h('div', { class: 'v-page' },
      h('header', { class: 'v-entete' }, logo,
        h('div', null, h('h1', null, b.nom), b.ville ? h('div', { class: 'v-ville' }, b.ville) : null),
        b.description ? h('p', { class: 'v-desc' }, b.description) : null),
      zoneCats, zoneGrille,
      h('footer', { class: 'v-pied' }, h('a', { href: '/' }, 'Propulsé par', h('img', { src: '/assets/dukaa-symbole.svg', alt: '' }), 'dukaa'))),
      zoneBarre);
    dessinerCategories(); dessinerGrille(); dessinerBarre();
  }

  function categories() {
    var vues = [];
    etat.produits.forEach(function (p) { if (p.categorie && vues.indexOf(p.categorie) < 0) vues.push(p.categorie); });
    return vues;
  }
  function dessinerCategories() {
    var cats = categories();
    zoneCats.classList.toggle('cache', cats.length < 2);
    zoneCats.replaceChildren.apply(zoneCats, [null].concat(cats).map(function (c) {
      return h('button', { 'aria-pressed': String(etat.categorie === c), onclick: function () {
        etat.categorie = c; dessinerCategories(); dessinerGrille();
      } }, c === null ? 'Tout' : c);
    }));
  }

  function dessinerGrille() {
    var liste = etat.produits.filter(function (p) { return !etat.categorie || p.categorie === etat.categorie; });
    if (!liste.length) {
      zoneGrille.replaceChildren(h('div', { class: 'v-vide' }, h('strong', null, 'Aucun produit pour le moment'), 'Revenez bientôt.'));
      return;
    }
    var dev = etat.boutique.devise;
    zoneGrille.replaceChildren(h('div', { class: 'v-grille' }, liste.map(function (p) {
      var q = etat.panier[p.id] || 0;
      return h('article', { class: 'v-produit' },
        DK.urlHttps(p.photo_url)
          ? h('img', { class: 'v-photo', src: p.photo_url, alt: p.nom, loading: 'lazy', referrerpolicy: 'no-referrer' })
          : h('div', { class: 'v-photo', 'aria-hidden': 'true' }, p.nom.slice(0, 1).toUpperCase()),
        h('div', { class: 'corps' },
          h('h3', null, p.nom),
          p.description ? h('p', { class: 'texte' }, p.description) : null,
          h('div', { class: 'v-prix' }, montant(p.prix, dev)),
          q === 0
            ? h('button', { class: 'v-btn v-btn-accent v-ajout', onclick: function () { changer(p.id, 1); } }, 'Ajouter')
            : pas(p, q)));
    })));
  }

  function pas(p, q) {
    return h('div', { class: 'v-pas', role: 'group', 'aria-label': 'Quantité de ' + p.nom },
      h('button', { 'aria-label': 'Retirer un ' + p.nom, onclick: function () { changer(p.id, -1); } }, '\u2212'),
      h('span', { 'aria-live': 'polite' }, String(q)),
      h('button', { 'aria-label': 'Ajouter un ' + p.nom, onclick: function () { changer(p.id, 1); } }, '+'));
  }

  function dessinerBarre() {
    var n = nbArticles();
    zoneBarre.classList.toggle('cache', n === 0 || etat.feuille === 'confirmation');
    zoneBarre.replaceChildren(h('button', { class: 'v-btn v-btn-accent', onclick: ouvrirPanier },
      h('span', null, 'Voir mon panier (' + n + ')'), h('span', null, montant(totalPanier(), etat.boutique.devise))));
  }

  /* ---------------- Feuille (panier, formulaire, confirmation) ---------------- */
  var voile = null;
  function ouvrirFeuille(type) {
    derniereFocus = document.activeElement;
    etat.feuille = type;
    if (!voile) {
      voile = h('div', { class: 'v-voile', onclick: function (e) { if (e.target === voile) fermerFeuille(); } });
      document.body.appendChild(voile);
      document.body.classList.add('verrou');
      document.addEventListener('keydown', toucheEchap);
    }
  }
  function toucheEchap(e) { if (e.key === 'Escape') fermerFeuille(); }
  function fermerFeuille() {
    if (voile) { voile.remove(); voile = null; }
    document.body.classList.remove('verrou');
    document.removeEventListener('keydown', toucheEchap);
    etat.feuille = null;
    dessinerBarre();
    if (derniereFocus && derniereFocus.focus) derniereFocus.focus();
  }
  function remplirFeuille(titre, contenu) {
    var feuille = h('div', { class: 'v-feuille', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'titre-feuille' },
      h('div', { class: 'v-feuille-tete' }, h('h2', { id: 'titre-feuille' }, titre),
        h('button', { class: 'v-btn', onclick: fermerFeuille, 'aria-label': 'Fermer' }, 'Fermer')),
      contenu);
    voile.replaceChildren(feuille);
    return feuille;
  }

  function ouvrirPanier() { if (nbArticles() === 0) return; ouvrirFeuille('panier'); dessinerFeuillePanier(); }

  function dessinerFeuillePanier() {
    var dev = etat.boutique.devise;
    if (nbArticles() === 0) { fermerFeuille(); return; }
    var zoneMsg = h('div');
    var sauvNom = DK.stockageLire('dukaa-client-nom') || '', sauvTel = DK.stockageLire('dukaa-client-tel') || '';
    var vNom = (voile && voile.querySelector('#c-nom')) ? voile.querySelector('#c-nom').value : sauvNom;
    var vTel = (voile && voile.querySelector('#c-tel')) ? voile.querySelector('#c-tel').value : sauvTel;
    var vAdr = (voile && voile.querySelector('#c-adr')) ? voile.querySelector('#c-adr').value : '';
    var vNote = (voile && voile.querySelector('#c-note')) ? voile.querySelector('#c-note').value : '';

    var nom = h('input', { type: 'text', id: 'c-nom', required: true, maxlength: 100, autocomplete: 'name', value: vNom });
    var tel = h('input', { type: 'tel', id: 'c-tel', required: true, maxlength: 30, inputmode: 'tel', autocomplete: 'tel', value: vTel });
    var adr = h('input', { type: 'text', id: 'c-adr', maxlength: 300, autocomplete: 'street-address', value: vAdr });
    var note = h('textarea', { id: 'c-note', maxlength: 500 }); note.value = vNote;
    var bouton = h('button', { class: 'v-btn v-btn-accent v-btn-plein', type: 'submit' }, 'Commander sur WhatsApp');

    var form = h('form', { onsubmit: function (e) {
      e.preventDefault(); zoneMsg.replaceChildren();
      var nomV = nom.value.trim(), telV = tel.value.trim();
      if (!nomV) { zoneMsg.replaceChildren(h('div', { class: 'v-erreur', role: 'alert' }, ERREURS.nom_invalide)); nom.focus(); return; }
      if (telV.replace(/[^0-9]/g, '').length < 6) { zoneMsg.replaceChildren(h('div', { class: 'v-erreur', role: 'alert' }, ERREURS.telephone_invalide)); tel.focus(); return; }
      bouton.disabled = true; bouton.textContent = 'Envoi en cours…';
      DK.stockageEcrire('dukaa-client-nom', nomV); DK.stockageEcrire('dukaa-client-tel', telV);
      envoyerCommande({ nom: nomV, tel: telV, adresse: adr.value.trim(), note: note.value.trim() }).then(function (res) {
        if (res && res.erreur) {
          zoneMsg.replaceChildren(h('div', { class: 'v-erreur', role: 'alert' }, res.erreur));
          bouton.disabled = false; bouton.textContent = 'Commander sur WhatsApp';
        }
      });
    } },
      h('div', { class: 'v-champ' }, h('label', { for: 'c-nom' }, 'Votre nom'), nom),
      h('div', { class: 'v-champ' }, h('label', { for: 'c-tel' }, 'Votre téléphone'), tel),
      h('div', { class: 'v-champ' }, h('label', { for: 'c-adr' }, 'Adresse de livraison (facultatif)'), adr),
      h('div', { class: 'v-champ' }, h('label', { for: 'c-note' }, 'Note pour le commerçant (facultatif)'), note),
      zoneMsg, bouton,
      h('p', { class: 'v-note' }, 'Vous payez le commerçant directement. Dukaa ne touche pas à votre argent.'));

    remplirFeuille('Mon panier', h('div', null,
      lignes().map(function (l) {
        return h('div', { class: 'v-ligne' },
          h('div', { class: 'nom' }, l.p.nom),
          pas(l.p, l.q),
          h('div', { class: 'pu' }, montant(l.p.prix, dev) + ' × ' + l.q + ' = ' + montant(l.p.prix * l.q, dev)));
      }),
      h('div', { class: 'v-total' }, h('span', null, 'Total'), h('span', null, montant(totalPanier(), dev))),
      form));
  }

  /* ---------------- Envoi de la commande ---------------- */
  function messageWhatsApp(d) {
    var l = ['Nouvelle commande' + (d.numero ? ' ' + d.numero : '')];
    d.articles.forEach(function (a) { l.push(a.quantite + ' × ' + a.nom + ' : ' + montant(a.prix * a.quantite, d.devise)); });
    l.push('', 'Total : ' + montant(d.total, d.devise), '', 'Nom : ' + d.nom, 'Téléphone : ' + d.tel);
    if (d.adresse) l.push('Adresse : ' + d.adresse);
    if (d.note) l.push('Note : ' + d.note);
    return l.join('\n');
  }

  function envoyerCommande(saisie) {
    var b = etat.boutique, brutL = lignes();
    var articlesRpc = brutL.map(function (l) { return { id: l.p.id, quantite: l.q }; });
    var local = {
      numero: null, devise: b.devise, total: totalPanier(), nom: saisie.nom, tel: saisie.tel, adresse: saisie.adresse, note: saisie.note,
      articles: brutL.map(function (l) { return { nom: l.p.nom, prix: l.p.prix, quantite: l.q }; })
    };
    var delai = new Promise(function (resolve) { setTimeout(function () { resolve({ delai: true }); }, 5000); });
    var appel = sb.rpc('passer_commande', { slug: slug, articles: articlesRpc, nom: saisie.nom, tel: saisie.tel, adresse: saisie.adresse, note: saisie.note })
      .then(function (r) { return r; }, function () { return { error: { code: 'RESEAU' } }; });

    return Promise.race([appel, delai]).then(function (r) {
      if (r.delai || (r.error && r.error.code !== 'P0001')) {
        // La base ne répond pas : on ne perd jamais une vente, WhatsApp s'ouvre quand même.
        return confirmer(local, false);
      }
      if (r.error) {
        var cle = String(r.error.message || '').trim();
        if (cle === 'abonnement_expire') return confirmerBoutiqueFermee();
        if (cle === 'produit_indisponible') {
          return chargerProduits().then(function () {
            restaurerPanier(); dessinerGrille(); dessinerBarre();
            if (nbArticles() === 0) fermerFeuille(); else dessinerFeuillePanier();
            return { erreur: 'Un produit n\u2019est plus disponible. Votre panier a été mis à jour, vérifiez-le puis réessayez.' };
          }).catch(function () { return { erreur: 'Un produit n\u2019est plus disponible. Rechargez la page.' }; });
        }
        return { erreur: ERREURS[cle] || 'La commande n\u2019a pas pu être enregistrée. Réessayez.' };
      }
      var d = r.data || {};
      return confirmer({
        numero: d.numero, devise: d.devise || b.devise, total: d.total, nom: saisie.nom, tel: saisie.tel, adresse: saisie.adresse, note: saisie.note,
        articles: Array.isArray(d.articles) && d.articles.length ? d.articles : local.articles
      }, true, d.whatsapp);
    });
  }

  function confirmer(d, enregistree, numeroWhatsApp) {
    var b = etat.boutique;
    var lien = DK.lienWhatsApp(numeroWhatsApp || b.whatsapp, messageWhatsApp(d));
    etat.panier = {}; sauverPanier(); dessinerGrille();
    ouvrirFeuille('confirmation');
    remplirFeuille(enregistree ? 'Commande envoyée' : 'Presque terminé', h('div', { class: 'v-confirm' },
      enregistree ? h('div', null, h('div', { class: 'numero' }, d.numero), h('p', null, 'Total : ' + montant(d.total, d.devise) + '. Gardez ce numéro.'))
        : h('p', null, 'Nous n\u2019avons pas pu enregistrer votre commande en ligne. Envoyez-la au commerçant sur WhatsApp, elle arrivera directement chez lui.'),
      h('a', { class: 'v-btn v-btn-accent v-btn-plein', href: lien }, 'Ouvrir WhatsApp'),
      h('p', { class: 'v-note' }, 'WhatsApp s\u2019ouvre avec votre commande prête. Il ne reste qu\u2019à l\u2019envoyer.')));
    setTimeout(function () { window.location.href = lien; }, 600);
    return { ok: true };
  }

  function confirmerBoutiqueFermee() {
    var b = etat.boutique;
    ouvrirFeuille('confirmation');
    remplirFeuille('Commandes fermées', h('div', { class: 'v-confirm' },
      h('p', null, 'Cette boutique ne prend plus de commandes en ligne pour le moment. Vous pouvez écrire directement au commerçant.'),
      h('a', { class: 'v-btn v-btn-accent v-btn-plein', href: DK.lienWhatsApp(b.whatsapp, 'Bonjour, je voudrais commander chez ' + b.nom + '.') }, 'Écrire sur WhatsApp')));
    return { ok: true };
  }

  charger();
})();
