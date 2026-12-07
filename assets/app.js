/* Dukaa — tableau de bord du commerçant */
(function () {
  'use strict';

  var h = DK.h, montant = DK.montant;
  var racine = document.getElementById('racine');
  var zoneToasts = document.getElementById('toasts');
  var sb = DK.creerClient();

  var etat = {
    user: null, boutique: null, commandes: [], produits: [],
    vue: 'ensemble', filtre: 'toutes', canal: null, modeAuth: 'connexion',
    recuperation: false, demarrage: false
  };
  var cadre = null; // références du tableau de bord (monté une seule fois)

  var LIBELLES = { nouvelle: 'Nouvelle', en_preparation: 'En préparation', livree: 'Livrée', annulee: 'Annulée' };
  var COULEURS = [
    { nom: 'Malachite', hex: '#0B6B4F' }, { nom: 'Brique', hex: '#B3392B' },
    { nom: 'Ambre', hex: '#B8650B' }, { nom: 'Bleu nuit', hex: '#1F4E8C' },
    { nom: 'Sarcelle', hex: '#0E7C86' }, { nom: 'Olive', hex: '#5E7A1E' },
    { nom: 'Terre', hex: '#8A5A3B' }, { nom: 'Encre', hex: '#14110F' }
  ];

  if (!sb) {
    racine.appendChild(h('div', { class: 'auth' }, h('div', { class: 'auth-carte' },
      h('h1', null, 'Dukaa ne s\u2019est pas chargé'),
      h('p', { class: 'sous' }, 'Vérifiez votre connexion internet, puis rechargez la page.'),
      h('button', { class: 'btn btn-primaire btn-plein', onclick: function () { location.reload(); } }, 'Recharger'))));
    return;
  }

  /* ---------------- Utilitaires ---------------- */
  function traduire(err) {
    var m = String((err && err.message) || '').toLowerCase();
    if (m.indexOf('invalid login') >= 0) return 'E-mail ou mot de passe incorrect.';
    if (m.indexOf('not confirmed') >= 0) return 'Confirmez d\u2019abord votre e-mail : ouvrez le message que nous vous avons envoyé.';
    if (m.indexOf('already registered') >= 0 || m.indexOf('already been registered') >= 0) return 'Cet e-mail a déjà un compte. Connectez-vous.';
    if (m.indexOf('password') >= 0 && (m.indexOf('character') >= 0 || m.indexOf('weak') >= 0)) return 'Le mot de passe doit avoir au moins 8 caractères.';
    if (m.indexOf('rate limit') >= 0 || m.indexOf('too many') >= 0) return 'Trop de tentatives. Attendez quelques minutes, puis réessayez.';
    if (m.indexOf('failed to fetch') >= 0 || m.indexOf('network') >= 0) return 'Pas de connexion. Vérifiez votre réseau et réessayez.';
    if (m.indexOf('boutiques_slug_check') >= 0) return 'Adresse non valide : 3 à 30 lettres minuscules, chiffres ou tirets.';
    if (m.indexOf('boutiques_whatsapp_check') >= 0) return 'Numéro WhatsApp non valide. Écrivez-le avec l\u2019indicatif, par exemple +243970000000.';
    if (m.indexOf('permission denied') >= 0 || m.indexOf('row-level security') >= 0) return 'Action refusée. Reconnectez-vous et réessayez.';
    return 'Une erreur est survenue. Réessayez dans un instant.';
  }

  function toast(contenu) {
    var t = h('div', { class: 'toast' }, contenu);
    zoneToasts.appendChild(t);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 6000);
  }

  function debutDuJour(d) { var x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
  function quand(iso) {
    var d = new Date(iso), diff = (Date.now() - d.getTime()) / 60000;
    if (diff < 1) return 'à l\u2019instant';
    if (diff < 60) return 'il y a ' + Math.floor(diff) + ' min';
    if (diff < 60 * 24) return 'il y a ' + Math.floor(diff / 60) + ' h';
    return d.toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  }
  function dateLongue(iso) { return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }); }
  function urlBoutique() { return location.origin + '/b/' + etat.boutique.slug; }
  function montrer(el) { racine.replaceChildren(el); window.scrollTo(0, 0); }

  function champ(id, etiquette, input, aide) {
    return h('div', { class: 'champ' },
      h('label', { for: id }, etiquette), input, aide ? h('p', { class: 'aide' }, aide) : null);
  }
  function messageErreur(texte) { return h('div', { class: 'erreur-msg', role: 'alert' }, texte); }

  /* ---------------- Connexion / inscription ---------------- */
  function ecranAuth(info) {
    var mode = etat.modeAuth;
    var zoneMsg = h('div');
    var email = h('input', { type: 'email', id: 'email', autocomplete: 'email', required: true, inputmode: 'email' });
    var mdp = h('input', { type: 'password', id: 'mdp', required: true, minlength: 8,
      autocomplete: mode === 'connexion' ? 'current-password' : 'new-password' });
    var bouton = h('button', { class: 'btn btn-primaire btn-plein', type: 'submit' });

    function onglet(m, texte) {
      return h('button', { type: 'button', role: 'tab', 'aria-selected': String(mode === m),
        onclick: function () { etat.modeAuth = m; ecranAuth(); } }, texte);
    }

    var titres = {
      connexion: ['Bon retour', 'Connectez-vous pour gérer votre boutique.', 'Se connecter'],
      inscription: ['Créez votre boutique', '14 jours gratuits, sans carte bancaire.', 'Créer mon compte'],
      oubli: ['Mot de passe oublié', 'Nous vous envoyons un lien pour en choisir un nouveau.', 'Envoyer le lien'],
      nouveau: ['Nouveau mot de passe', 'Choisissez un mot de passe d\u2019au moins 8 caractères.', 'Enregistrer']
    };
    var t = titres[mode];
    bouton.textContent = t[2];

    var form = h('form', { novalidate: false, onsubmit: function (e) {
      e.preventDefault();
      zoneMsg.replaceChildren();
      bouton.disabled = true;
      var adresse = email.value.trim(), pass = mdp.value;
      var action;
      if (mode === 'connexion') {
        action = sb.auth.signInWithPassword({ email: adresse, password: pass }).then(function (r) { if (r.error) throw r.error; });
      } else if (mode === 'inscription') {
        action = sb.auth.signUp({ email: adresse, password: pass, options: { emailRedirectTo: location.origin + '/app.html' } })
          .then(function (r) {
            if (r.error) throw r.error;
            if (r.data && r.data.user && r.data.user.identities && r.data.user.identities.length === 0) {
              throw new Error('already registered');
            }
            if (!r.data.session) {
              zoneMsg.replaceChildren(h('div', { class: 'info-msg' },
                'Un message de confirmation vient d\u2019être envoyé à ' + adresse + '. Ouvrez-le pour activer votre compte, puis revenez ici.'));
            }
          });
      } else if (mode === 'oubli') {
        action = sb.auth.resetPasswordForEmail(adresse, { redirectTo: location.origin + '/app.html' })
          .then(function (r) {
            if (r.error) throw r.error;
            zoneMsg.replaceChildren(h('div', { class: 'info-msg' }, 'Si un compte existe pour ' + adresse + ', un lien vient d\u2019être envoyé.'));
          });
      } else {
        action = sb.auth.updateUser({ password: pass }).then(function (r) {
          if (r.error) throw r.error;
          etat.recuperation = false;
          history.replaceState(null, '', location.pathname);
          etat.modeAuth = 'connexion';
          return sb.auth.getSession().then(function (s) {
            if (s.data && s.data.session) { etat.user = s.data.session.user; etat.demarrage = false; demarrer(); }
            else ecranAuth('Mot de passe changé. Connectez-vous.');
          });
        });
      }
      action.catch(function (err) { zoneMsg.replaceChildren(messageErreur(traduire(err))); })
        .then(function () { bouton.disabled = false; });
    } },
      mode === 'nouveau' ? null : champ('email', 'Adresse e-mail', email),
      mode === 'oubli' ? null : champ('mdp', mode === 'nouveau' ? 'Nouveau mot de passe' : 'Mot de passe', mdp,
        mode === 'inscription' ? 'Au moins 8 caractères.' : null),
      zoneMsg, bouton);

    var pied = null;
    if (mode === 'connexion') {
      pied = h('button', { class: 'lien-discret', type: 'button', onclick: function () { etat.modeAuth = 'oubli'; ecranAuth(); } }, 'Mot de passe oublié');
    } else if (mode === 'oubli') {
      pied = h('button', { class: 'lien-discret', type: 'button', onclick: function () { etat.modeAuth = 'connexion'; ecranAuth(); } }, 'Revenir à la connexion');
    }

    montrer(h('main', { class: 'auth' }, h('div', { class: 'auth-carte' },
      h('a', { href: '/', 'aria-label': 'Dukaa, accueil' }, h('img', { class: 'logo', src: '/assets/dukaa-logo.svg', alt: 'Dukaa', width: 160, height: 34 })),
      (mode === 'connexion' || mode === 'inscription') ? h('div', { class: 'onglets-auth', role: 'tablist' },
        onglet('inscription', 'Créer ma boutique'), onglet('connexion', 'Se connecter')) : null,
      h('h1', null, t[0]), h('p', { class: 'sous' }, t[1]),
      info ? h('div', { class: 'info-msg' }, info) : null,
      form, pied)));
  }

  /* ---------------- Assistant de première boutique ---------------- */
  function ecranAssistant() {
    var slugManuel = false;
    var zoneMsg = h('div');
    var nom = h('input', { type: 'text', id: 'a-nom', required: true, maxlength: 80, autocomplete: 'organization', placeholder: 'Boulangerie Amani' });
    var tel = h('input', { type: 'tel', id: 'a-tel', required: true, inputmode: 'tel', autocomplete: 'tel', placeholder: '+243 970 000 000' });
    var devise = h('select', { id: 'a-devise' }, Object.keys(DK.NOMS_DEVISES).map(function (c) {
      return h('option', { value: c }, DK.NOMS_DEVISES[c]);
    }));
    var slug = h('input', { type: 'text', id: 'a-slug', maxlength: 30, autocapitalize: 'none', spellcheck: 'false' });
    var apercu = h('code', { class: 'mono' });
    function maj() { apercu.textContent = location.host + '/b/' + (slug.value || '…'); }
    nom.addEventListener('input', function () { if (!slugManuel) { slug.value = nom.value.trim() ? DK.slugify(nom.value) : ''; } maj(); });
    slug.addEventListener('input', function () { slugManuel = true; slug.value = slug.value.toLowerCase().replace(/[^a-z0-9-]/g, ''); maj(); });
    maj();

    var bouton = h('button', { class: 'btn btn-primaire btn-plein', type: 'submit' }, 'Créer ma boutique');
    var form = h('form', { onsubmit: function (e) {
      e.preventDefault(); zoneMsg.replaceChildren();
      var numero = DK.normaliserTel(tel.value);
      if (!numero) { zoneMsg.replaceChildren(messageErreur('Écrivez votre numéro WhatsApp avec l\u2019indicatif du pays, par exemple +243970000000.')); return; }
      var base = slug.value || DK.slugify(nom.value);
      if (!/^[a-z0-9-]{3,30}$/.test(base)) { zoneMsg.replaceChildren(messageErreur('Adresse non valide : 3 à 30 lettres minuscules, chiffres ou tirets.')); return; }
      bouton.disabled = true;
      creerBoutique({ slug: base, nom: nom.value.trim(), whatsapp: numero, devise: devise.value }, !slugManuel, 0)
        .then(function () { etat.demarrage = false; return demarrer(); })
        .catch(function (err) {
          var m = String((err && err.message) || '');
          if (m.indexOf('slug') >= 0 && (err.code === '23505')) zoneMsg.replaceChildren(messageErreur('Cette adresse est déjà prise. Choisissez-en une autre.'));
          else zoneMsg.replaceChildren(messageErreur(traduire(err)));
          bouton.disabled = false;
        });
    } },
      champ('a-nom', 'Nom de votre boutique', nom),
      champ('a-tel', 'Votre numéro WhatsApp', tel, 'Les commandes arriveront sur ce numéro.'),
      champ('a-devise', 'Devise', devise),
      champ('a-slug', 'Adresse de votre boutique', slug, 'Proposée automatiquement. Vous pouvez la changer maintenant, pas après.'),
      h('div', { class: 'champ' }, apercu),
      zoneMsg, bouton);

    montrer(h('main', { class: 'auth' }, h('div', { class: 'auth-carte' },
      h('img', { class: 'logo', src: '/assets/dukaa-logo.svg', alt: 'Dukaa', width: 160, height: 34 }),
      h('h1', null, 'Votre boutique en 3 champs'),
      h('p', { class: 'sous' }, 'Vous ajouterez vos produits juste après.'),
      form,
      h('button', { class: 'lien-discret', type: 'button', onclick: function () { sb.auth.signOut(); } }, 'Se déconnecter'))));
  }

  function creerBoutique(donnees, autoriserVariante, essai) {
    return sb.from('boutiques').insert(donnees).then(function (r) {
      if (!r.error) return; // l'e-mail de bienvenue part automatiquement (déclencheur côté base)
      var m = String(r.error.message || '');
      if (r.error.code === '23505' && m.indexOf('proprietaire') >= 0) return; // boutique déjà créée
      if (r.error.code === '23505' && m.indexOf('slug') >= 0 && autoriserVariante && essai < 3) {
        var d2 = Object.assign({}, donnees, { slug: donnees.slug.slice(0, 26).replace(/-+$/, '') + '-' + Math.floor(10 + Math.random() * 90) });
        return creerBoutique(d2, autoriserVariante, essai + 1);
      }
      throw r.error;
    });
  }

  /* ---------------- Données ---------------- */
  function chargerBoutique() {
    return sb.rpc('ma_boutique').then(function (r) {
      if (r.error) throw r.error;
      etat.boutique = (r.data && r.data.id) ? r.data : null;
    });
  }
  function chargerCommandes() {
    if (!etat.boutique) return Promise.resolve();
    var depuis = new Date(Date.now() - 60 * 86400000).toISOString();
    return sb.from('commandes').select('*').eq('boutique_id', etat.boutique.id)
      .gte('created_at', depuis).order('created_at', { ascending: false }).limit(500)
      .then(function (r) { if (r.error) throw r.error; etat.commandes = r.data || []; });
  }
  function chargerProduits() {
    if (!etat.boutique) return Promise.resolve();
    return sb.from('produits').select('*').eq('boutique_id', etat.boutique.id)
      .order('ordre', { ascending: true }).order('created_at', { ascending: true })
      .then(function (r) { if (r.error) throw r.error; etat.produits = r.data || []; });
  }

  function demarrer() {
    if (etat.demarrage) return Promise.resolve();
    etat.demarrage = true;
    montrer(h('div', { class: 'auth' }, h('p', { class: 'doux' }, 'Chargement…')));
    return chargerBoutique().then(function () {
      if (!etat.boutique) { etat.demarrage = false; ecranAssistant(); return; }
      return Promise.all([chargerCommandes(), chargerProduits()]).then(function () {
        abonnerTempsReel();
        monterTableau();
      });
    }).catch(function (err) {
      etat.demarrage = false;
      montrer(h('div', { class: 'auth' }, h('div', { class: 'auth-carte' },
        messageErreur(traduire(err)),
        h('button', { class: 'btn btn-primaire btn-plein', onclick: function () { demarrer(); } }, 'Réessayer'),
        h('button', { class: 'lien-discret', onclick: function () { sb.auth.signOut(); } }, 'Se déconnecter'))));
    });
  }

  function abonnerTempsReel() {
    if (etat.canal) { sb.removeChannel(etat.canal); etat.canal = null; }
    var id = etat.boutique.id;
    etat.canal = sb.channel('commandes-' + id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'commandes', filter: 'boutique_id=eq.' + id }, function (p) {
        if (p.eventType === 'INSERT') {
          if (!etat.commandes.some(function (c) { return c.id === p.new.id; })) {
            etat.commandes.unshift(p.new);
            toast(['Nouvelle commande ', h('span', { class: 'mono' }, p.new.numero), ' · ' + montant(p.new.total, etat.boutique.devise)]);
          }
        } else if (p.eventType === 'UPDATE') {
          etat.commandes = etat.commandes.map(function (c) { return c.id === p.new.id ? p.new : c; });
        }
        rafraichir();
      }).subscribe();
  }
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && etat.boutique && cadre) { chargerCommandes().then(rafraichir).catch(function () {}); }
  });

  /* ---------------- Cadre du tableau de bord ---------------- */
  var VUES = [
    ['ensemble', 'Ensemble'], ['commandes', 'Commandes'], ['produits', 'Produits'],
    ['boutique', 'Boutique'], ['abonnement', 'Abonnement']
  ];

  function nbNouvelles() { return etat.commandes.filter(function (c) { return c.statut === 'nouvelle'; }).length; }

  function monterTableau() {
    var contenu = h('main', { class: 'conteneur tableau', id: 'contenu' });
    var nav = h('nav', { class: 'nav-app', 'aria-label': 'Sections' });
    var nomEl = h('span', { class: 'nom-boutique' });
    var entete = h('header', { class: 'app-entete' }, h('div', { class: 'conteneur' },
      h('img', { src: '/assets/dukaa-symbole.svg', alt: 'Dukaa', width: 28, height: 28 }),
      h('div', { class: 'qui' }, nomEl,
        h('a', { class: 'btn btn-texte btn-petit', id: 'lien-vitrine', target: '_blank', rel: 'noopener' }, 'Ma vitrine'),
        h('button', { class: 'btn btn-texte btn-petit', onclick: function () { sb.auth.signOut(); } }, 'Quitter'))));
    cadre = { contenu: contenu, nav: nav, nomEl: nomEl, entete: entete };
    racine.replaceChildren(entete, nav, contenu);
    majCadre();
    afficherVue(etat.vue);
  }

  function majCadre() {
    cadre.nomEl.textContent = etat.boutique.nom;
    var lien = document.getElementById('lien-vitrine');
    lien.setAttribute('href', '/b/' + etat.boutique.slug);
    cadre.nav.replaceChildren.apply(cadre.nav, VUES.map(function (v) {
      var n = v[0] === 'commandes' ? nbNouvelles() : 0;
      return h('button', { 'aria-current': etat.vue === v[0] ? 'page' : null, onclick: function () { afficherVue(v[0]); } },
        v[1], n > 0 ? h('span', { class: 'pastille-nb' }, String(n)) : null);
    }));
  }

  function afficherVue(nom) {
    etat.vue = nom;
    majCadre();
    var fabrique = { ensemble: vueEnsemble, commandes: vueCommandes, produits: vueProduits, boutique: vueBoutique, abonnement: vueAbonnement }[nom];
    cadre.contenu.replaceChildren(fabrique());
    window.scrollTo(0, 0);
  }

  function rafraichir() {
    if (!cadre) return;
    majCadre();
    if (etat.vue === 'ensemble' || etat.vue === 'commandes') {
      var y = window.scrollY;
      cadre.contenu.replaceChildren((etat.vue === 'ensemble' ? vueEnsemble : vueCommandes)());
      window.scrollTo(0, y);
    }
  }

  /* ---------------- Vue d'ensemble ---------------- */
  function vueEnsemble() {
    var dev = etat.boutique.devise;
    var valides = etat.commandes.filter(function (c) { return c.statut !== 'annulee'; });
    var aujourdhui0 = debutDuJour(new Date());
    var jours = [];
    for (var i = 6; i >= 0; i--) {
      var d = new Date(aujourdhui0); d.setDate(d.getDate() - i);
      var f = new Date(d); f.setDate(f.getDate() + 1);
      jours.push({ debut: d, fin: f, total: 0, nb: 0 });
    }
    valides.forEach(function (o) {
      var t = new Date(o.created_at).getTime();
      jours.forEach(function (j) { if (t >= j.debut.getTime() && t < j.fin.getTime()) { j.total += o.total; j.nb += 1; } });
    });
    var auj = jours[6];
    var total7 = jours.reduce(function (s, j) { return s + j.total; }, 0);
    var nb7 = jours.reduce(function (s, j) { return s + j.nb; }, 0);
    var panier = nb7 ? Math.round(total7 / nb7) : 0;

    function stat(valeur, legende) {
      return h('div', { class: 'stat' }, h('div', { class: 'valeur' }, valeur), h('div', { class: 'legende' }, legende));
    }

    var dernieres = etat.commandes.slice(0, 5);
    return h('div', null,
      h('h1', { class: 'titre-page' }, 'Aujourd\u2019hui'),
      etat.produits.length === 0 ? h('div', { class: 'info-msg' }, 'Votre boutique est prête. ',
        h('button', { class: 'btn-texte btn', onclick: function () { afficherVue('produits'); } }, 'Ajoutez votre premier produit')) : null,
      h('div', { class: 'grille-stats' },
        stat(String(auj.nb), 'Commandes aujourd\u2019hui'),
        stat(montant(auj.total, dev), 'Ventes aujourd\u2019hui'),
        stat(montant(total7, dev), 'Ventes sur 7 jours'),
        stat(montant(panier, dev), 'Panier moyen')),
      h('section', { class: 'bloc' }, h('h2', null, 'Ventes des 7 derniers jours'), graphique(jours, dev)),
      h('section', { class: 'bloc' },
        h('h2', null, 'Dernières commandes'),
        dernieres.length ? dernieres.map(function (o) { return carteCommande(o); })
          : h('div', { class: 'vide' }, h('strong', null, 'Aucune commande pour le moment'),
              'Partagez le lien de votre boutique pour recevoir la première.'),
        etat.commandes.length > 5 ? h('button', { class: 'btn', onclick: function () { afficherVue('commandes'); } }, 'Voir toutes les commandes') : null));
  }

  function graphique(jours, dev) {
    var NS = 'http://www.w3.org/2000/svg';
    var max = Math.max.apply(null, jours.map(function (j) { return j.total; }).concat([1]));
    var W = 336, H = 156, base = 124, hauteurMax = 96, largeur = 32, pas = 48;
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.setAttribute('class', 'graphique');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Ventes par jour : ' + jours.map(function (j) {
      return j.debut.toLocaleDateString('fr-FR', { weekday: 'long' }) + ' ' + montant(j.total, dev);
    }).join(', '));
    jours.forEach(function (j, i) {
      var x = 8 + i * pas;
      var hh = j.total > 0 ? Math.max(4, Math.round((j.total / max) * hauteurMax)) : 3;
      var r = document.createElementNS(NS, 'rect');
      r.setAttribute('x', x); r.setAttribute('y', base - hh); r.setAttribute('width', largeur); r.setAttribute('height', hh);
      r.setAttribute('rx', 4); r.setAttribute('class', 'barre' + (j.total > 0 ? '' : ' vide'));
      var tt = document.createElementNS(NS, 'title');
      tt.textContent = j.debut.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) + ' : ' + montant(j.total, dev);
      r.appendChild(tt);
      svg.appendChild(r);
      var lab = document.createElementNS(NS, 'text');
      lab.setAttribute('x', x + largeur / 2); lab.setAttribute('y', base + 18); lab.setAttribute('text-anchor', 'middle');
      if (i === 6) lab.setAttribute('class', 'jour-courant');
      lab.textContent = j.debut.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '');
      svg.appendChild(lab);
      if (j.total > 0 && (i === 6 || j.total === max)) {
        var val = document.createElementNS(NS, 'text');
        val.setAttribute('x', x + largeur / 2); val.setAttribute('y', base - hh - 6); val.setAttribute('text-anchor', 'middle');
        val.textContent = abreger(j.total);
        svg.appendChild(val);
      }
    });
    return svg;
  }
  function abreger(n) {
    if (n >= 1000000) return (Math.round(n / 100000) / 10).toString().replace('.', ',') + ' M';
    if (n >= 10000) return Math.round(n / 1000) + ' k';
    if (n >= 1000) return (Math.round(n / 100) / 10).toString().replace('.', ',') + ' k';
    return String(n);
  }

  /* ---------------- Commandes ---------------- */
  function vueCommandes() {
    var filtres = [['toutes', 'Toutes'], ['nouvelle', 'Nouvelles'], ['en_preparation', 'En préparation'], ['livree', 'Livrées'], ['annulee', 'Annulées']];
    var liste = etat.commandes.filter(function (c) { return etat.filtre === 'toutes' || c.statut === etat.filtre; });
    return h('div', null,
      h('h1', { class: 'titre-page' }, 'Commandes'),
      h('div', { class: 'filtres', role: 'group', 'aria-label': 'Filtrer par statut' }, filtres.map(function (f) {
        var n = f[0] === 'toutes' ? etat.commandes.length : etat.commandes.filter(function (c) { return c.statut === f[0]; }).length;
        return h('button', { 'aria-pressed': String(etat.filtre === f[0]), onclick: function () { etat.filtre = f[0]; rafraichir(); } }, f[1] + ' (' + n + ')');
      })),
      liste.length ? liste.map(function (o) { return carteCommande(o); })
        : h('div', { class: 'vide' }, h('strong', null, 'Aucune commande ici'),
            etat.filtre === 'toutes' ? 'Les commandes de vos clients apparaîtront ici dès qu\u2019elles arrivent.' : 'Aucune commande avec ce statut.'));
  }

  function carteCommande(o) {
    var dev = etat.boutique.devise;
    var articles = Array.isArray(o.articles) ? o.articles : [];
    var boutons = [];
    function changer(statut, libelle, extra) {
      return h('button', { class: 'btn btn-petit ' + (extra || ''), onclick: function (e) {
        e.currentTarget.disabled = true;
        sb.from('commandes').update({ statut: statut }).eq('id', o.id).then(function (r) {
          if (r.error) { toast(traduire(r.error)); rafraichir(); return; }
          etat.commandes = etat.commandes.map(function (c) { return c.id === o.id ? Object.assign({}, c, { statut: statut }) : c; });
          rafraichir();
        });
      } }, libelle);
    }
    if (o.statut === 'nouvelle') boutons.push(changer('en_preparation', 'En préparation'));
    if (o.statut === 'nouvelle' || o.statut === 'en_preparation') boutons.push(changer('livree', 'Livrée', 'btn-primaire'));
    if (o.statut !== 'livree' && o.statut !== 'annulee') boutons.push(changer('annulee', 'Annulée', 'btn-danger'));
    var chiffres = String(o.client_tel || '').replace(/[^0-9]/g, '');
    if (chiffres) boutons.push(h('a', { class: 'btn btn-petit', target: '_blank', rel: 'noopener',
      href: DK.lienWhatsApp(chiffres, 'Bonjour ' + o.client_nom + ', votre commande ' + o.numero + ' chez ' + etat.boutique.nom + ' : ') }, 'Écrire au client'));

    return h('article', { class: 'commande ' + o.statut },
      h('div', { class: 'tete' },
        h('span', { class: 'num' }, o.numero),
        h('span', { class: 'badge ' + o.statut }, LIBELLES[o.statut] || o.statut)),
      h('div', { class: 'quand' }, quand(o.created_at)),
      h('div', { class: 'client' }, o.client_nom),
      h('div', { class: 'detail' }, o.client_tel),
      o.adresse ? h('div', { class: 'detail' }, o.adresse) : null,
      o.note ? h('div', { class: 'detail' }, 'Note : ' + o.note) : null,
      h('ul', null, articles.map(function (a) {
        return h('li', null, h('span', null, a.quantite + ' × ' + a.nom), h('span', null, montant(a.prix * a.quantite, dev)));
      })),
      h('div', { class: 'total' }, h('span', null, 'Total'), h('span', null, montant(o.total, dev))),
      h('div', { class: 'boutons' }, boutons));
  }

  /* ---------------- Produits ---------------- */
  function vueProduits() {
    var dev = etat.boutique.devise;
    var zoneForm = h('div');
    var liste = h('div');

    function ouvrirFormulaire(p) { zoneForm.replaceChildren(formulaireProduit(p, fermer)); zoneForm.scrollIntoView({ block: 'start' }); }
    function fermer(recharger) {
      zoneForm.replaceChildren();
      if (recharger) chargerProduits().then(dessiner).catch(function (e) { toast(traduire(e)); });
    }
    function dessiner() {
      liste.replaceChildren.apply(liste, etat.produits.length ? etat.produits.map(function (p) {
        return h('article', { class: 'produit-ligne' + (p.actif ? '' : ' masque') },
          DK.urlHttps(p.photo_url) ? h('img', { class: 'vignette', src: p.photo_url, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' })
            : h('div', { class: 'vignette', 'aria-hidden': 'true' }, p.nom.slice(0, 1).toUpperCase()),
          h('div', null,
            h('div', { class: 'nom' }, p.nom),
            h('div', { class: 'detail doux' }, montant(p.prix, dev) + (p.categorie ? ' · ' + p.categorie : '') + (p.actif ? '' : ' · masqué')),
            ),
          h('div', { class: 'boutons' },
            h('button', { class: 'btn btn-petit', onclick: function () { ouvrirFormulaire(p); } }, 'Modifier'),
            h('button', { class: 'btn btn-petit', onclick: function () {
              sb.from('produits').update({ actif: !p.actif }).eq('id', p.id).then(function (r) {
                if (r.error) { toast(traduire(r.error)); return; }
                chargerProduits().then(dessiner);
              });
            } }, p.actif ? 'Masquer' : 'Afficher'),
            h('button', { class: 'btn btn-petit btn-danger', onclick: function () {
              if (!window.confirm('Supprimer « ' + p.nom + ' » ? Les anciennes commandes ne changent pas.')) return;
              sb.from('produits').delete().eq('id', p.id).then(function (r) {
                if (r.error) { toast(traduire(r.error)); return; }
                supprimerPhoto(p.photo_url);
                chargerProduits().then(dessiner);
              });
            } }, 'Supprimer')));
      }) : [h('div', { class: 'vide' }, h('strong', null, 'Aucun produit'), 'Ajoutez un produit avec sa photo et son prix. Vos clients le verront tout de suite.')]);
    }
    dessiner();
    return h('div', null,
      h('h1', { class: 'titre-page' }, 'Produits'),
      h('p', { style: { 'margin-bottom': '16px' } }, h('button', { class: 'btn btn-primaire', onclick: function () { ouvrirFormulaire(null); } }, 'Ajouter un produit')),
      zoneForm, liste);
  }

  function formulaireProduit(p, fermer) {
    var zoneMsg = h('div');
    var nom = h('input', { type: 'text', id: 'p-nom', required: true, maxlength: 120, value: p ? p.nom : '' });
    var prix = h('input', { type: 'text', id: 'p-prix', required: true, inputmode: 'numeric', autocomplete: 'off', value: p ? String(p.prix) : '' });
    var cat = h('input', { type: 'text', id: 'p-cat', maxlength: 60, list: 'p-cats', value: p && p.categorie ? p.categorie : '' });
    var cats = h('datalist', { id: 'p-cats' }, Array.from(new Set(etat.produits.map(function (x) { return x.categorie; }).filter(Boolean))).map(function (c) { return h('option', { value: c }); }));
    var desc = h('textarea', { id: 'p-desc', maxlength: 500 }); desc.value = p && p.description ? p.description : '';
    var fichier = h('input', { type: 'file', id: 'p-photo', accept: 'image/jpeg,image/png,image/webp' });
    var apercu = h('img', { class: 'vignette', alt: 'Aperçu de la photo', src: p && DK.urlHttps(p.photo_url) ? p.photo_url : null, referrerpolicy: 'no-referrer' });
    if (!(p && DK.urlHttps(p.photo_url))) apercu.classList.add('cache');
    fichier.addEventListener('change', function () {
      if (fichier.files[0]) { apercu.src = URL.createObjectURL(fichier.files[0]); apercu.classList.remove('cache'); }
    });
    var bouton = h('button', { class: 'btn btn-primaire', type: 'submit' }, p ? 'Enregistrer' : 'Ajouter le produit');

    return h('form', { class: 'bloc formulaire-produit', onsubmit: function (e) {
      e.preventDefault(); zoneMsg.replaceChildren();
      var valPrix = prix.value.replace(/[\s\u00A0]/g, '');
      if (!/^\d{1,8}$/.test(valPrix) || Number(valPrix) > 10000000) {
        zoneMsg.replaceChildren(messageErreur('Écrivez le prix en chiffres entiers, sans virgule ni point. Exemple : 2500.')); return;
      }
      bouton.disabled = true;
      var envoi = Promise.resolve(p ? p.photo_url : null);
      if (fichier.files[0]) {
        envoi = DK.compresserImage(fichier.files[0], 1000, 0.82).then(function (blob) {
          var chemin = etat.user.id + '/' + DK.idAleatoire() + '.jpg';
          return sb.storage.from('produits').upload(chemin, blob, { contentType: 'image/jpeg', cacheControl: '31536000' }).then(function (r) {
            if (r.error) throw r.error;
            if (p) supprimerPhoto(p.photo_url);
            return sb.storage.from('produits').getPublicUrl(chemin).data.publicUrl;
          });
        });
      }
      envoi.then(function (urlPhoto) {
        var charge = { nom: nom.value.trim(), prix: Number(valPrix), categorie: cat.value.trim() || null,
          description: desc.value.trim() || null, photo_url: urlPhoto || null };
        if (p) return sb.from('produits').update(charge).eq('id', p.id);
        charge.boutique_id = etat.boutique.id;
        charge.ordre = etat.produits.reduce(function (m, x) { return Math.max(m, x.ordre || 0); }, 0) + 1;
        return sb.from('produits').insert(charge);
      }).then(function (r) {
        if (r && r.error) throw r.error;
        fermer(true);
      }).catch(function (err) {
        zoneMsg.replaceChildren(messageErreur(err && err.message && err.message.indexOf('Choisissez') === 0 ? err.message : traduire(err)));
        bouton.disabled = false;
      });
    } },
      h('h2', null, p ? 'Modifier le produit' : 'Nouveau produit'),
      champ('p-nom', 'Nom du produit', nom),
      champ('p-prix', 'Prix (' + (DK.SYMBOLES[etat.boutique.devise] || etat.boutique.devise) + ')', prix, 'Un nombre entier, sans virgule.'),
      champ('p-cat', 'Catégorie (facultatif)', cat), cats,
      champ('p-desc', 'Description (facultatif)', desc),
      champ('p-photo', 'Photo', fichier, 'Une photo claire, prise de près. Elle est réduite automatiquement.'),
      apercu, zoneMsg,
      h('div', { class: 'boutons', style: { display: 'flex', gap: '8px', 'margin-top': '14px', 'flex-wrap': 'wrap' } },
        bouton, h('button', { class: 'btn', type: 'button', onclick: function () { fermer(false); } }, 'Annuler')));
  }

  function supprimerPhoto(url) {
    var marque = '/object/public/produits/';
    if (typeof url !== 'string' || url.indexOf(marque) < 0) return;
    var chemin = decodeURIComponent(url.split(marque)[1] || '');
    if (chemin.indexOf(etat.user.id + '/') !== 0) return;
    sb.storage.from('produits').remove([chemin]).catch(function () {});
  }

  /* ---------------- Ma boutique ---------------- */
  function vueBoutique() {
    var b = etat.boutique;
    var zoneMsg = h('div');
    var nom = h('input', { type: 'text', id: 'b-nom', required: true, maxlength: 80, value: b.nom });
    var ville = h('input', { type: 'text', id: 'b-ville', maxlength: 80, value: b.ville || '' });
    var tel = h('input', { type: 'tel', id: 'b-tel', required: true, inputmode: 'tel', value: b.whatsapp });
    var desc = h('textarea', { id: 'b-desc', maxlength: 500 }); desc.value = b.description || '';
    var fichierLogo = h('input', { type: 'file', id: 'b-logo', accept: 'image/jpeg,image/png,image/webp' });
    var couleur = b.theme_couleur, mode = b.theme_mode, logoUrl = b.logo_url, nouveauLogo = null;

    var apLogo = h('div', { class: 'logo-ap' });
    var apNom = h('strong'); var apVille = h('div', { class: 'detail doux' }); var apBtn = h('span', { class: 'faux-bouton' }, 'Commander sur WhatsApp');
    var apEntete = h('div', { class: 'entete' }, apLogo, h('div', null, apNom, apVille));
    var apercu = h('div', { class: 'apercu' }, apEntete, h('div', { class: 'corps' }, apBtn));
    function majApercu() {
      apNom.textContent = nom.value || 'Votre boutique';
      apVille.textContent = ville.value || '';
      var sombre = mode === 'sombre';
      apercu.style.setProperty('background', sombre ? '#14110F' : '#FFFFFF');
      apercu.style.setProperty('color', sombre ? '#F6F1E9' : '#14110F');
      apVille.style.setProperty('color', sombre ? '#B9B2A6' : '#5B5650');
      apBtn.style.setProperty('background', couleur);
      apBtn.style.setProperty('color', DK.couleurTexteSur(couleur));
      apLogo.replaceChildren();
      var src = nouveauLogo || DK.urlHttps(logoUrl);
      if (src) { apLogo.appendChild(h('img', { src: src, alt: '', style: { width: '44px', height: '44px', 'border-radius': '12px', 'object-fit': 'cover' }, referrerpolicy: 'no-referrer' })); apLogo.style.setProperty('background', 'transparent'); }
      else { apLogo.textContent = (nom.value || 'D').slice(0, 1).toUpperCase(); apLogo.style.setProperty('background', couleur); apLogo.style.setProperty('color', DK.couleurTexteSur(couleur)); }
    }
    [nom, ville].forEach(function (i) { i.addEventListener('input', majApercu); });
    fichierLogo.addEventListener('change', function () { nouveauLogo = fichierLogo.files[0] ? URL.createObjectURL(fichierLogo.files[0]) : null; majApercu(); });

    var pastilles = h('div', { class: 'pastilles-couleur', role: 'radiogroup', 'aria-label': 'Couleur de la boutique' }, COULEURS.map(function (c) {
      var input = h('input', { type: 'radio', name: 'couleur', value: c.hex, checked: c.hex.toLowerCase() === couleur.toLowerCase(), 'aria-label': c.nom,
        onchange: function () { couleur = c.hex; majApercu(); } });
      var rond = h('span'); rond.style.setProperty('background', c.hex);
      return h('label', { title: c.nom }, input, rond);
    }));
    var choixMode = h('div', { class: 'choix-mode' }, [['clair', 'Clair'], ['sombre', 'Sombre']].map(function (m) {
      return h('label', null, h('input', { type: 'radio', name: 'mode', value: m[0], checked: mode === m[0], onchange: function () { mode = m[0]; majApercu(); } }), h('span', null, m[1]));
    }));
    majApercu();

    var bouton = h('button', { class: 'btn btn-primaire', type: 'submit' }, 'Enregistrer');
    var form = h('form', { class: 'bloc', onsubmit: function (e) {
      e.preventDefault(); zoneMsg.replaceChildren();
      var numero = DK.normaliserTel(tel.value);
      if (!numero) { zoneMsg.replaceChildren(messageErreur('Numéro WhatsApp non valide. Écrivez-le avec l\u2019indicatif, par exemple +243970000000.')); return; }
      bouton.disabled = true;
      var envoi = Promise.resolve(logoUrl);
      if (fichierLogo.files[0]) {
        envoi = DK.compresserImage(fichierLogo.files[0], 400, 0.85).then(function (blob) {
          var chemin = etat.user.id + '/logo-' + DK.idAleatoire() + '.jpg';
          return sb.storage.from('produits').upload(chemin, blob, { contentType: 'image/jpeg', cacheControl: '31536000' }).then(function (r) {
            if (r.error) throw r.error;
            supprimerPhoto(b.logo_url);
            return sb.storage.from('produits').getPublicUrl(chemin).data.publicUrl;
          });
        });
      }
      envoi.then(function (urlLogo) {
        return sb.from('boutiques').update({
          nom: nom.value.trim(), whatsapp: numero, description: desc.value.trim() || null, ville: ville.value.trim() || null,
          logo_url: urlLogo || null, theme_couleur: couleur, theme_mode: mode
        }).eq('id', b.id);
      }).then(function (r) {
        if (r.error) throw r.error;
        return chargerBoutique();
      }).then(function () { majCadre(); toast('Boutique enregistrée'); afficherVue('boutique'); })
        .catch(function (err) {
          zoneMsg.replaceChildren(messageErreur(err && err.message && err.message.indexOf('Choisissez') === 0 ? err.message : traduire(err)));
          bouton.disabled = false;
        });
    } },
      h('h2', null, 'Informations'),
      champ('b-nom', 'Nom de la boutique', nom),
      champ('b-ville', 'Ville', ville),
      champ('b-tel', 'Numéro WhatsApp des commandes', tel, 'Avec l\u2019indicatif du pays.'),
      champ('b-desc', 'Description', desc),
      champ('b-logo', 'Logo', fichierLogo, 'Un carré, de préférence.'),
      h('div', { class: 'champ' }, h('span', { class: 'etiquette' }, 'Couleur du thème'), pastilles),
      h('div', { class: 'champ' }, h('span', { class: 'etiquette' }, 'Fond de la vitrine'), choixMode),
      zoneMsg, bouton);

    return h('div', null,
      h('h1', { class: 'titre-page' }, 'Ma boutique'),
      blocPartage(),
      h('div', { class: 'deux-col' }, form, h('section', { class: 'bloc' }, h('h2', null, 'Aperçu'), apercu,
        h('p', { class: 'aide doux', style: { 'margin-top': '10px' } }, 'L\u2019aperçu change pendant que vous modifiez. Rien n\u2019est publié avant « Enregistrer ».'))));
  }

  function blocPartage() {
    var url = urlBoutique();
    var copie = h('button', { class: 'btn btn-petit', onclick: function () {
      var fin = function () { copie.textContent = 'Lien copié'; setTimeout(function () { copie.textContent = 'Copier'; }, 2000); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(fin).catch(function () { toast('Copiez le lien à la main.'); });
      else toast('Copiez le lien à la main.');
    } }, 'Copier');
    var zoneQr = h('div', { class: 'zone-qr' });
    var svg = fabriquerQr(url);
    if (svg) {
      zoneQr.appendChild(svg);
      zoneQr.appendChild(h('div', { class: 'nom-qr' }, etat.boutique.nom));
      zoneQr.appendChild(h('div', { class: 'consigne' }, 'Scannez pour commander'));
    }
    return h('section', { class: 'bloc' },
      h('h2', null, 'Le lien de votre boutique'),
      h('div', { class: 'lien-boutique' },
        h('code', null, url),
        copie,
        h('a', { class: 'btn btn-petit', target: '_blank', rel: 'noopener',
          href: DK.lienWhatsApp('', 'Commandez chez ' + etat.boutique.nom + ' : ' + url) }, 'Partager sur WhatsApp'),
        svg ? h('button', { class: 'btn btn-petit', onclick: function () { window.print(); } }, 'Imprimer le QR code') : null),
      svg ? zoneQr : null);
  }

  function fabriquerQr(texte) {
    if (typeof window.qrcode !== 'function') return null;
    try {
      var qr = window.qrcode(0, 'M'); qr.addData(texte); qr.make();
      var n = qr.getModuleCount(), NS = 'http://www.w3.org/2000/svg', d = '';
      for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (qr.isDark(r, c)) d += 'M' + c + ' ' + r + 'h1v1h-1z';
      var svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('viewBox', '-2 -2 ' + (n + 4) + ' ' + (n + 4));
      svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'QR code de la boutique');
      var fond = document.createElementNS(NS, 'rect');
      fond.setAttribute('x', -2); fond.setAttribute('y', -2); fond.setAttribute('width', n + 4); fond.setAttribute('height', n + 4); fond.setAttribute('fill', '#FFFFFF');
      var chemin = document.createElementNS(NS, 'path');
      chemin.setAttribute('d', d); chemin.setAttribute('fill', '#14110F'); chemin.setAttribute('shape-rendering', 'crispEdges');
      svg.appendChild(fond); svg.appendChild(chemin);
      return svg;
    } catch (e) { return null; }
  }

  /* ---------------- Abonnement ---------------- */
  function vueAbonnement() {
    var b = etat.boutique, maintenant = Date.now();
    var paye = b.paye_jusqu_au && new Date(b.paye_jusqu_au).getTime() > maintenant;
    var essai = new Date(b.essai_jusqu_au).getTime() > maintenant;
    var jours = Math.max(0, Math.ceil((new Date(b.essai_jusqu_au).getTime() - maintenant) / 86400000));
    var titre, texte, classe = 'info-msg';
    if (paye) { titre = 'Abonnement actif'; texte = 'Votre boutique reçoit des commandes jusqu\u2019au ' + dateLongue(b.paye_jusqu_au) + '.'; }
    else if (essai) { titre = jours + (jours > 1 ? ' jours' : ' jour') + ' d\u2019essai gratuit restants'; texte = 'Votre essai se termine le ' + dateLongue(b.essai_jusqu_au) + '. Sans abonnement, votre boutique n\u2019accepte plus de nouvelles commandes après cette date.'; }
    else { titre = 'Votre essai est terminé'; texte = 'Votre boutique n\u2019accepte plus de nouvelles commandes. Réglez votre abonnement pour la rouvrir tout de suite.'; classe = 'erreur-msg'; }
    var message = 'Bonjour, je veux payer mon abonnement Dukaa (10 $ par mois).\nBoutique : ' + b.nom + '\nE-mail : ' + (etat.user.email || '');
    return h('div', null,
      h('h1', { class: 'titre-page' }, 'Abonnement'),
      h('div', { class: classe }, h('strong', null, titre), h('p', null, texte)),
      h('section', { class: 'bloc' },
        h('h2', null, '10 $ par mois'),
        h('p', { class: 'doux', style: { 'margin-bottom': '16px' } }, 'Vous payez Dukaa en dollars ou en monnaie locale, par WhatsApp. Nous ne touchons jamais l\u2019argent de vos clients : ils vous paient directement.'),
        h('a', { class: 'btn btn-primaire', target: '_blank', rel: 'noopener', href: DK.lienWhatsApp(DK.WHATSAPP_ABONNEMENT, message) }, 'Payer mon abonnement')));
  }

  /* ---------------- Démarrage ---------------- */
  if (/type=recovery/.test(location.hash)) { etat.recuperation = true; etat.modeAuth = 'nouveau'; }
  sb.auth.onAuthStateChange(function (evenement, session) {
    setTimeout(function () {
      if (evenement === 'PASSWORD_RECOVERY') { etat.recuperation = true; etat.modeAuth = 'nouveau'; ecranAuth(); return; }
      if (evenement === 'SIGNED_OUT') {
        if (etat.canal) { sb.removeChannel(etat.canal); etat.canal = null; }
        etat.user = null; etat.boutique = null; etat.commandes = []; etat.produits = []; etat.demarrage = false; cadre = null;
        if (etat.modeAuth === 'nouveau') etat.modeAuth = 'connexion';
        ecranAuth(); return;
      }
      if (etat.recuperation) { if (session && evenement !== 'USER_UPDATED') ecranAuth(); return; }
      if (session && session.user) {
        if (!etat.user || etat.user.id !== session.user.id) { etat.user = session.user; etat.demarrage = false; demarrer(); }
        else etat.user = session.user;
      } else if (!session && !etat.user && evenement === 'INITIAL_SESSION') {
        if (location.hash === '#inscription') etat.modeAuth = 'inscription';
        ecranAuth();
      }
    }, 0);
  });
})();
