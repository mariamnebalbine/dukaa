/* Dukaa — outils communs. Seule la clé PUBLIQUE de Supabase est ici. */
(function () {
  'use strict';

  var SUPABASE_URL = 'https://qhdpyzdvzgwdvbmlfokl.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_XFe-hrB0BRAUBIztDIfJeA_I-xxOkMa';
  var WHATSAPP_ABONNEMENT = '243971601855';

  var SYMBOLES = {
    CDF: 'FC', USD: '$', XAF: 'FCFA', XOF: 'FCFA', KES: 'KSh', RWF: 'FRw',
    UGX: 'USh', TZS: 'TSh', BIF: 'FBu', NGN: '₦', GHS: 'GH₵'
  };
  var NOMS_DEVISES = {
    CDF: 'Franc congolais (FC)', USD: 'Dollar américain ($)', XAF: 'Franc CFA, Afrique centrale (FCFA)',
    XOF: 'Franc CFA, Afrique de l\u2019Ouest (FCFA)', KES: 'Shilling kényan (KSh)', RWF: 'Franc rwandais (FRw)',
    UGX: 'Shilling ougandais (USh)', TZS: 'Shilling tanzanien (TSh)', BIF: 'Franc burundais (FBu)',
    NGN: 'Naira nigérian (₦)', GHS: 'Cedi ghanéen (GH₵)'
  };

  /** 36000, 'CDF' -> "36 000 FC" ; 12, 'USD' -> "12 $" */
  function montant(n, devise) {
    var v = Math.round(Number(n) || 0);
    var txt = String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');
    if (v < 0) txt = '-' + txt;
    var sym = SYMBOLES[devise] || devise || '';
    return txt + '\u00A0' + sym;
  }

  /** Construit un élément DOM. Les textes sont toujours des nœuds texte, jamais du HTML. */
  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === 'class') el.className = v;
        else if (k === 'style' && typeof v === 'object') {
          Object.keys(v).forEach(function (p) { el.style.setProperty(p, v[p]); });
        } else if (k.slice(0, 2) === 'on' && typeof v === 'function') {
          el.addEventListener(k.slice(2), v);
        } else if (k === 'value') el.value = v;
        else if (k === 'checked') el.checked = !!v;
        else if (k === 'disabled') el.disabled = !!v;
        else if (v === true) el.setAttribute(k, '');
        else el.setAttribute(k, String(v));
      });
    }
    for (var i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  }
  function append(el, c) {
    if (c === null || c === undefined || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { append(el, x); }); return; }
    if (c instanceof Node) el.appendChild(c);
    else el.appendChild(document.createTextNode(String(c)));
  }

  function slugify(texte) {
    var s = String(texte || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30).replace(/-+$/g, '');
    while (s.length < 3) s += String(Math.floor(Math.random() * 10));
    return s;
  }

  /** Normalise un numéro: "+243 970 000 000" -> "+243970000000". Retourne '' si invalide. */
  function normaliserTel(saisie) {
    var s = String(saisie || '').replace(/[\s().-]/g, '');
    if (s.indexOf('00') === 0) s = '+' + s.slice(2);
    return /^\+[1-9][0-9]{7,14}$/.test(s) ? s : '';
  }

  function couleurValide(c) { return /^#[0-9a-fA-F]{6}$/.test(c || ''); }
  function urlHttps(u) { return typeof u === 'string' && /^https:\/\//.test(u) ? u : ''; }

  /** Blanc ou encre selon la couleur de fond, pour un texte lisible. */
  function couleurTexteSur(hex) {
    if (!couleurValide(hex)) return '#FFFFFF';
    var r = parseInt(hex.slice(1, 3), 16) / 255, g = parseInt(hex.slice(3, 5), 16) / 255, b = parseInt(hex.slice(5, 7), 16) / 255;
    function lin(c) { return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
    var L = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    return L > 0.4 ? '#14110F' : '#FFFFFF';
  }

  function lienWhatsApp(numero, texte) {
    var chiffres = String(numero || '').replace(/[^0-9]/g, '');
    var base = chiffres ? 'https://wa.me/' + chiffres : 'https://wa.me/';
    return base + (texte ? '?text=' + encodeURIComponent(texte) : '');
  }

  function creerClient() {
    if (!window.supabase || !window.supabase.createClient) return null;
    return window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  }

  /** Compresse une image (côté navigateur) pour économiser les données mobiles. */
  function compresserImage(fichier, cote, qualite) {
    return new Promise(function (resolve, reject) {
      if (!/^image\/(jpeg|png|webp)$/.test(fichier.type)) { reject(new Error('Choisissez une photo JPG, PNG ou WebP.')); return; }
      var url = URL.createObjectURL(fichier);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        var ratio = Math.min(1, cote / Math.max(img.width, img.height));
        var w = Math.max(1, Math.round(img.width * ratio)), hh = Math.max(1, Math.round(img.height * ratio));
        var canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = hh;
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, w, hh);
        ctx.drawImage(img, 0, 0, w, hh);
        canvas.toBlob(function (blob) {
          if (!blob) reject(new Error('Photo illisible. Essayez une autre image.'));
          else resolve(blob);
        }, 'image/jpeg', qualite || 0.82);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('Photo illisible. Essayez une autre image.')); };
      img.src = url;
    });
  }

  function idAleatoire() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return String(Date.now()) + Math.random().toString(16).slice(2);
  }

  function stockageLire(cle) { try { return window.localStorage.getItem(cle); } catch (e) { return null; } }
  function stockageEcrire(cle, val) { try { window.localStorage.setItem(cle, val); } catch (e) { /* ignoré */ } }

  window.DK = {
    SUPABASE_URL: SUPABASE_URL,
    WHATSAPP_ABONNEMENT: WHATSAPP_ABONNEMENT,
    SYMBOLES: SYMBOLES, NOMS_DEVISES: NOMS_DEVISES,
    montant: montant, h: h, slugify: slugify, normaliserTel: normaliserTel,
    couleurValide: couleurValide, urlHttps: urlHttps, couleurTexteSur: couleurTexteSur,
    lienWhatsApp: lienWhatsApp, creerClient: creerClient, compresserImage: compresserImage,
    idAleatoire: idAleatoire, stockageLire: stockageLire, stockageEcrire: stockageEcrire
  };
})();
