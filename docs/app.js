(function () {
  'use strict';

  /* ---------- État ---------- */
  var S = { jeton: null, etat: null, onglet: 'accueil', detailSemaine: null, recetteEdit: null, semaineTreso: '', archiveTreso: null, rapportAffiche: null, filtreJournal: { par: '', action: '', texte: '' } };
  try { S.jeton = sessionStorage.getItem('miel_jeton'); } catch (e) {}
  try { S.onglet = sessionStorage.getItem('miel_onglet') || 'accueil'; } catch (e) {}
  if (S.onglet === 'effectifs') S.onglet = 'salaries';   // ancien nom de l'onglet

  var ONGLETS = [
    { id: 'accueil',    label: 'Accueil & catalogue', droit: null },
    { id: 'recolte',    label: 'Récolte',             droit: null },
    { id: 'stock',      label: 'Stock',               droit: 'stock' },
    { id: 'ventes',     label: 'Ventes',              droit: 'ventes' },
    { id: 'commandes',  label: 'Commandes',           droit: 'commandes' },
    { id: 'depenses',   label: 'Dépenses',            droit: 'depenses' },
    { id: 'tresorerie', label: 'Trésorerie',          droit: 'finances' },
    { id: 'contrats',   label: 'Contrats',            droit: 'commandes' },
    { id: 'salaries',   label: 'Salariés',            droit: ['effectifs', 'comptes', 'grades'] },
    { id: 'historique', label: 'Historique',          droit: 'historique' },
    { id: 'comptes',    label: 'Réglages',            droit: 'comptes' }
  ];
  /** Onglets regroupés : un onglet en haut, des sous-onglets dans la page (S.onglet reste l'identifiant du sous-onglet affiché). */
  var GROUPES = [
    { id: 'accueil',  label: 'Accueil & catalogue', sous: ['accueil'] },
    { id: 'recolte',  label: 'Récolte & stock',     sous: ['recolte', 'stock'] },
    { id: 'ventes',   label: 'Ventes & commandes',  sous: ['ventes', 'commandes', 'contrats'] },
    { id: 'finances', label: 'Trésorerie & dépenses', sous: ['tresorerie', 'depenses'] },
    { id: 'salaries', label: 'Salariés',            sous: ['salaries'] },
    { id: 'historique', label: 'Historique',        sous: ['historique'] },
    { id: 'comptes',  label: 'Réglages',            sous: ['comptes'] }
  ];
  var LIB_SOUS = { recolte: 'Récolte — tonneau de production', stock: 'Stock — tonneau de stockage', ventes: 'Ventes', commandes: 'Commandes', contrats: 'Contrats', tresorerie: 'Trésorerie & bilan', depenses: 'Dépenses' };
  function groupeDe(id) { return GROUPES.filter(function (g) { return g.sous.indexOf(id) >= 0; })[0] || GROUPES[0]; }
  function sousVisibles(g) { return g.sous.filter(function (id) { var o = ONGLETS.filter(function (x) { return x.id === id; })[0]; return o && a(o.droit); }); }

  /* ---------- Utilitaires ---------- */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  function esc(v) {
    return String(v === undefined || v === null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function argent(n) {
    var v = Number(n) || 0;
    var s = Math.abs(v).toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
    return (v < 0 ? '−' : '') + s + ' ' + ((S.etat || S.carte || {}).devise || 'Septimes');
  }
  function qte(n) { return (Number(n) || 0).toLocaleString('fr-FR', { maximumFractionDigits: 2 }); }
  function dateFr(d) {
    if (!d) return '';
    var p = String(d).slice(0, 10).split('-');
    return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : d;
  }
  var ZONES_LIB = { breche: 'La Brèche', hors: 'Hors Brèche' };
  function prixZone(p, zone) { return zone === 'hors' ? (p.prixHors || p.prix) : p.prix; }
  function libPrix(p) { return p.nom + ' — Brèche ' + argent(p.prix) + ' · hors ' + argent(p.prixHors || p.prix); }
  function choixZone() {
    return '<label>Tarif<select name="zone" required><option value="">Choisir…</option>' +
      '<option value="breche">La Brèche</option><option value="hors">Hors Brèche</option></select></label>';
  }
  function badgeZone(z) { return ZONES_LIB[z] ? ' <span class="badge zone">' + ZONES_LIB[z] + '</span>' : ''; }

  function a(droit) {
    if (Array.isArray(droit)) return droit.some(a);
    return !droit || S.etat.moi.droits.indexOf(droit) >= 0;
  }
  function signe(n) { return n < 0 ? 'neg' : n > 0 ? 'pos' : ''; }
  function toast(msg, err) {
    var t = $('#toast');
    t.textContent = msg; t.className = 'toast visible' + (err ? ' err' : '');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.className = 'toast' + (err ? ' err' : ''); }, 3200);
  }
  function opts(liste, valeur, vide) {
    return (vide ? '<option value="">' + esc(vide) + '</option>' : '') + liste.map(function (o) {
      return '<option value="' + esc(o.id) + '"' + (o.id === valeur ? ' selected' : '') + '>' + esc(o.label) + '</option>';
    }).join('');
  }
  function lireForm(form) {
    var o = {};
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name) return;
      o[el.name] = el.type === 'checkbox' ? el.checked : el.value;
    });
    return o;
  }

  /* ---------- Appels serveur ---------- */
  function appeler(action, payload, ok) {
    $('#vue').classList.add('chargement');
    google.script.run
      .withSuccessHandler(function (r) {
        $('#vue').classList.remove('chargement');
        if (!r.ok) {
          if (r.session) return deconnecter(r.erreur);
          toast(r.erreur, true);
          if (ok) ok(r);
          return;
        }
        S.etat = r.data;
        rendre();
        if (r.message) toast(r.message);
        if (ok) ok(r);
      })
      .withFailureHandler(function (e) {
        $('#vue').classList.remove('chargement');
        toast('Erreur : ' + (e && e.message || e), true);
        if (ok) ok({ ok: false, erreur: String(e && e.message || e) });
      })
      .api(S.jeton, action, Object.assign({}, payload || {}, { __vue: S.onglet }));
  }

  /* ---------- Connexion ---------- */
  $('#form-connexion').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var f = lireForm(ev.target);
    var btn = ev.target.querySelector('button');
    btn.disabled = true; $('#erreur-connexion').textContent = '';
    google.script.run
      .withSuccessHandler(function (r) {
        btn.disabled = false;
        if (!r.ok) { $('#erreur-connexion').textContent = r.erreur; return; }
        S.jeton = r.jeton;
        try { sessionStorage.setItem('miel_jeton', r.jeton); } catch (e) {}
        try { localStorage.setItem('lumidor_compte', f.identifiant); } catch (e) {}
        ev.target.mdp.value = '';
        demarrer();
      })
      .withFailureHandler(function (e) { btn.disabled = false; $('#erreur-connexion').textContent = String(e && e.message || e); })
      .connexion(f.identifiant, f.mdp);
  });

  function chargerComptes() {
    var sel = $('#choix-compte');
    google.script.run
      .withSuccessHandler(function (liste) {
        var dernier = '';
        try { dernier = localStorage.getItem('lumidor_compte') || ''; } catch (e) {}
        sel.innerHTML = '<option value="">Choisis ton nom…</option>' + liste.map(function (c) {
          return '<option value="' + esc(c.identifiant) + '"' + (c.identifiant === dernier ? ' selected' : '') + '>' + esc(c.nom) + '</option>';
        }).join('');
      })
      .withFailureHandler(function () { sel.innerHTML = '<option value="">Impossible de charger les comptes</option>'; })
      .listeComptes();
  }

  function demarrer() {
    $('#ecran-carte').classList.add('cache');
    $('#ecran-connexion').classList.add('cache');
    $('#ecran-app').classList.remove('cache');
    $('#vue').innerHTML = '<p class="note">Chargement…</p>';
    appeler('etat');
  }

  function deconnecter(msg) {
    if (S.jeton) google.script.run.deconnexion(S.jeton);
    S.jeton = null; S.etat = null;
    try { sessionStorage.removeItem('miel_jeton'); } catch (e) {}
    $('#ecran-app').classList.add('cache');
    $('#ecran-connexion').classList.remove('cache');
    $('#erreur-connexion').textContent = msg || '';
    chargerComptes();
  }
  $('#btn-deconnexion').addEventListener('click', function () { deconnecter(); });
  $('#btn-mdp').addEventListener('click', function () {
    modale('Changer mon mot de passe', [
      { name: 'ancien', label: 'Mot de passe actuel', type: 'password' },
      { name: 'nouveau', label: 'Nouveau mot de passe (4 caractères min.)', type: 'password' }
    ], function (v, fin) { appeler('motdepasse.changer', v, fin); });
  });

  /* ---------- Modale générique ---------- */
  function modale(titre, champs, envoyer) {
    var d = $('#modale');
    $('#modale-titre').textContent = titre;
    $('#modale-erreur').textContent = '';
    $('#modale-champs').innerHTML = champs.map(function (c) {
      if (c.type === 'select') return '<label>' + esc(c.label) + '<select name="' + c.name + '">' + opts(c.options, c.value) + '</select></label>';
      if (c.type === 'brut') return c.value;
      if (c.type === 'info') return '<div class="' + (c.classe || 'note') + '">' + esc(c.value) + '</div>';
      if (c.type === 'checkbox') return '<label style="display:flex;gap:8px;align-items:center"><input style="width:auto" type="checkbox" name="' + c.name + '"' + (c.value ? ' checked' : '') + '>' + esc(c.label) + '</label>';
      return '<label>' + esc(c.label) + '<input name="' + c.name + '" type="' + (c.type || 'text') + '"' +
        (c.type === 'number' ? ' step="any"' : '') + ' value="' + esc(c.value === undefined ? '' : c.value) + '"' +
        (c.placeholder ? ' placeholder="' + esc(c.placeholder) + '"' : '') + '></label>';
    }).join('');
    var form = $('#modale-form');
    form.onsubmit = function (ev) {
      ev.preventDefault();
      var btn = $('#modale-ok'); btn.disabled = true;
      envoyer(lireForm(form), function (r) {
        btn.disabled = false;
        if (r && r.ok) d.close(); else $('#modale-erreur').textContent = (r && r.erreur) || '';
      });
    };
    $('#modale-annuler').onclick = function () { d.close(); };
    d.showModal();
  }

  function afficherCode(nom, code) {
    modale('Nouveau code de ' + nom, [
      { name: 'c', type: 'info', classe: 'code-affiche', value: code },
      { name: 'n', type: 'info', value: 'Note-le et transmets-le à ' + nom + '. Il ne sera plus jamais affiché. ' + nom + ' pourra le changer avec le bouton « Mot de passe ».' }
    ], function (v, fin) { fin({ ok: true }); });
    $('#modale-ok').textContent = 'J\'ai noté le code';
    $('#modale-annuler').classList.add('cache');
    $('#modale').addEventListener('close', function rz() {
      $('#modale-ok').textContent = 'Enregistrer'; $('#modale-annuler').classList.remove('cache');
      $('#modale').removeEventListener('close', rz);
    });
  }

  /** Clôture : le bénéfice net après taxe (s'il est positif) se partage 60 % L'Écaille Rocheuse, 20 % Mayrig, le reste aux coffres. */
  var PARTS_BENEFICE = [['L\'Écaille Rocheuse', 60], ['Mayrig', 20]];
  function ouvrirCloture() {
    var rs = S.etat.rapport || {}, net = Number(rs.net) || 0, h;
    if (net > 0) {
      var lignes = PARTS_BENEFICE.map(function (p) { return [p[0], p[1], Math.round(net * p[1]) / 100]; });
      var reste = Math.round((net - lignes.reduce(function (t, x) { return t + x[2]; }, 0)) * 100) / 100;
      lignes.push(['Coffres de la Miellerie', 100 - PARTS_BENEFICE.reduce(function (t, p) { return t + p[1]; }, 0), reste]);
      h = '<p class="note">Bénéfice net après avoir tout payé (dépenses, salaires, taxe de ' + qte(rs.taux) + ' %) : <b>' + argent(net) + '</b></p>' +
        '<table class="repartition" style="width:100%;border-collapse:collapse;margin:8px 0 12px"><tbody>' + lignes.map(function (l, i) {
          var bord = 'padding:7px 6px;border-bottom:1px solid rgba(90,60,20,.25)' + (i === lignes.length - 1 ? ';font-weight:600' : '');
          return '<tr><td style="' + bord + '">' + esc(l[0]) + '</td><td style="' + bord + ';text-align:right;opacity:.75">' + l[1] + ' %</td><td style="' + bord + ';text-align:right">' + argent(l[2]) + '</td></tr>';
        }).join('') + '</tbody></table>';
    } else {
      h = '<p class="note">Bénéfice net après taxe : <b>' + argent(net) + '</b>. Rien à partager cette semaine.</p>';
    }
    h += '<p class="note">La semaine sera archivée, les ventes et dépenses repartiront à zéro ; le stock est conservé.</p>';
    modale('Clôturer la semaine', [{ type: 'brut', value: h }], function (v, fin) { appeler('semaine.cloturer', {}, fin); });
    $('#modale-ok').textContent = 'Clôturer la semaine';
    $('#modale').addEventListener('close', function r() { $('#modale-ok').textContent = 'Enregistrer'; $('#modale').removeEventListener('close', r); });
  }

  function confirmer(msg, action, payload) {
    modale(msg, [], function (v, fin) { appeler(action, payload, fin); });
    $('#modale-ok').textContent = 'Confirmer';
    $('#modale').addEventListener('close', function r() { $('#modale-ok').textContent = 'Enregistrer'; $('#modale').removeEventListener('close', r); });
  }

  /* ---------- Rendu ---------- */
  function rendre() {
    var e = S.etat;
    if (e.app) { $('#nom-app').textContent = e.app; document.title = e.app; var nc = $('#nom-app-connexion'); if (nc) nc.textContent = e.app; }
    $('#profil-nom').textContent = e.moi.nom;
    $('#profil-role').textContent = e.moi.roleLabel;
    var visibles = ONGLETS.filter(function (o) { return a(o.droit); });
    if (!visibles.some(function (o) { return o.id === S.onglet; })) S.onglet = 'accueil';
    var g = groupeDe(S.onglet), sous = sousVisibles(g);
    S.dernierSous = S.dernierSous || {}; S.dernierSous[g.id] = S.onglet;
    $('#onglets').innerHTML = GROUPES.filter(function (x) { return sousVisibles(x).length; }).map(function (x) {
      return '<button data-groupe="' + x.id + '" class="' + (x === g ? 'actif' : '') + '">' + esc(sousVisibles(x).length > 1 ? x.label : (ONGLETS.filter(function (o) { return o.id === sousVisibles(x)[0]; })[0] || x).label) + '</button>';
    }).join('');
    $('#vue').innerHTML = (sous.length > 1 ? '<nav class="sous-onglets">' + sous.map(function (id) {
      return '<button data-onglet="' + id + '" class="' + (id === S.onglet ? 'actif' : '') + '">' + esc(LIB_SOUS[id] || id) + '</button>';
    }).join('') + '</nav>' : '') + VUES[S.onglet]();
    brancher();
  }

  function changerOnglet(id) {
    S.onglet = id;
    S.detailSemaine = null; S.recetteEdit = null;
    try { sessionStorage.setItem('miel_onglet', S.onglet); } catch (e) {}
    rendre(); window.scrollTo(0, 0); chargerSiBesoin();
  }
  /** Le journal et les semaines passées des salaires ne sont envoyés que pour leur onglet : on les demande en l'ouvrant. */
  function chargerSiBesoin() {
    var e = S.etat;
    if ((S.onglet === 'historique' && a('historique') && !e.journal) || (S.onglet === 'salaries' && e.salaires && !e.salaires.passees)) appeler('etat');
  }
  $('#vue').addEventListener('click', function (ev) {
    var b = ev.target.closest('.sous-onglets [data-onglet]');
    if (b) changerOnglet(b.getAttribute('data-onglet'));
  });
  $('#onglets').addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-groupe]');
    if (!b) return;
    var g = GROUPES.filter(function (x) { return x.id === b.getAttribute('data-groupe'); })[0], sous = sousVisibles(g);
    var dernier = (S.dernierSous || {})[g.id];
    changerOnglet(sous.indexOf(dernier) >= 0 ? dernier : sous[0]);
  });

  function tableau(entetes, lignes, vide) {
    return '<div class="tableau"><table><thead><tr>' + entetes.map(function (h) {
      return '<th' + (h.charAt(0) === '#' ? ' class="num">' + esc(h.slice(1)) : '>' + esc(h)) + '</th>';
    }).join('') + '</tr></thead><tbody>' +
      (lignes.length ? lignes.join('') : '<tr><td class="vide" colspan="' + entetes.length + '">' + esc(vide || 'Rien pour le moment.') + '</td></tr>') +
      '</tbody></table></div>';
  }

  function blocCompteurs(compteurs, titre) {
    return '<div class="carte"><h3>' + esc(titre) + '</h3>' + (compteurs && compteurs.length
      ? '<div class="compteurs">' + compteurs.map(function (c) {
          return '<div class="compteur"><div class="q">' + qte(c.quantite) + '</div><div class="n">' + esc(c.produit) + '</div><div class="m">' + argent(c.montant) + '</div></div>';
        }).join('') + '</div>'
      : '<p class="note">Aucune vente pour l\'instant.</p>') + '</div>';
  }

  var VUES = {
    accueil: function () {
      var e = S.etat, h = '';
      var afaire = aFaire();
      h += '<div class="titre-ligne"><h2>Semaine du ' + dateFr(e.semaine.debut) + '</h2>' +
        (a('finances') ? '<button class="btn" data-act="aller-treso">Voir la trésorerie →</button>' : '') + '</div>';
      if (a('finances') && e.rapport) {
        var rs = e.rapport, prec = (e.historique || [])[0], comp = '';
        if (prec) {
          var ecart = Math.round((rs.benefice - (Number(prec.benefice) || 0)) * 100) / 100;
          comp = '<div class="note">' + (ecart >= 0 ? '+' : '−') + ' ' + argent(Math.abs(ecart)) + ' vs semaine passée</div>';
        }
        h += '<div class="kpis kpis-treso" style="margin-bottom:16px">' +
          '<div class="kpi"><div class="lib">Gains</div><div class="val pos">' + argent(rs.ca) + '</div><div class="note">' + rs.nbVentes + ' vente(s)</div></div>' +
          '<div class="kpi"><div class="lib">Dépenses</div><div class="val">' + argent(rs.depensesTotal) + '</div><div class="note">loyer, achats, salaires</div></div>' +
          '<div class="kpi vedette"><div class="lib">Bénéfice net</div><div class="val ' + signe(rs.benefice) + '">' + argent(rs.benefice) + '</div>' + comp + '</div>' +
          '<div class="kpi"><div class="lib">Après taxe (' + qte(rs.taux) + ' %)</div><div class="val ' + signe(rs.net) + '">' + argent(rs.net) + '</div><div class="note">Taxe à payer : <b>' + argent(rs.taxe || 0) + '</b></div></div>' +
          '</div>';
      }
      if (afaire.length) h += '<div class="carte a-faire"><h3>À faire</h3><ul>' + afaire.map(function (x) {
        return '<li class="' + (x.urgent ? 'urgent' : '') + '"><span>' + x.texte + '</span>' + (x.aller ? '<button class="btn petit" data-act="aller" data-v="' + x.aller + '">' + esc(x.bouton || 'Voir') + '</button>' : '') + '</li>';
      }).join('') + '</ul></div>';
      if (e.compteurs) h += blocCompteurs(e.compteurs, 'Ventes de la semaine par produit');

      // Produits disponibles à la vente (actifs et en stock) + carte PDF
      var dispo = e.catalogue.filter(function (p) { return p.actif && (p.stock === undefined || Number(p.stock) > 0); })
        .sort(function (x, y) { return String(x.nom).localeCompare(String(y.nom), 'fr'); });
      var entD = ['Produit', '#Prix Brèche', '#Prix hors Brèche'];
      if (a('stock')) entD.push('#En stock');
      h += '<div class="carte"><div class="titre-ligne"><h2>Produits disponibles à la vente</h2>' +
        '<button class="btn" data-act="carte-pdf">Télécharger la carte (PDF)</button></div>' +
        tableau(entD, dispo.map(function (p) {
          return '<tr><td>' + esc(p.nom) + '</td><td class="num">' + argent(p.prix) + '</td><td class="num">' + argent(p.prixHors || p.prix) + '</td>' +
            (a('stock') ? '<td class="num">' + qte(p.stock) + '</td>' : '') + '</tr>';
        }), 'Aucun produit disponible pour le moment.') + '</div>';

      var edit = a('catalogue');
      var lignes = e.catalogue.map(function (p) {
        return '<tr class="' + (p.actif ? '' : 'inactif') + '"><td>' + esc(p.nom) + (p.actif ? '' : ' <span class="note">(retiré)</span>') + (p.ctrlVente && p.maxVente ? ' <span class="badge jour" title="Alerte au-delà de cette quantité par vente">max ' + qte(p.maxVente) + ' / vente</span>' : '') + '</td>' +
          '<td class="num">' + argent(p.prix) + '</td><td class="num">' + argent(p.prixHors || p.prix) + '</td>' +
          (a('stock') ? '<td class="num ' + (p.stock < 0 ? 'neg' : '') + '">' + qte(p.stock) + '</td>' : '') +
          (edit ? '<td class="num"><span class="groupe-btn" style="justify-content:flex-end"><button class="btn petit" data-act="prod-modif" data-id="' + p.id + '">Modifier</button>' +
            '<button class="btn petit danger" data-act="prod-suppr" data-id="' + p.id + '">Supprimer</button></span></td>' : '') + '</tr>';
      });
      var ent = ['Produit', '#Prix Brèche', '#Prix hors Brèche'];
      if (a('stock')) ent.push('#En stock');
      if (edit) ent.push('#');
      h += '<div class="carte"><h2>Catalogue</h2>' +
        (edit ? '<form id="f-produit" class="form-ligne" style="margin-bottom:14px"><label>Nouveau produit<input name="nom" required></label>' +
          '<label>Prix Brèche (' + esc(e.devise) + ')<input name="prix" type="number" step="any" min="0" required></label>' +
          '<label>Prix hors Brèche (' + esc(e.devise) + ')<input name="prixHors" type="number" step="any" min="0" placeholder="Identique si vide"></label><button class="btn primaire">Ajouter</button></form>' : '') +
        tableau(ent, lignes, 'Aucun produit dans le catalogue.') + '</div>';
      return h;
    },

    recolte: function () {
      var e = S.etat, R = e.recolte || { lignes: [], historique: [], paquet: 6 }, moi = e.moi.id;
      var somme = function (l) { return l.reduce(function (t, x) { return t + x.quantite; }, 0); };
      var miennes = R.lignes.filter(function (l) { return l.compteId === moi; }), monTotal = somme(miennes);
      var primeR = function (r) { return r > R.seuil ? Math.round((r - R.seuil) * R.prime * 100) / 100 : 0; };
      var h = '<div class="titre-ligne"><h2>Récolte — semaine du ' + dateFr(R.semaine) + '</h2><span class="note">Le compteur de chacun repart à zéro à la clôture du lundi.</span></div>';
      if (R.arret) h += '<div class="carte bandeau-arret"><div><strong>⏸ Salaires de la semaine arrêtés</strong> le ' + esc(R.arret.le) + ' par ' + esc(R.arret.par) + ' : ce que tu déclares maintenant compte pour la semaine prochaine.</div></div>';
      h += '<div class="carte recolte-moi"><div class="recolte-compteur"><span class="lib">Ma récolte cette semaine</span><strong>' + qte(monTotal) + '</strong><span class="lib">rayon' + (monTotal > 1 ? 's' : '') + '</span></div>' +
        '<div class="recolte-actions"><button class="btn primaire recolte-plus" data-act="recolte-plus">+' + R.paquet + ' rayons</button>' +
        '<form id="f-recolte" class="form-ligne">' +
        (R.tous ? '<label>Pour<select name="compteId">' + opts((R.membres || []).map(function (m) { return { id: m.id, label: m.nom }; }), moi) + '</select></label>' : '') +
        '<label>Autre quantité<input name="quantite" type="number" min="1" step="1" placeholder="Ex. 14" required></label><button class="btn">Déclarer</button></form>' +
        (R.tous ? '<p class="note">Le bouton +' + R.paquet + ' et la déclaration vont au membre choisi dans « Pour ».</p>' : '') +
        '<p class="note">Tonneau de production : ces rayons comptent pour le salaire, pas pour le stock' + (e.tonneau ? ' (il contient ' + qte(e.tonneau.declare) + ' rayons déclarés en attente de transfert)' : '') + '.' +
        ' Salaire : montant fixe + prime de ' + qte(R.prime) + ' par rayon au-delà de ' + R.seuil + ' rayons dans la semaine.</p></div></div>';
      // récapitulatif de la semaine (tout le monde pour les intendants)
      if (R.tous) {
        var parM = {};
        R.lignes.forEach(function (l) { var x = parM[l.compteId] = parM[l.compteId] || { nom: l.nom, q: 0, n: 0 }; x.q += l.quantite; x.n++; });
        var cles = Object.keys(parM).sort(function (x, y) { return parM[y].q - parM[x].q; });
        h += '<div class="carte"><div class="titre-ligne"><h3>Récolte de tout le monde</h3><span class="note">' + qte(somme(R.lignes)) + ' rayons au total</span></div>' +
          tableau(['Membre', '#Rayons', '#Déclarations', '#Prime de récolte'], cles.map(function (k) { var x = parM[k];
            return '<tr><td>' + esc(x.nom) + (k === moi ? ' <span class="note">(toi)</span>' : '') + '</td><td class="num"><strong>' + qte(x.q) + '</strong></td><td class="num">' + x.n + '</td><td class="num">' + (primeR(x.q) ? '+ ' + argent(primeR(x.q)) : '<span class="note">—</span>') + '</td></tr>'; }),
            'Personne n\'a encore déclaré de récolte cette semaine.') + '</div>';
      }
      var apres = (R.apresArret || []).filter(function (l) { return R.tous || l.compteId === moi; });
      if (apres.length) h += '<div class="carte"><h3>Déclarées après l\'arrêt — pour la semaine prochaine</h3>' +
        tableau(['Date'].concat(R.tous ? ['Membre'] : [], ['#Rayons', 'Saisi par', '#']), apres.map(function (l) {
          return '<tr><td>' + dateFr(l.date) + '</td>' + (R.tous ? '<td>' + esc(l.nom) + '</td>' : '') + '<td class="num"><strong>' + qte(l.quantite) + '</strong></td><td class="note">' + esc(l.par) + '</td>' +
            '<td class="num"><span class="groupe-btn" style="justify-content:flex-end"><button class="btn petit" data-act="recolte-modif" data-id="' + l.id + '">Modifier</button><button class="btn petit danger" data-act="recolte-suppr" data-id="' + l.id + '">Retirer</button></span></td></tr>';
        })) + '</div>';
      var lignes = R.tous ? R.lignes : miennes;
      h += '<div class="carte"><h3>' + (R.tous ? 'Toutes les déclarations de la semaine' : 'Mes déclarations de la semaine') + '</h3>' +
        tableau(['Date'].concat(R.tous ? ['Membre'] : [], ['#Rayons', 'Saisi par', '#']), lignes.map(function (l) {
          return '<tr><td>' + dateFr(l.date) + '</td>' + (R.tous ? '<td>' + esc(l.nom) + '</td>' : '') + '<td class="num"><strong>' + qte(l.quantite) + '</strong></td><td class="note">' + esc(l.par) + '</td>' +
            '<td class="num"><span class="groupe-btn" style="justify-content:flex-end"><button class="btn petit" data-act="recolte-modif" data-id="' + l.id + '">Modifier</button><button class="btn petit danger" data-act="recolte-suppr" data-id="' + l.id + '">Retirer</button></span></td></tr>';
        }), 'Aucune déclaration cette semaine.') + '</div>';
      // historique
      var H = R.historique || [];
      h += '<div class="carte"><h3>Historique ' + (R.tous ? 'des semaines' : 'de mes récoltes') + '</h3>' + (H.length ? '<div class="histo-recolte">' + H.map(function (w) {
          var tot = w.membres.reduce(function (t, m) { return t + m.quantite; }, 0);
          return '<details' + (H.indexOf(w) === 0 ? ' open' : '') + '><summary><span>Semaine du ' + dateFr(w.semaine) + '</span><strong>' + qte(tot) + ' rayons</strong></summary>' +
            (R.tous ? '<table><tbody>' + w.membres.map(function (m) { return '<tr><td>' + esc(m.nom) + '</td><td class="num">' + qte(m.quantite) + '</td></tr>'; }).join('') + '</tbody></table>' : '') + '</details>';
        }).join('') + '</div>' : '<p class="note">Rien pour l\'instant : l\'historique se remplit à chaque nouvelle semaine.</p>') + '</div>';
      h += '<div class="carte"><h3>Tonneau de production</h3><p class="note">Les rayons déclarés ici servent à calculer le salaire de chacun. Ils ne vont pas dans le stock : ' +
        'le stock se met à jour quand on fait l\'inventaire du tonneau de stockage, dans l\'onglet Stock.</p></div>';
      return h;
    },
    stock: function () {
      var e = S.etat, definir = a('stock.definir');
      var lignes = e.catalogue.map(function (p) {
        return '<tr class="' + (p.actif ? '' : 'inactif') + '"><td>' + esc(p.nom) + (p.actif ? '' : ' <span class="note">(hors vente)</span>') + '</td><td class="num ' + (p.stock < 0 ? 'neg' : '') + '"><strong>' + qte(p.stock) + '</strong></td>' +
          '<td><div class="stock-saisie"><input type="number" step="any" min="0" placeholder="Qté" data-qte="' + p.id + '">' +
          '<button class="btn petit" data-act="stock-plus" data-id="' + p.id + '">+ Ajouter</button>' +
          '<button class="btn petit" data-act="stock-moins" data-id="' + p.id + '">− Retirer</button>' +
          (definir ? '<button class="btn petit lien" data-act="stock-definir" data-id="' + p.id + '" title="Remplacer la quantité en stock">Définir</button>' : '') +
          '</div></td></tr>';
      });
      var mouv = (e.mouvements || []).map(function (m) {
        return '<tr><td>' + dateFr(m.date) + '</td><td>' + esc(m.produit) + '</td><td class="num ' + signe(m.delta) + '">' + (m.delta > 0 ? '+' : '') + qte(m.delta) + '</td><td>' + esc(m.motif) + '</td><td>' + esc(m.par) + '</td></tr>';
      });
      return vueTonneaux() + '<div class="carte"><div class="titre-ligne"><h2>Stock</h2><p class="note">Ce qu\'il y a dans le tonneau de stockage · conservé d\'une semaine à l\'autre · les ventes retirent automatiquement du stock' + (definir ? ' · après l\'inventaire du tonneau, tape la quantité comptée et clique « Définir »' : '') +
        (definir ? '' : ' · seuls le Thane et l\'Intendant peuvent fixer une quantité') + '</p></div>' +
        tableau(['Produit', '#Quantité', 'Ajouter / retirer'], lignes, 'Ajoute d\'abord des produits au catalogue.') + '</div>' +
        vueControleVente() +
        vueFabrication() +
        '<div class="carte"><h3>Derniers mouvements</h3>' + tableau(['Date', 'Produit', '#Quantité', 'Motif', 'Par'], mouv, 'Aucun mouvement cette semaine.') + '</div>';
    },

    ventes: function () {
      var e = S.etat;
      var produits = e.catalogue.filter(function (p) { return p.actif; });
      var h = '<div class="carte"><h2>Nouvelle vente</h2><form id="f-vente" class="form-ligne">' +
        '<label>Date<input name="date" type="date" value="' + e.aujourdhui + '" required></label>' +
        choixZone() +
        '<label>Produit<select name="produitId" required>' + opts(produits.map(function (p) { return { id: p.id, label: libPrix(p) }; }), '', 'Choisir…') + '</select></label>' +
        '<label>Quantité<input name="quantite" type="number" step="any" min="0" required></label>' +
        '<label>Montant obtenu (' + esc(e.devise) + ')<input name="montant" type="number" step="any" min="0" placeholder="Auto : prix du tarif × qté"></label>' +
        '<label>Acheteur<input name="acheteur" required></label>' +
        '<button class="btn primaire">Enregistrer</button></form>' +
        '<p id="alerte-max-vente" class="erreur cache" style="margin-top:10px;font-weight:700"></p></div>';
      h += blocCompteurs(e.compteurs, 'Compteur de la semaine — quantités vendues par produit');
      var suppr = a('ventes.suppr');
      var lignes = e.ventes.map(function (v) {
        return '<tr><td>' + dateFr(v.date) + '</td><td>' + esc(v.produit) + '</td><td class="num">' + qte(v.quantite) + '</td><td class="num">' + argent(v.montant) + '</td><td>' + esc(v.acheteur) + badgeZone(v.zone) + '</td><td>' + esc(v.par) + '</td>' +
          (suppr ? '<td class="num"><button class="btn petit danger" data-act="vente-suppr" data-id="' + v.id + '">Supprimer</button></td>' : '') + '</tr>';
      });
      var ent = ['Date', 'Produit', '#Qté', '#Montant', 'Acheteur', 'Saisi par'];
      if (suppr) ent.push('#');
      var total = e.ventes.reduce(function (s, v) { return s + v.montant; }, 0);
      h += '<div class="carte"><div class="titre-ligne"><h2>Ventes de la semaine</h2><strong>' + argent(total) + '</strong></div>' + tableau(ent, lignes, 'Aucune vente cette semaine.') + '</div>';
      return h;
    },

    commandes: function () {
      var e = S.etat;
      var nomContrat = function (c) { var k = c.contratId && trouver(e.contrats || [], c.contratId); return k ? ' <span class="badge-contrat" title="Livraison du contrat ' + esc(k.numero) + '">' + esc(k.numero) + '</span>' : ''; };
      var enCours = e.commandes.filter(function (c) { return c.statut === 'En attente'; });
      var finies = e.commandes.filter(function (c) { return c.statut !== 'En attente'; }).sort(function (x, y) {
        var dx = x.livreLe || x.livrerPour, dy = y.livreLe || y.livrerPour;
        return dx < dy ? 1 : dx > dy ? -1 : (y.rang || 0) - (x.rang || 0);
      }).slice(0, 30);
      var plan = planLivraisons(enCours);
      var retard = enCours.filter(function (c) { return c.livrerPour < e.aujourdhui; }).length;
      var auj = enCours.filter(function (c) { return c.livrerPour === e.aujourdhui; }).length;
      var montant = enCours.reduce(function (s, c) { return s + c.prix; }, 0);
      var h = '<div class="carte"><h2>Nouvelle commande</h2><form id="f-commande">' +
        '<div class="form-ligne">' +
        '<label>Date de la commande<input name="date" type="date" value="' + e.aujourdhui + '" required></label>' +
        '<label>Nom du client<input name="client" required></label>' +
        '<label>Lieu de vie / de travail<input name="lieu" placeholder="Ex. : Ferme Chausseneige"></label>' +
        choixZone() +
        '<label>À livrer pour<input name="livrerPour" type="date" required></label>' +
        '<label>Heure de livraison<input name="heureLivraison" type="time"></label>' +
        '<label>Qui livre ?<select name="livreurId"><option value="">— Choisir —</option>' + (e.membres || []).map(function (m) { return '<option value="' + esc(m.id) + '">' + esc(m.nom) + (m.id === e.moi.id ? ' (moi)' : '') + '</option>'; }).join('') + '</select></label>' +
        '<label style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" name="livraisonOuverte" style="width:auto"> Qui peut faire la livraison ?</label></div>' +
        '<h3 style="margin:18px 0 8px">Produits commandés</h3>' +
        '<div class="lignes-cmd-entete"><span>Produit</span><span>Quantité</span><span>Prix (' + esc(e.devise) + ')</span><span></span></div>' +
        '<div id="lignes-cmd">' + ligneCommandeHtml() + '</div>' +
        '<div class="titre-ligne" style="margin-top:6px"><button type="button" class="btn" data-act="cmd-ligne-plus">+ Ajouter un produit</button>' +
        '<div class="total-cmd">Total : <strong id="total-cmd">' + argent(0) + '</strong></div></div>' +
        '<p class="note estim-cmd" id="estim-cmd">La date « À livrer pour » se remplit seule d\'après le stock (hors réserve) et la production ; tu peux la changer.</p>' +
        '<div style="margin-top:14px"><button class="btn primaire">Enregistrer la commande</button></div></form></div>';
      h += '<div class="kpis">' +
        '<div class="kpi"><div class="lib">Commandes en attente</div><div class="val">' + enCours.length + '</div></div>' +
        '<div class="kpi"><div class="lib">À livrer aujourd\'hui</div><div class="val">' + auj + '</div></div>' +
        '<div class="kpi"><div class="lib">En retard</div><div class="val ' + (retard ? 'neg' : '') + '">' + retard + '</div></div>' +
        '<div class="kpi vedette"><div class="lib">Montant à encaisser</div><div class="val">' + argent(montant) + '</div></div></div>';
      h += vueProduction();
      var lignes = enCours.map(function (c, i) {
        var badge = c.livrerPour < e.aujourdhui ? '<span class="badge retard">En retard</span>'
          : c.livrerPour === e.aujourdhui ? '<span class="badge jour">Aujourd\'hui</span>' : '';
        var est = plan[c.id];
        if (!est.bloque.length && est.date > c.livrerPour && c.livrerPour >= e.aujourdhui) badge += ' <span class="badge retard">Retard prévu</span>';
        var livr = c.livreur
          ? '<strong>' + esc(c.livreur) + '</strong>' + (c.livreurId === e.moi.id ? ' <span class="note">(toi)</span> <button class="btn petit" data-act="cmd-lacher" data-id="' + c.id + '">Me retirer</button>' : '')
          : '<span class="badge retard">Qui peut livrer ?</span><br><button class="btn petit primaire" data-act="cmd-prendre" data-id="' + c.id + '" style="margin-top:4px">Je m\'occupe de la livraison</button>';
        return '<tr><td class="num"><strong>' + (i + 1) + '</strong></td><td>' + dateFr(c.date) + (c.par ? '<br><span class="note">prise par ' + esc(c.par) + '</span>' : '') + '</td><td>' + esc(c.client) + nomContrat(c) + '</td><td>' + esc(c.lieu) + badgeZone(c.zone) + '</td>' +
          '<td>' + detailLignes(c) + '</td><td class="num">' + argent(c.prix) + '</td><td>' + celluleEstimation(est) + '</td>' +
          '<td><strong>' + dateFr(c.livrerPour) + '</strong>' + (c.heureLivraison ? ' à <strong>' + esc(c.heureLivraison.replace(':', 'h')) + '</strong>' : '') + ' ' + badge + '</td>' +
          '<td>' + livr + '</td>' +
          '<td class="num"><span class="groupe-btn" style="justify-content:flex-end"><button class="btn petit primaire" data-act="cmd-livrer" data-id="' + c.id + '">Livrer</button>' +
          '<button class="btn petit" data-act="cmd-devis" data-id="' + c.id + '">Devis</button>' +
          '<button class="btn petit" data-act="cmd-annuler" data-id="' + c.id + '">Annuler</button></span></td></tr>';
      });
      h += '<div class="carte"><h2>À livrer</h2><p class="note" style="margin-bottom:10px">Classées par ordre d\'arrivée. « Prête le » est une estimation : le stock actuel (hors réserve) sert d\'abord les commandes les plus anciennes, puis la production journalière comble le manque. « Livrer » enregistre automatiquement les ventes (et retire du stock). « Devis » crée une image .jpeg à envoyer au client.</p>' +
        tableau(['#N°', 'Commandé le', 'Client', 'Lieu', 'Commande', '#Prix', 'Prête le (estim.)', 'À livrer pour', 'Livreur', '#'], lignes, 'Aucune commande en attente.') + '</div>';
      var lignes2 = finies.map(function (c) {
        return '<tr class="' + (c.statut === 'Annulée' ? 'inactif' : '') + '"><td>' + dateFr(c.livreLe || c.livrerPour) + (c.livreur ? '<br><span class="note">par ' + esc(c.livreur) + '</span>' : '') + '</td><td>' + esc(c.client) + nomContrat(c) + (c.par ? '<br><span class="note">prise par ' + esc(c.par) + '</span>' : '') + '</td><td>' + esc(c.lieu) + badgeZone(c.zone) + '</td>' +
          '<td>' + detailLignes(c) + '</td><td class="num">' + argent(c.prix) + '</td><td>' + (c.statut === 'Livrée' ? '<span class="pos">Livrée</span>' : 'Annulée') + '</td>' +
          '<td class="num"><span class="groupe-btn" style="justify-content:flex-end">' +
          (c.statut === 'Livrée' ? '<button class="btn petit primaire" data-act="cmd-facture" data-id="' + c.id + '">Facture</button>' : '') +
          '<button class="btn petit danger" data-act="cmd-suppr" data-id="' + c.id + '">Supprimer</button></span></td></tr>';
      });
      h += '<div class="carte"><h3>Commandes livrées ou annulées</h3>' + tableau(['Livrée le', 'Client', 'Lieu', 'Commande', '#Prix', 'Statut', '#'], lignes2, 'Aucune pour le moment.') + '</div>';
      return h;
    },

    depenses: function () {
      var e = S.etat;
      var h = '<div class="carte"><h2>Nouvelle dépense</h2><form id="f-depense" class="form-ligne">' +
        '<label>Date<input name="date" type="date" value="' + e.aujourdhui + '" required></label>' +
        '<label>Catégorie<select name="categorie" id="dep-cat">' + opts(e.categories.map(function (c) { return { id: c, label: c }; }), 'Achat') + '</select></label>' +
        '<label id="dep-employe" class="cache">Employé<select name="employeId">' + opts(e.employes.map(function (x) { return { id: x.id, label: x.nom }; }), '', 'Autre / non listé') + '</select></label>' +
        '<label>Libellé<input name="libelle" placeholder="Facultatif"></label>' +
        '<label>Montant (' + esc(e.devise) + ')<input name="montant" type="number" step="any" min="0" required></label>' +
        '<button class="btn primaire">Enregistrer</button></form></div>';
      var parCat = {};
      e.depenses.forEach(function (d) { parCat[d.categorie] = (parCat[d.categorie] || 0) + d.montant; });
      h += '<div class="kpis">' + e.categories.map(function (c) {
        return '<div class="kpi"><div class="lib">' + esc(c) + '</div><div class="val">' + argent(parCat[c] || 0) + '</div></div>';
      }).join('') + '</div>';
      var lignes = e.depenses.map(function (d) {
        return '<tr><td>' + dateFr(d.date) + '</td><td>' + esc(d.categorie) + '</td><td>' + esc(d.libelle) + '</td><td class="num">' + argent(d.montant) + '</td><td>' + esc(d.par) + '</td>' +
          '<td class="num"><button class="btn petit danger" data-act="dep-suppr" data-id="' + d.id + '">Supprimer</button></td></tr>';
      });
      h += '<div class="carte"><h2>Dépenses de la semaine</h2>' + tableau(['Date', 'Catégorie', 'Libellé', '#Montant', 'Saisi par', '#'], lignes, 'Aucune dépense cette semaine.') + '</div>';
      return h;
    },

    tresorerie: function () {
      var e = S.etat;
      var arch = S.semaineTreso && S.archiveTreso && S.archiveTreso.rapport.debut === S.semaineTreso ? S.archiveTreso : null;
      if (S.semaineTreso && !arch) return '<div class="carte"><p class="note">Chargement de la semaine…</p></div>';
      var r = arch ? arch.rapport : e.rapport;
      S.rapportAffiche = r;
      var choix = [{ id: '', label: 'Semaine en cours (depuis le ' + dateFr(e.rapport.debut) + ')' }].concat((e.historique || []).map(function (b) {
        return { id: b.debut, label: 'Semaine du ' + dateFr(b.debut) + ' au ' + dateFr(b.fin) };
      }));
      var h = '<div class="carte"><div class="titre-ligne"><h2>Trésorerie</h2><div class="groupe-btn" style="align-items:flex-end">' +
        '<label class="choix-semaine">Semaine consultée<select id="choix-semaine-treso">' + opts(choix, S.semaineTreso) + '</select></label>' +
        '<button class="btn primaire" data-act="treso-pdf">Exporter en PDF</button></div></div>' +
        '<p class="note" style="margin-top:8px">' + (r.enCours
          ? 'Semaine en cours : du ' + dateFr(r.debut) + ' à aujourd\'hui. Les chiffres évoluent jusqu\'à la clôture.'
          : 'Semaine clôturée le ' + dateFr(r.fin) + (r.cloturePar ? ' (' + esc(r.cloturePar) + ')' : '') + '.') + '</p></div>';
      h += '<div class="kpis kpis-treso">' +
        '<div class="kpi"><div class="lib">Gains totaux</div><div class="val pos">' + argent(r.ca) + '</div><div class="note">' + r.nbVentes + ' vente(s)</div></div>' +
        '<div class="kpi"><div class="lib">Loyer</div><div class="val">' + argent(r.loyer) + '</div></div>' +
        '<div class="kpi"><div class="lib">Autres dépenses</div><div class="val">' + argent(r.autres) + '</div><div class="note">achats, divers</div></div>' +
        '<div class="kpi"><div class="lib">Salaires</div><div class="val">' + argent(r.salaires) + '</div></div>' +
        '<div class="kpi vedette"><div class="lib">Bénéfice net</div><div class="val ' + signe(r.benefice) + '">' + argent(r.benefice) + '</div></div>' +
        '<div class="kpi"><div class="lib">Taxe (' + qte(r.taux) + ' %)</div><div class="val">' + argent(r.taxe) + '</div>' + (r.benefice <= 0 ? '<div class="note">pas de taxe sur une perte</div>' : '') + '</div>' +
        '<div class="kpi vedette"><div class="lib">Bénéfice après taxe</div><div class="val ' + signe(r.net) + '">' + argent(r.net) + '</div></div>' +
        '</div>';
      h += '<div class="carte"><h2>Bilan de la semaine</h2>' + tableau(['Poste', '#Montant'], lignesBilan(r).map(function (l) {
        return '<tr class="' + (l.total ? 'ligne-total' : '') + '"><td>' + (l.sous ? '<span class="retrait">' + esc(l.lib) + '</span>' : esc(l.lib)) + '</td>' +
          '<td class="num ' + (l.total ? signe(l.val) : '') + '">' + montantBilan(l) + '</td></tr>';
      })) +
        '<p class="note" style="margin-top:8px">Salaires : pour chaque employé actif, son salaire prévu ou ce qui lui a été payé si c\'est plus. La taxe ne s\'applique que sur un bénéfice positif.</p>';
      if (r.enCours && a('taxe')) {
        h += '<form id="f-taxe" class="form-ligne" style="margin-top:14px;max-width:520px"><label>Taux de taxe sur le bénéfice net (%)' +
          '<input name="taux" type="number" step="any" min="0" max="100" value="' + esc(r.taux) + '" required></label>' +
          '<button class="btn">Appliquer</button></form><p class="note">Le nouveau taux s\'applique à la semaine en cours ; les semaines clôturées gardent le leur.</p>';
      }
      h += '</div>';
      h += blocCompteurs(r.compteurs, 'Gains par produit');
      h += '<div class="carte"><h3>Dépenses de la semaine</h3>' + tableau(['Date', 'Catégorie', 'Libellé', '#Montant'], (r.depensesListe || []).map(function (x) {
        return '<tr><td>' + dateFr(x.date) + '</td><td>' + esc(x.categorie) + '</td><td>' + esc(x.libelle) + '</td><td class="num">' + argent(x.montant) + '</td></tr>';
      }), 'Aucune dépense enregistrée.') + '</div>';
      if (arch) {
        h += '<div class="carte"><h3>Stock en fin de semaine</h3>' + tableau(['Produit', '#Quantité'], arch.stock.map(function (s) {
          return '<tr><td>' + esc(s.produit) + '</td><td class="num">' + qte(s.stockFinal) + '</td></tr>';
        }), 'Aucun produit.') + '</div>';
      }
      if (r.enCours && a('cloture')) {
        h += '<div class="carte"><div class="titre-ligne"><div><h3 style="margin-bottom:4px">Clôture de la semaine</h3>' +
          '<p class="note">Faite automatiquement chaque lundi. La clôture archive la semaine, remet les ventes et dépenses à zéro et garde le stock.</p></div>' +
          '<button class="btn" data-act="cloturer">Clôturer maintenant</button></div></div>';
      }
      if (a('tresorerie') && e.tresorerie) h += vueCoffres(r);
      return h;
    },

    contrats: function () {
      var e = S.etat, M = e.contratModele, gerer = a('finances'), f = S.filtreContrats || 'en-cours';
      var tous = e.contrats || [];
      var l = tous.filter(function (k) { return f === 'tous' || (f === 'annules' ? k.statut === 'annule' : k.statut !== 'annule'); });
      var hebdo = tous.filter(function (k) { return k.statut === 'actif'; }).reduce(function (s, k) { return s + k.quantite * k.prix; }, 0);
      var h = '<div class="titre-ligne"><h2>Contrats</h2>' + (gerer ? '<button class="btn primaire" data-act="contrat-nouveau">+ Établir un contrat</button>' : '') + '</div>' +
        '<p class="note" style="margin:-6px 0 14px">Chaque semaine, la livraison de chaque contrat en vigueur apparaît dans Commandes le jour prévu ; « Livrée » enregistre la vente au prix du contrat et sort le stock.</p>' +
        '<div class="kpis"><div class="kpi vedette"><div class="lib">Contrats en vigueur</div><div class="val">' + tous.filter(function (k) { return k.statut === 'actif'; }).length + '</div></div>' +
        '<div class="kpi"><div class="lib">Suspendus</div><div class="val">' + tous.filter(function (k) { return k.statut === 'suspendu'; }).length + '</div></div>' +
        '<div class="kpi"><div class="lib">Rentrée par semaine</div><div class="val pos">' + argent(hebdo) + '</div></div></div>' +
        '<div class="filtres-contrats">' + [['en-cours', 'En cours'], ['annules', 'Annulés'], ['tous', 'Tous']].map(function (x) { return '<button class="btn petit' + (f === x[0] ? ' primaire' : '') + '" data-act="contrats-filtre" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>';
      if (!l.length) return h + '<div class="carte"><p class="note">' + (tous.length ? 'Aucun contrat ici.' : 'Aucun contrat pour l\'instant.' + (gerer ? ' « Établir un contrat » pour commencer.' : '')) + '</p></div>';
      return h + '<div class="ct-liste">' + l.map(function (k) {
        var L = k.livraison, jour = M.jours[k.jour];
        var etat = k.statut === 'annule' ? '<span class="pastille-c annule">Annulé</span>' : k.statut === 'suspendu' ? '<span class="pastille-c suspendu">Suspendu' + (k.suspenduJusqu ? ' jusqu\'au ' + dateFr(k.suspenduJusqu) : '') + '</span>' : '<span class="pastille-c actif">En vigueur</span>';
        var semaine = k.statut === 'annule' ? '' : !L.statut ? (k.enVigueur ? '' : '<span class="note">Pas de livraison cette semaine</span>')
          : L.statut === 'Livrée' ? '<span class="pos">✔ Livré cette semaine (' + qte(L.quantite) + ' ' + esc(k.unite) + ', ' + argent(L.prix) + ')</span>'
          : L.statut === 'Annulée' ? '<span class="note">Livraison de cette semaine annulée</span>'
          : '<span class="' + (L.date < e.aujourdhui ? 'neg' : '') + '">À livrer ' + (L.date === e.aujourdhui ? '<strong>aujourd\'hui</strong>' : (L.date < e.aujourdhui ? 'depuis le ' : 'le ') + jour + ' ' + dateFr(L.date)) + ' : ' + qte(L.quantite) + ' ' + esc(k.unite) + ', ' + argent(L.prix) + '</span> <button class="btn petit" data-act="aller" data-v="commandes">Voir la commande</button>';
        var btns = '<button class="btn petit primaire" data-act="contrat-pdf" data-id="' + k.id + '">Contrat (PDF)</button>' +
          (k.statut !== 'annule' && a('commandes') ? '<button class="btn petit" data-act="contrat-supp" data-id="' + k.id + '">+ Supplément</button>' : '') +
          (gerer && k.statut !== 'annule' ? '<button class="btn petit" data-act="contrat-modif" data-id="' + k.id + '">Modifier</button>' +
            (k.statut === 'suspendu' ? '<button class="btn petit" data-act="contrat-reprendre" data-id="' + k.id + '">Reprendre</button>' : '<button class="btn petit" data-act="contrat-suspendre" data-id="' + k.id + '">Suspendre</button>') +
            '<button class="btn petit danger" data-act="contrat-annuler" data-id="' + k.id + '">Annuler</button>' : '');
        var sceau = k.statut === 'annule' ? 'Annulé' : k.statut === 'suspendu' ? 'Suspendu' : 'En vigueur';
        return '<figure class="ct-vignette ' + k.statut + '" data-act="contrat-pdf" data-id="' + k.id + '" title="Ouvrir le contrat ' + esc(k.numero) + '">' +
          '<img data-ct="' + k.id + '" alt="Contrat ' + esc(k.numero) + ' avec ' + esc(k.client) + '">' +
          '<div class="ct-cachet ' + k.statut + '">' + sceau + (k.statut === 'suspendu' && k.suspenduJusqu ? '<small>jusqu\'au ' + dateFr(k.suspenduJusqu) + '</small>' : '') + '</div></figure>' +
          '<div class="ct-infos"><h3>' + esc(k.numero) + ' — ' + esc(k.client) + '</h3>' +
          '<p class="contrat-termes"><strong>' + qte(k.quantite) + ' ' + esc(k.designation) + '</strong> chaque <strong>' + jour + '</strong> · ' + argent(k.quantite * k.prix) + ' / semaine</p>' +
          (k.qteSuivante ? '<p class="note">➜ Passe à <strong>' + qte(k.qteSuivante) + ' ' + esc(k.unite) + '</strong> à partir du ' + dateFr(k.qteDes) + ' (clause 3).</p>' : '') +
          (k.statut === 'suspendu' ? '<p class="note">Suspendu : ' + esc((M.suspensions[k.suspension] || '') + (k.motif ? ' — ' + k.motif : '')) + '</p>' : '') +
          (k.statut === 'annule' && k.motif ? '<p class="note">Annulé : ' + esc(k.motif) + '</p>' : '') +
          '<p class="note">Depuis le ' + dateFr(k.debut) + ' · ' + k.nbLivrees + ' livraison' + (k.nbLivrees > 1 ? 's' : '') + ' (' + argent(k.totalLivre) + ')</p></div>' +
          '<div class="ct-dessous">' + (semaine ? '<p class="contrat-semaine">' + semaine + '</p>' : '') +
          '<div class="groupe-btn" style="flex-wrap:wrap">' + btns + '</div>' +
          (k.historique.length ? '<details class="contrat-histo"><summary>Historique</summary><ul>' + k.historique.slice().reverse().map(function (x) { return '<li>' + dateFr(x.d) + ' — ' + esc(x.t) + ' <span class="note">(' + esc(x.par) + ')</span></li>'; }).join('') + '</ul></details>' : '') + '</div>';
      }).map(function (x) { return '<div class="ct-bloc">' + x + '</div>'; }).join('') + '</div>';
    },

    salaries: function () {
      var h = '';
      if (a('effectifs')) h += vueSalairesSemaine();
      if (a('comptes') && a('effectifs')) h += vueMembres();
      else {
        if (a('effectifs')) h += vueGestionSalaries();
        if (a('comptes')) h += vueComptes();
        else if (a('grades')) h += vueGrades();
      }
      return h;
    },

    historique: function () {
      var e = S.etat;
      if (!e.journal) return '<div class="carte"><h2>Journal des actions</h2><p class="note">Chargement du journal…</p></div>';
      var j = e.journal || [], f = S.filtreJournal;
      var uniques = function (cle) { var vu = {}; j.forEach(function (x) { vu[x[cle]] = true; }); return Object.keys(vu).sort(function (a, b) { return a.localeCompare(b, 'fr'); }); };
      return '<div class="carte"><div class="titre-ligne"><h2>Journal des actions</h2><span class="note">' + j.length + ' dernières actions</span></div>' +
        '<div class="form-ligne filtres-journal" style="margin-bottom:12px">' +
        '<label>Membre<select data-filtre="par">' + opts(uniques('par').map(function (v) { return { id: v, label: v }; }), f.par, 'Tous') + '</select></label>' +
        '<label>Action<select data-filtre="action">' + opts(uniques('action').map(function (v) { return { id: v, label: v }; }), f.action, 'Toutes') + '</select></label>' +
        '<label>Rechercher<input data-filtre="texte" value="' + esc(f.texte) + '" placeholder="Client, produit, montant…"></label></div>' +
        '<div id="table-journal">' + tableJournal() + '</div></div>';
    },

    comptes: function () {
      var e = S.etat, h = carteImagesDocuments();
      h += '<div class="carte"><h2>Notifications Discord</h2>' +
        '<p class="note" style="margin-bottom:10px">' + (e.discordActif
          ? '<span class="pos"><strong>Actif</strong></span> : chaque nouvelle commande est annoncée sur ton salon Discord.'
          : 'Inactif. Colle l\'adresse du webhook de ton salon (Discord → Paramètres du salon → Intégrations → Webhooks → Copier l\'URL).') + '</p>' +
        '<form id="f-discord" class="form-ligne"><label>Adresse du webhook' + (e.discordActif ? ' (pour la remplacer)' : '') +
        '<input name="url" type="password" autocomplete="off" placeholder="https://discord.com/api/webhooks/…" required></label>' +
        '<button class="btn primaire">Enregistrer</button></form>' +
        (e.discordActif ? '<div class="groupe-btn" style="margin-top:10px"><button class="btn" data-act="discord-tester">Envoyer un message de test</button>' +
          '<button class="btn" data-act="discord-devis-test">Envoyer un devis d\'exemple</button>' +
          '<button class="btn danger" data-act="discord-retirer">Désactiver</button></div>' : '') + '</div>';
      return h;
    }
  };

  /* ---------- Contrats : formulaire et document parchemin ---------- */
  var JOURS_DOR = ['Dimanchidor', 'Lundidor', 'Mardidor', 'Mercredidor', 'Jeudidor', 'Vendredidor', 'Samedidor'];
  function designationDe(nom) {
    var mots = String(nom || '').toLowerCase().replace(/\b(brèche|breche|hors)\b/g, '').trim().split(/\s+/);
    var tete = mots[0] || 'unités', pl = /[sxz]$/.test(tete) ? tete : tete + 's';
    return { designation: [pl].concat(mots.slice(1)).join(' ').trim(), unite: pl };
  }
  function formulaireContrat(k) {
    var e = S.etat, M = e.contratModele, prods = e.catalogue.filter(function (p) { return p.actif || (k && p.id === k.produitId); });
    var defP = k ? k.produitId : ((prods.filter(function (p) { return /rayon/i.test(p.nom); })[0] || prods[0] || {}).id);
    var d0 = k ? { designation: k.designation, unite: k.unite } : designationDe((trouver(prods, defP) || {}).nom);
    modale(k ? 'Modifier ' + k.numero + ' — ' + k.client : 'Établir un contrat', [
      { name: 'article', label: 'Article devant le nom', type: 'select', options: [{ id: "l'", label: "l' (l'Hydromellerie…)" }, { id: 'la ', label: 'la' }, { id: 'le ', label: 'le' }, { id: 'les ', label: 'les' }, { id: '', label: '(aucun)' }], value: k ? k.article : "l'" },
      { name: 'client', label: 'Client', value: k ? k.client : '', placeholder: 'Ex. Hydromellerie Alto' },
      { name: 'lieux', label: 'Présents dans', value: k ? k.lieux : 'la Châtellerie de la Brèche', placeholder: 'Ex. la Châtellerie de la Brèche et d\'Estemarche' },
      { name: 'produitId', label: 'Produit livré', type: 'select', options: prods.map(function (p) { return { id: p.id, label: p.nom }; }), value: defP },
      { name: 'designation', label: 'Écrit sur le contrat', value: d0.designation, placeholder: 'Ex. pots de miel' },
      { name: 'unite', label: 'Unité', value: d0.unite, placeholder: 'Ex. pots' },
      { name: 'quantite', label: 'Quantité livrée chaque semaine', type: 'number', value: k ? k.quantite : '' },
      { name: 'jour', label: 'Jour de livraison', type: 'select', options: M.jours.map(function (j, i) { return { id: String(i), label: j + ' (ou ' + JOURS_DOR[i] + ')' }; }).slice(1).concat([{ id: '0', label: 'Sundas (ou Dimanchidor)' }]), value: k ? String(k.jour) : '4' },
      { name: 'prix', label: 'Prix préférentiel par unité (' + e.devise + ')', type: 'number', value: k ? k.prix : '' },
      { name: 'prixSupp', label: 'Prix des suppléments par unité', type: 'number', value: k ? k.prixSupp : '' },
      { name: 'nomSupp', label: 'Nom de ce tarif', value: k ? k.nomSupp : 'non préférentiel', placeholder: 'non préférentiel, de la Brèche…' },
      { name: 'zone', label: 'Ventes comptées', type: 'select', options: [{ id: 'breche', label: 'La Brèche' }, { id: 'hors', label: 'Hors Brèche' }], value: k ? k.zone : 'breche' },
      k ? { type: 'brut', value: '<p class="note">Un changement de quantité s\'applique à partir de la semaine prochaine (clause 3). Prix et jour comptent pour les prochaines livraisons créées.</p>' }
        : { name: 'debut', label: 'Première semaine de livraison (date dans la semaine)', type: 'date', value: e.aujourdhui },
      { type: 'brut', value: '<p id="ct-apercu" class="ct-apercu"></p>' },
      { type: 'brut', value: '<label>Image du contrat (photo ou scan) <input type="file" id="ct-image" accept="image/*"></label>' +
        '<p class="note">Si tu mets une image, c\'est elle qui s\'affiche à la place du contrat généré.' + (k && k.imageV ? ' Ce contrat a déjà une image : en choisir une autre la remplace.' : '') + '</p><img id="ct-image-apercu" class="ct-image-apercu" alt="" hidden>' }
    ], function (vv, fin) {
      if (k) vv.id = k.id;
      var f = $('#ct-image').files[0];
      if (!f) return appeler('contrat.enregistrer', vv, fin);
      photoContrat(f).then(function (url) { vv.image = url; appeler('contrat.enregistrer', vv, function (r) { if (r && r.ok && k) delete IMG_CONTRATS[k.id]; fin(r); }); },
        function (err) { fin({ ok: false, erreur: err.message }); });
    });
    $('#ct-image').addEventListener('change', function () {
      var f = this.files[0], im = $('#ct-image-apercu');
      if (!f) { im.hidden = true; return; }
      photoContrat(f).then(function (url) { im.src = url; im.hidden = false; }, function (err) { toast(err.message, true); });
    });
    if (k && k.imageV) imageContratDe(k).then(function (url) { var im = $('#ct-image-apercu'); if (url && im && !$('#ct-image').files[0]) { im.src = url; im.hidden = false; } });
    var F = $('#modale-form'), touche = !!k;
    F.designation.addEventListener('input', function () { touche = true; });
    F.produitId.addEventListener('change', function () { if (touche) return; var d = designationDe((trouver(prods, F.produitId.value) || {}).nom); F.designation.value = d.designation; F.unite.value = d.unite; ap(); });
    var ap = function () {
      var q = Number(String(F.quantite.value).replace(',', '.')) || 0, p = Number(String(F.prix.value).replace(',', '.')) || 0;
      $('#ct-apercu').innerHTML = q && p ? '« La Miellerie s\'engage à livrer <strong>' + qte(q) + ' ' + esc(F.designation.value) + '</strong> chaque <strong>' + M.jours[F.jour.value] + '</strong> » — soit <strong>' + argent(Math.round(q * p * 100) / 100) + '</strong> par semaine.' : '';
    };
    F.addEventListener('input', ap); F.addEventListener('change', ap); ap();
    $('#modale').classList.add('large');
    $('#modale').addEventListener('close', function rz() { $('#modale').classList.remove('large'); $('#modale').removeEventListener('close', rz); });
  }
  /** Photo du contrat téléversée : réduite à 1600 px de côté au plus, en JPEG, pour rester légère. */
  function photoContrat(fichier) {
    return new Promise(function (ok, ko) {
      var lecteur = new FileReader();
      lecteur.onerror = function () { ko(new Error('Lecture du fichier impossible.')); };
      lecteur.onload = function () {
        var im = new Image();
        im.onerror = function () { ko(new Error('Ce fichier n\'est pas une image lisible.')); };
        im.onload = function () {
          var r = Math.min(1, 1600 / Math.max(im.width, im.height)), cv = document.createElement('canvas');
          cv.width = Math.round(im.width * r); cv.height = Math.round(im.height * r);
          var x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, cv.width, cv.height);
          ok(cv.toDataURL('image/jpeg', 0.85));
        };
        im.src = lecteur.result;
      };
      lecteur.readAsDataURL(fichier);
    });
  }
  /** Image téléversée d'un contrat, chargée à la demande et gardée en mémoire tant qu'elle ne change pas. */
  var IMG_CONTRATS = {};
  function imageContratDe(k) {
    if (!k.imageV) return Promise.resolve(null);
    if (IMG_CONTRATS[k.id] && IMG_CONTRATS[k.id].v === k.imageV) return IMG_CONTRATS[k.id].p;
    var pr = new Promise(function (ok) {
      google.script.run.withSuccessHandler(function (r) { ok(r && r.ok && r.image ? r.image : null); }).withFailureHandler(function () { ok(null); }).imageContrat(S.jeton, k.id);
    });
    IMG_CONTRATS[k.id] = { v: k.imageV, p: pr };
    return pr;
  }
  function nombreContrat(n) { return String(Math.round(n * 100) / 100); }
  /** Texte du contrat : mêmes tournures que les contrats faits à la main, avec la désignation partout (pas de « pots » d'un côté et « rayons » de l'autre). */
  function texteContrat(k) {
    var e = S.etat, M = e.contratModele, app = e.app || 'Miellerie du Lumidor', court = 'La ' + app.split(' ')[0];
    var jour = M.jours[k.jour], client = (k.article || '') + k.client, Client = client.charAt(0).toUpperCase() + client.slice(1);
    return {
      intro: 'Entre la ' + app + ' et ' + client + (k.lieux ? ', présents dans ' + k.lieux : ''),
      points: [
        court + ' s\'engage à livrer ' + nombreContrat(k.quantite) + ' ' + k.designation + ' chaque ' + jour + ' (ou ' + JOURS_DOR[k.jour] + ').',
        Client + ' s\'engage à payer ' + nombreContrat(k.quantite * k.prix) + ' septimes, soit ' + nombreContrat(k.prix) + ' septimes par unité de ' + k.unite + '.',
        'Le montant de ' + k.designation + ' livrés peut être revu d\'un commun accord et est applicable dès la semaine suivante (avant le Sundas pour la livraison du ' + jour + ' qui suit).',
        'Si des ' + k.designation + ' supplémentaires sont demandés pour la même semaine (Mondas au ' + jour + '), il sera payé au tarif ' + k.nomSupp + ', soit ' + nombreContrat(k.prixSupp) + ' septimes par unité de ' + k.unite + '.'
      ],
      clauses: M.clauses
    };
  }
  function typo(t) { return String(t).replace(/'/g, '’').replace(/\.\.\./g, '…'); }
  function lignesTexte(x, t, larg) {
    var mots = String(t).split(/\s+/), l = [], cur = '';
    mots.forEach(function (m) { var essai = cur ? cur + ' ' + m : m; if (x.measureText(essai).width > larg && cur) { l.push(cur); cur = m; } else cur = essai; });
    if (cur) l.push(cur);
    return l;
  }
  function dessinerContrat(k, fond, inutile, sceauImg) {
    var W = 1414, H = 2000, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    var x = cv.getContext('2d'), T0 = texteContrat(k), M = S.etat.contratModele;
    var T = { intro: typo(T0.intro), points: T0.points.map(typo), clauses: typo(T0.clauses) };
    var POL = '"MedievalSharp", "IM Fell English", serif';
    if (fond) x.drawImage(fond, 0, 0, W, H);
    else { x.fillStyle = '#1b1714'; x.fillRect(0, 0, W, H); x.fillStyle = '#efe0cd'; x.fillRect(120, 110, W - 240, H - 220); }
    // texte à l'encre, un peu épaissi comme sur les originaux
    var ecrire = function (t, px, py, taille, align, italique) {
      x.font = (italique ? 'italic ' : '') + '400 ' + taille + 'px ' + POL; x.textAlign = align || 'left';
      x.fillStyle = '#120d0a'; x.strokeStyle = '#120d0a'; x.lineWidth = taille / 34; x.lineJoin = 'round';
      x.strokeText(t, px, py); x.fillText(t, px, py);
    };
    var tailleTexte = function (taille) { x.font = '400 ' + taille + 'px ' + POL; };
    ecrire('CONTRAT', 880, 305, 132, 'center');
    tailleTexte(40); var yi = 393; lignesTexte(x, T.intro, 640).forEach(function (l) { ecrire(l, 880, yi, 40, 'center'); yi += 55; });
    // engagements et clauses : la taille s'ajuste pour que tout tienne au-dessus de la signature
    var y0 = Math.max(yi + 85, 668), FIN = 1650, corps = 46, petit = 26, plan;
    var mesurer = function (tc, tp) {
      var y = y0 + tc * 1.3, l = [];
      tailleTexte(tc); T.points.forEach(function (p, n) { lignesTexte(x, (n + 1) + ') ' + p, 1090).forEach(function (t) { l.push([t, y, tc]); y += tc * 1.3; }); });
      tailleTexte(tp); y += 4; lignesTexte(x, T.clauses, 1085).forEach(function (t) { l.push([t, y, tp]); y += tp * 1.55; });
      return { lignes: l, fin: y };
    };
    do { plan = mesurer(corps, petit); if (plan.fin <= FIN) break; corps -= 1; petit = Math.max(19, petit - 0.5); } while (corps > 30);
    ecrire('Par la présente, nous déclarons :', 172, y0, corps + 2);
    plan.lignes.forEach(function (l) { ecrire(l[0], 172, l[1], l[2]); });
    var y = plan.fin;
    // signature de la personne qui a établi le contrat, et le sceau, en bas à gauche comme sur les originaux
    var ys = 1680, qui = k.par && !/^Import/.test(k.par) ? k.par : '';
    if (qui) {
      var t = 140; x.font = '400 ' + t + 'px "Herr Von Muellerhoff", "Great Vibes", cursive';
      while (x.measureText(qui).width > 320 && t > 64) { t -= 4; x.font = '400 ' + t + 'px "Herr Von Muellerhoff", "Great Vibes", cursive'; }
      x.textAlign = 'left'; x.fillStyle = '#120d0a'; x.strokeStyle = '#120d0a'; x.lineWidth = t / 55; x.lineJoin = 'round';
      x.strokeText(qui, 172, ys + 118); x.fillText(qui, 172, ys + 118);
    } else { x.strokeStyle = 'rgba(18,13,10,.5)'; x.lineWidth = 2; x.beginPath(); x.moveTo(180, ys + 115); x.lineTo(470, ys + 115); x.stroke(); }
    if (sceauImg) { var cw = 155, ch = cw * sceauImg.height / sceauImg.width; x.drawImage(sceauImg, 510, ys + 10, cw, ch); }
    x.font = '400 20px ' + POL; x.textAlign = 'right'; x.fillStyle = 'rgba(18,13,10,.35)';
    x.fillText(k.numero, W - 160, H - 140);
    return cv;
  }
  var FOND_CONTRAT = null;
  function chargerFondContrat() {
    if (FOND_CONTRAT) return FOND_CONTRAT;
    FOND_CONTRAT = new Promise(function (ok) { var im = new Image(); im.onload = function () { ok(im); }; im.onerror = function () { ok(null); }; im.src = 'contrat-fond.jpg'; });
    return FOND_CONTRAT;
  }
  function preparerContrat() {
    var polices = document.fonts ? Promise.all([document.fonts.load('400 40px "MedievalSharp"'), document.fonts.load('400 40px "IM Fell English"'), document.fonts.load('400 80px "Herr Von Muellerhoff"')]).catch(function () {}) : Promise.resolve();
    return Promise.all([polices, chargerFondContrat(), null, chargerImage('sceau')]);
  }
  /** Miniature du contrat pour sa carte (mise en cache tant que le contrat et les images ne changent pas). */
  var VIGNETTES = {};
  function vignetteContrat(k) {
    if (k.imageV) return imageContratDe(k).then(function (url) { return url || vignetteGeneree(k); });
    return vignetteGeneree(k);
  }
  function vignetteGeneree(k) {
    var cle = JSON.stringify([k.client, k.article, k.lieux, k.designation, k.unite, k.quantite, k.jour, k.prix, k.prixSupp, k.nomSupp, k.par, S.etat.contratModele.clauses, S.etat.sceauVersion, S.etat.app]);
    if (VIGNETTES[k.id] && VIGNETTES[k.id].cle === cle) return Promise.resolve(VIGNETTES[k.id].url);
    return preparerContrat().then(function (r) {
      var cv = dessinerContrat(k, r[1], r[2], r[3]), m = document.createElement('canvas'); m.width = 707; m.height = 1000;
      var mx = m.getContext('2d'); mx.imageSmoothingQuality = 'high'; mx.drawImage(cv, 0, 0, 707, 1000);
      var url = m.toDataURL('image/jpeg', 0.86); VIGNETTES[k.id] = { cle: cle, url: url }; return url;
    });
  }
  function chargerJsPdf() {
    if (window.jspdf) return Promise.resolve(window.jspdf);
    return new Promise(function (ok, ko) { var s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'; s.onload = function () { ok(window.jspdf); }; s.onerror = ko; document.head.appendChild(s); });
  }
  function documentContrat(k) {
    toast('Préparation du contrat…');
    var image = k.imageV ? imageContratDe(k) : Promise.resolve(null);
    image.then(function (u) { return u || preparerContrat().then(function (r) { return dessinerContrat(k, r[1], r[2], r[3]).toDataURL('image/jpeg', 0.9); }); }).then(function (url) {
      var base = 'Contrat-' + k.numero + '-' + String(k.client).replace(/[^\wÀ-ſ-]+/g, '_');
      modale('Contrat ' + k.numero + ' — ' + k.client, [
        { type: 'brut', value: '<img class="apercu-doc" src="' + url + '" alt="Contrat ' + esc(k.numero) + '">' },
        { type: 'brut', value: '<div class="groupe-btn"><button type="button" class="btn primaire" id="ct-pdf">Télécharger le PDF</button><a class="btn" style="text-decoration:none" href="' + url + '" download="' + esc(base) + '.jpg">Télécharger l\'image</a></div>' }
      ], function (v, fin) { fin({ ok: true }); });
      $('#modale').classList.add('large');
      $('#modale-ok').textContent = 'Fermer'; $('#modale-annuler').classList.add('cache');
      $('#modale').addEventListener('close', function rz() { $('#modale').classList.remove('large'); $('#modale-ok').textContent = 'Enregistrer'; $('#modale-annuler').classList.remove('cache'); $('#modale').removeEventListener('close', rz); });
      $('#ct-pdf').onclick = function () {
        chargerJsPdf().then(function (j) {
          var im = new Image(); im.onload = function () {
            var pdf = new j.jsPDF({ unit: 'mm', format: 'a4' }), r = Math.min(210 / im.width, 297 / im.height), w = im.width * r, hh = im.height * r;   // image entière, centrée sur la page A4
            pdf.addImage(url, 'JPEG', (210 - w) / 2, (297 - hh) / 2, w, hh); pdf.save(base + '.pdf');
          }; im.src = url; }, function () { toast('Le PDF n\'a pas pu être préparé : télécharge l\'image.', true); });
      };
    });
  }

  /* ---------- Accueil : ce qui attend les intendants ---------- */
  function joursAvantLundi(iso) { var d = new Date(iso + 'T12:00:00'), j = (8 - d.getDay()) % 7; return j || 7; }
  function aFaire() {
    var e = S.etat, l = [], auj = e.aujourdhui;
    if (e.commandes) {
      var cmd = e.commandes.filter(function (c) { return c.statut === 'En attente'; });
      var retard = cmd.filter(function (c) { return c.livrerPour && c.livrerPour < auj; }).length, jour = cmd.filter(function (c) { return c.livrerPour === auj; }).length;
      if (retard) l.push({ urgent: true, texte: '<strong>' + retard + ' commande' + (retard > 1 ? 's' : '') + ' en retard</strong> de livraison', aller: 'commandes', bouton: 'Commandes' });
      if (jour) l.push({ texte: '<strong>' + jour + ' commande' + (jour > 1 ? 's' : '') + '</strong> à livrer aujourd\'hui', aller: 'commandes', bouton: 'Commandes' });
    }
    if (e.salaires && a('effectifs')) {
      var imp = e.salaires.courante.lignes.filter(function (x) { return x.du > x.paye; }), reste = imp.reduce(function (t, x) { return t + x.du - x.paye; }, 0), j = joursAvantLundi(auj);
      if (imp.length) l.push({ urgent: j <= 1, texte: '<strong>' + imp.length + ' salaire' + (imp.length > 1 ? 's' : '') + ' à payer</strong> (' + argent(reste) + ') — clôture automatique ' + (j === 1 ? '<strong>cette nuit</strong>' : 'lundi, dans ' + j + ' jours') + (e.salaires.arret ? '' : ' · pense à arrêter le compte des salaires avant de payer'), aller: 'salaries', bouton: 'Salariés' });
      var rp = e.salaires.rayonsParCompte || {}, sansSal = Object.keys(rp).filter(function (id) { return rp[id] > 0 && !e.effectifs.some(function (x) { return x.compteId === id && x.actif; }); });
      if (sansSal.length) l.push({ texte: '<strong>' + sansSal.length + ' membre' + (sansSal.length > 1 ? 's' : '') + '</strong> déclare' + (sansSal.length > 1 ? 'nt' : '') + ' des récoltes sans être salarié' + (sansSal.length > 1 ? 's' : ''), aller: 'salaries', bouton: 'Membres' });
    }
    if (e.tonneau && a('stock.definir') && e.tonneau.declare > 0) l.push({ texte: '<strong>' + qte(e.tonneau.declare) + ' rayons</strong> dans le tonneau de production, à transférer dans le stock', aller: 'stock', bouton: 'Tonneaux' });
    if (a('stock')) {
      var bas = e.catalogue.filter(function (p) { return p.actif && p.reserve > 0 && p.stock < p.reserve; });
      if (bas.length) l.push({ texte: 'Sous la réserve : ' + bas.map(function (p) { return '<strong>' + esc(p.nom) + '</strong> (' + qte(p.stock) + ' / ' + qte(p.reserve) + ')'; }).join(', '), aller: 'stock', bouton: 'Stock' });
    }
    return l;
  }

  /* ---------- Les deux tonneaux ---------- */
  function vueTonneaux() {
    var e = S.etat, T = e.tonneau, h = '';
    if (!T || !a('stock.definir')) return '';
    var tr = (T.transferts || []).map(function (t) {
      return '<tr><td>' + dateFr(t.date) + '</td><td class="num">' + qte(t.declare) + '</td><td class="num"><strong>' + qte(t.reel) + '</strong></td><td class="num ' + signe(t.ecart) + '">' + (t.ecart ? (t.ecart > 0 ? '+' : '−') + qte(Math.abs(t.ecart)) : '✔') + '</td><td>' + esc(t.produit) + (t.note ? '<br><span class="note">' + esc(t.note) + '</span>' : '') + '</td><td class="note">' + esc(t.par) + '</td></tr>';
    });
    var cumul = (T.transferts || []).reduce(function (s, t) { return { d: s.d + t.declare, r: s.r + t.reel }; }, { d: 0, r: 0 });
    h += '<div class="carte tonneaux"><div class="tonneau-schema">' +
      '<div class="tonneau prod"><span class="lib">Tonneau de production</span><strong>' + qte(T.declare) + '</strong><span class="lib">rayons déclarés depuis le dernier transfert</span></div>' +
      '<button class="btn primaire" data-act="tonneau-transfert"' + (T.declare > 0 ? '' : ' title="Rien de déclaré depuis le dernier transfert"') + '>Transférer →</button>' +
      '<div class="tonneau stock"><span class="lib">Tonneau de stockage</span><strong>' + qte((trouver(e.catalogue, T.produitId) || {}).stock) + '</strong><span class="lib">' + esc((trouver(e.catalogue, T.produitId) || {}).nom || '') + '</span></div>' +
      '<button class="btn" data-act="inventaire">' + (S.inventaire ? 'Fermer l\'inventaire' : 'Faire l\'inventaire') + '</button></div>';
    if (tr.length) h += '<details class="transferts"' + (S.inventaire ? '' : ' open') + '><summary>Derniers transferts — écart total ' + '<span class="' + signe(cumul.r - cumul.d) + '">' + (cumul.r - cumul.d > 0 ? '+' : cumul.r - cumul.d < 0 ? '−' : '') + qte(Math.abs(cumul.r - cumul.d)) + ' rayons</span> sur ' + tr.length + ' transfert' + (tr.length > 1 ? 's' : '') + '</summary>' +
      tableau(['Date', '#Déclaré', '#Transféré', '#Écart', 'Vers', 'Par'], tr) + '<p class="note">Un écart négatif : moins de rayons dans le tonneau que ce qui a été déclaré (perte, oubli, déclaration en trop).</p></details>';
    h += '</div>';
    if (S.inventaire) {
      h += '<div class="carte"><h3>Inventaire du tonneau de stockage</h3><p class="note" style="margin-bottom:10px">Tape la quantité comptée pour chaque produit (laisse vide ceux que tu n\'as pas comptés). L\'écart avec le stock affiché se calcule tout de suite ; rien ne change avant « Enregistrer l\'inventaire ».</p>' +
        '<form id="f-inventaire">' + tableau(['Produit', '#Stock affiché', '#Compté', '#Écart'], e.catalogue.map(function (p) {
          return '<tr class="' + (p.actif ? '' : 'inactif') + '"><td>' + esc(p.nom) + '</td><td class="num">' + qte(p.stock) + '</td><td class="num"><input class="inv-q" type="number" step="any" min="0" data-inv="' + p.id + '" aria-label="Quantité comptée de ' + esc(p.nom) + '"></td><td class="num" data-ecart="' + p.id + '"></td></tr>';
        })) + '<div class="form-ligne" style="margin-top:10px"><label>Note (facultatif)<input name="note" placeholder="Ex. inventaire du dimanche"></label><button class="btn primaire">Enregistrer l\'inventaire</button></div></form></div>';
    }
    return h;
  }

  /* ---------- Fabrication ---------- */
  function nomProduit(id) { var p = trouver(S.etat.catalogue, id); return p ? p.nom : '(produit supprimé)'; }
  function texteLignes(lignes) {
    return lignes.map(function (l) { return qte(l.quantite) + ' × ' + esc(nomProduit(l.produitId)); }).join(' + ');
  }
  /** Nombre de fois qu'une recette peut être lancée avec le stock actuel. */
  function maxFabrications(r) {
    var max = Infinity;
    r.entrees.forEach(function (l) {
      var p = trouver(S.etat.catalogue, l.produitId);
      max = Math.min(max, p && l.quantite > 0 ? Math.floor((p.stock + 1e-9) / l.quantite) : 0);
    });
    return max === Infinity ? 0 : Math.max(0, max);
  }
  function ligneRecetteHtml(produitId, quantite) {
    return '<div class="ligne-rec">' +
      '<input data-r="quantite" type="number" step="any" min="0" placeholder="Qté" value="' + esc(quantite || '') + '" required>' +
      '<select data-r="produit" required>' + opts(S.etat.catalogue.map(function (p) { return { id: p.id, label: p.nom }; }), produitId || '', 'Choisir un produit…') + '</select>' +
      '<button type="button" class="btn petit danger" data-act="rec-ligne-moins" title="Retirer">✕</button></div>';
  }
  function lireLignesRecette(cible) {
    return Array.prototype.map.call(document.querySelectorAll('#rec-' + cible + ' .ligne-rec'), function (l) {
      return { produitId: l.querySelector('[data-r=produit]').value, quantite: l.querySelector('[data-r=quantite]').value };
    });
  }
  function formRecette() {
    var r = S.recetteEdit === 'nouvelle' ? { nom: '', entrees: [{}], sorties: [{}] } : trouver(S.etat.recettes, S.recetteEdit);
    if (!r) { S.recetteEdit = null; return ''; }
    var lignes = function (l) { return l.map(function (x) { return ligneRecetteHtml(x.produitId, x.quantite); }).join(''); };
    return '<form id="f-recette" class="recette-edition">' +
      '<h3 style="margin-bottom:10px">' + (S.recetteEdit === 'nouvelle' ? 'Nouvelle recette' : 'Modifier « ' + esc(r.nom) + ' »') + '</h3>' +
      '<label>Nom de la recette<input name="nom" value="' + esc(r.nom) + '" placeholder="Ex. : Fondue d\'Elsweyr" required></label>' +
      '<div class="recette-colonnes">' +
      '<div><div class="recette-titre">Ingrédients (retirés du stock)</div><div id="rec-entrees">' + lignes(r.entrees) + '</div>' +
      '<button type="button" class="btn petit" data-act="rec-ligne-plus" data-cible="entrees">+ Ingrédient</button></div>' +
      '<div class="recette-fleche">→</div>' +
      '<div><div class="recette-titre">Produits obtenus (ajoutés au stock)</div><div id="rec-sorties">' + lignes(r.sorties) + '</div>' +
      '<button type="button" class="btn petit" data-act="rec-ligne-plus" data-cible="sorties">+ Produit obtenu</button></div>' +
      '</div><div class="groupe-btn" style="margin-top:14px"><button class="btn primaire">Enregistrer la recette</button>' +
      '<button type="button" class="btn" data-act="rec-annuler">Annuler</button></div>' +
      '<p class="note" style="margin-top:8px">Un ingrédient qui n\'existe pas encore (ex. : Meule d\'Eidar) s\'ajoute d\'abord au catalogue ; décoche « Disponible à la vente » s\'il ne se vend pas.</p></form>';
  }
  function vueFabrication() {
    var e = S.etat, gerer = a('recettes'), recettes = e.recettes || [];
    var cartes = recettes.map(function (r) {
      var max = maxFabrications(r);
      return '<div class="recette">' +
        '<div class="recette-nom">' + esc(r.nom) + '</div>' +
        '<div class="recette-formule">' + texteLignes(r.entrees) + ' <span class="recette-fleche">→</span> <strong>' + texteLignes(r.sorties) + '</strong></div>' +
        '<div class="recette-actions"><span class="note">Possible : ' + max + ' fois</span>' +
        '<input type="number" min="1" step="1" value="1" data-fois="' + r.id + '">' +
        '<button class="btn petit primaire" data-act="fabriquer" data-id="' + r.id + '"' + (max < 1 ? ' disabled title="Stock insuffisant"' : '') + '>Fabriquer</button>' +
        (gerer ? '<button class="btn petit" data-act="rec-modif" data-id="' + r.id + '">Modifier</button>' +
          '<button class="btn petit danger" data-act="rec-suppr" data-id="' + r.id + '">Supprimer</button>' : '') +
        '</div></div>';
    }).join('');
    return '<div class="carte"><div class="titre-ligne"><h2>Fabrication</h2>' +
      (gerer && !S.recetteEdit ? '<button class="btn" data-act="rec-nouvelle">+ Nouvelle recette</button>' : '') + '</div>' +
      '<p class="note" style="margin-bottom:12px">Transforme des produits en stock : les ingrédients sont retirés et les produits obtenus ajoutés automatiquement.</p>' +
      (S.recetteEdit && gerer ? formRecette() : '') +
      (cartes ? '<div class="recettes">' + cartes + '</div>' : '<p class="vide">Aucune recette pour l\'instant.' + (gerer ? ' Crée la première avec « + Nouvelle recette ».' : '') + '</p>') +
      '</div>';
  }

  /* ---------- Trésorerie : bilan, coffres, rapport PDF ---------- */
  function lignesBilan(r) {
    var l = [{ lib: 'Gains (ventes)', val: r.ca, signe: '+' }];
    l.push({ lib: 'Loyer', val: r.loyer, signe: '−' });
    Object.keys(r.parCategorie || {}).sort().forEach(function (c) {
      if (c !== 'Loyer' && c !== 'Salaire') l.push({ lib: 'Dépenses : ' + c, val: r.parCategorie[c], signe: '−' });
    });
    l.push({ lib: 'Salaires', val: r.salaires, signe: '−' });
    l.push({ lib: 'Bénéfice net', val: r.benefice, total: true });
    l.push({ lib: 'Taxe sur le bénéfice net (' + qte(r.taux) + ' %)', val: r.taxe, signe: '−' });
    l.push({ lib: 'Bénéfice après taxe', val: r.net, total: true });
    return l;
  }
  function montantBilan(l) {
    if (l.total || !l.val) return argent(l.val);
    return l.signe + ' ' + argent(Math.abs(l.val));
  }
  function vueCoffres(r) {
    var e = S.etat, t = e.tresorerie;
    var h = '<div class="carte"><h2>Coffres de la Thanerie</h2><div class="kpis" style="margin-bottom:14px">' +
      '<div class="kpi vedette"><div class="lib">Solde des coffres</div><div class="val ' + signe(t.solde) + '">' + argent(t.solde) + '</div></div>' +
      '<div class="kpi"><div class="lib">Raccourcis (semaine affichée)</div><div class="groupe-btn" style="margin-top:6px">' +
      '<button class="btn petit" data-act="verser-benefice">Verser le bénéfice après taxe</button>' +
      '<button class="btn petit" data-act="payer-taxe"' + (r.taxe > 0 ? '' : ' disabled') + '>Payer la taxe</button></div></div></div>' +
      '<form id="f-treso" class="form-ligne">' +
      '<label>Date<input name="date" type="date" value="' + e.aujourdhui + '" required></label>' +
      '<label>Libellé<input name="libelle" required placeholder="Ex. : bénéfice semaine du …"></label>' +
      '<label>Sens<select name="sens"><option value="ajout">Ajout</option><option value="retrait">Retrait</option></select></label>' +
      '<label>Montant (' + esc(e.devise) + ')<input name="montant" type="number" step="any" min="0" required></label>' +
      '<button class="btn primaire">Enregistrer</button></form>';
    var lignes = t.lignes.map(function (x) {
      return '<tr><td>' + dateFr(x.date) + '</td><td>' + esc(x.libelle) + '</td><td class="num ' + signe(x.montant) + '">' + (x.montant > 0 ? '+' : '') + argent(x.montant) + '</td><td>' + esc(x.par) + '</td>' +
        '<td class="num"><button class="btn petit danger" data-act="treso-suppr" data-id="' + x.id + '">Supprimer</button></td></tr>';
    });
    return h + '<h3 style="margin-top:16px">Mouvements des coffres</h3><p class="note" style="margin-bottom:10px">Les coffres ne sont jamais remis à zéro.</p>' +
      tableau(['Date', 'Libellé', '#Montant', 'Saisi par', '#'], lignes, 'Aucune opération.') + '</div>';
  }
  function chargerSemaineTreso(debut) {
    S.semaineTreso = debut;
    if (!debut) return rendre();
    if (S.archiveTreso && S.archiveTreso.rapport.debut === debut) return rendre();
    rendre();
    $('#vue').classList.add('chargement');
    google.script.run.withSuccessHandler(function (r) {
      $('#vue').classList.remove('chargement');
      if (!r.ok) { if (r.session) return deconnecter(r.erreur); S.semaineTreso = ''; rendre(); return toast(r.erreur, true); }
      S.archiveTreso = r.data; rendre();
    }).withFailureHandler(function (err) { $('#vue').classList.remove('chargement'); S.semaineTreso = ''; rendre(); toast(String(err), true); })
      .detailSemaine(S.jeton, debut);
  }

  /** Rapport de trésorerie dessiné page par page (A4, 1240 × 1754). Renvoie le nombre de pages. */
  function dessinerRapport(x, r, blasonImg, sceauImg, totalPages) {
    var e = S.etat, W = 1240, PH = 1754, page = 0, y = 0;
    var police = '"STIX Two Text", "Times New Roman", serif';
    function texte(t, px, py, taille, couleur, align, gras) {
      x.font = 'italic ' + (gras ? 700 : 500) + ' ' + taille + 'px ' + police;
      x.fillStyle = couleur; x.textAlign = align || 'left'; x.fillText(t, px, py);
    }
    function decor(p) {
      var top = p * PH;
      var g = x.createLinearGradient(0, top, 0, top + PH); g.addColorStop(0, '#fdf7e8'); g.addColorStop(1, '#f6e8c6');
      x.fillStyle = g; x.fillRect(0, top, W, PH);
      x.strokeStyle = 'rgba(201,154,58,.10)'; x.lineWidth = 1.5;
      for (var hy = 0; hy < PH + 60; hy += 84) for (var hx = 0; hx < W + 60; hx += 97) { hexa(x, hx + ((hy / 84) % 2 ? 48 : 0), top + hy, 48); x.stroke(); }
      x.strokeStyle = '#d99a1e'; x.lineWidth = 4; x.strokeRect(28, top + 28, W - 56, PH - 56);
      x.strokeStyle = 'rgba(168,108,12,.5)'; x.lineWidth = 1.5; x.strokeRect(42, top + 42, W - 84, PH - 84);
      if (p > 0) {
        texte(S.etat.app + ' — Trésorerie, semaine du ' + dateFr(r.debut) + ' (suite)', 90, top + 100, 24, '#a86c0c');
        x.fillStyle = '#d99a1e'; x.fillRect(80, top + 116, W - 160, 2);
      }
      if (totalPages) texte('Page ' + (p + 1) + ' / ' + totalPages, W - 90, top + PH - 64, 20, '#7a6347', 'right');
    }
    function place(hauteur, marge) {
      if (y + hauteur > page * PH + PH - (marge === undefined ? 95 : marge)) { page++; decor(page); y = page * PH + 150; }
      var y0 = y; y += hauteur; return y0;
    }
    function titre(t) {
      var y0 = place(70) + 46;
      hexa(x, 100, y0 - 9, 9); x.fillStyle = '#d99a1e'; x.fill();
      texte(t, 122, y0, 32, '#3a2614', 'left', true);
    }
    function entete(cols) {
      var y0 = place(44) + 30;
      cols.forEach(function (c) { texte(c[0].toUpperCase(), c[1], y0, 19, '#a86c0c', c[2], true); });
      x.fillStyle = '#d99a1e'; x.fillRect(80, y0 + 10, W - 160, 3);
    }
    function ligne(cols, i, opt) {
      opt = opt || {};
      var y0 = place(47);
      if (opt.total) { x.fillStyle = 'rgba(243,199,90,.35)'; x.fillRect(80, y0 + 3, W - 160, 44); }
      else if (i % 2) { x.fillStyle = 'rgba(243,199,90,.14)'; x.fillRect(80, y0 + 3, W - 160, 44); }
      cols.forEach(function (c) {
        x.font = 'italic ' + (opt.total || c[4] ? 700 : 500) + ' 26px ' + police;
        texte(couper(x, c[0], c[3] || 600), c[1], y0 + 34, 26, c[5] || '#2b1d0e', c[2], opt.total || c[4]);
      });
      x.fillStyle = 'rgba(227,209,168,.9)'; x.fillRect(80, y0 + 47, W - 160, 1);
    }

    // Page 1 : bandeau
    decor(0);
    var b = x.createLinearGradient(0, 42, 0, 272); b.addColorStop(0, '#3a2614'); b.addColorStop(1, '#24170b');
    x.fillStyle = b; x.fillRect(42, 42, W - 84, 230);
    x.fillStyle = '#d99a1e'; x.fillRect(42, 272, W - 84, 6);
    if (blasonImg) {
      var bz = 190, br = Math.min(bz / blasonImg.width, bz / blasonImg.height);
      x.save(); x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 12;
      x.drawImage(blasonImg, 150 - blasonImg.width * br / 2, 157 - blasonImg.height * br / 2, blasonImg.width * br, blasonImg.height * br);
      x.restore();
    } else {
      hexa(x, 150, 157, 78); x.fillStyle = '#2b1d0e'; x.fill(); x.strokeStyle = '#d99a1e'; x.lineWidth = 5; x.stroke();
      var m = x.createLinearGradient(0, 100, 0, 215); m.addColorStop(0, '#f7d377'); m.addColorStop(.6, '#d99a1e'); m.addColorStop(1, '#a86c0c');
      hexa(x, 150, 157, 56); x.fillStyle = m; x.fill();
    }
    texte(S.etat.app, 258, 150, 52, '#f3e3bf', 'left', true);
    if ('letterSpacing' in x) x.letterSpacing = '6px';
    texte('DOMAINE APICOLE · BORDECIEL', 260, 198, 22, '#f3c75a');
    if ('letterSpacing' in x) x.letterSpacing = '0px';
    texte('TRÉSORERIE', W - 84, 150, 54, '#f3c75a', 'right', true);
    texte('Rapport hebdomadaire', W - 84, 198, 24, '#e9d4a6', 'right');
    y = 300;
    var yi = place(110);
    texte('SEMAINE', 90, yi + 40, 19, '#a86c0c', 'left', true);
    texte('Du ' + dateFr(r.debut) + (r.enCours ? ' à aujourd\'hui (en cours)' : ' au ' + dateFr(r.fin)), 90, yi + 80, 32, '#2b1d0e', 'left', true);
    texte('ÉTABLI LE', 850, yi + 40, 19, '#a86c0c', 'left', true);
    texte(dateFr(e.aujourdhui), 850, yi + 80, 32, '#2b1d0e', 'left', true);

    // Indicateurs
    var yk = place(150) + 20, kw = (W - 160 - 3 * 20) / 4;
    [['Gains totaux', r.ca], ['Dépenses totales', r.loyer + r.autres + r.salaires], ['Bénéfice net', r.benefice], ['Après taxe', r.net]].forEach(function (k, i) {
      var kx = 80 + i * (kw + 20), vedette = i >= 2;
      if (vedette) { var gk = x.createLinearGradient(0, yk, 0, yk + 110); gk.addColorStop(0, '#fde7a6'); gk.addColorStop(1, '#e8b445'); x.fillStyle = gk; }
      else x.fillStyle = 'rgba(255,250,240,.95)';
      x.fillRect(kx, yk, kw, 110);
      x.strokeStyle = vedette ? '#a86c0c' : '#e3d1a8'; x.lineWidth = 2; x.strokeRect(kx, yk, kw, 110);
      texte(k[0].toUpperCase(), kx + 18, yk + 36, 18, vedette ? '#3a2614' : '#7a6347', 'left', true);
      var taille = 34;
      do { x.font = 'italic 700 ' + taille + 'px ' + police; taille -= 2; } while (taille > 18 && x.measureText(argent(k[1])).width > kw - 36);
      texte(argent(k[1]), kx + 18, yk + 84, taille + 2, k[1] < 0 ? '#8a2a16' : '#2b1d0e', 'left', true);
    });

    // Bilan
    titre('Bilan de la semaine');
    entete([['Poste', 90, 'left'], ['Montant', 1150, 'right']]);
    lignesBilan(r).forEach(function (l, i) {
      ligne([[l.lib, 90, 'left', 800], [montantBilan(l), 1150, 'right', 400, false, l.total && l.val < 0 ? '#8a2a16' : null]], i, { total: l.total });
    });

    // Gains par produit
    titre('Gains par produit');
    entete([['Produit', 90, 'left'], ['Quantité', 820, 'right'], ['Montant', 1150, 'right']]);
    if (!r.compteurs || !r.compteurs.length) ligne([['Aucune vente cette semaine.', 90, 'left']], 0);
    (r.compteurs || []).forEach(function (c, i) { ligne([[c.produit, 90, 'left', 600], [qte(c.quantite), 820, 'right'], [argent(c.montant), 1150, 'right']], i); });

    // Dépenses
    titre('Dépenses de la semaine');
    entete([['Date', 90, 'left'], ['Catégorie', 270, 'left'], ['Libellé', 470, 'left'], ['Montant', 1150, 'right']]);
    var dl = r.depensesListe || [];
    if (!dl.length) ligne([['Aucune dépense enregistrée.', 90, 'left']], 0);
    dl.forEach(function (d, i) { ligne([[dateFr(d.date), 90, 'left'], [d.categorie, 270, 'left', 190], [d.libelle, 470, 'left', 480], [argent(d.montant), 1150, 'right']], i); });

    // Signature
    var ys = place(sceauImg ? 200 : 100, 40);
    if (sceauImg) {
      var sw = 170, sh = sw * sceauImg.height / sceauImg.width;
      x.save(); x.translate(180, ys + 95); x.rotate(-0.08);
      x.shadowColor = 'rgba(60,20,0,.25)'; x.shadowBlur = 10; x.shadowOffsetY = 4;
      x.drawImage(sceauImg, -sw / 2, -sh / 2, sw, sh); x.restore();
    }
    texte('Rapport établi par ' + (e.moi.nom === e.moi.roleLabel ? 'le ' + e.moi.roleLabel : e.moi.nom + ', ' + e.moi.roleLabel) + ' — ' + S.etat.app, sceauImg ? 300 : 90, ys + (sceauImg ? 90 : 50), 24, '#3a2614');
    texte('Montants exprimés en Septimes.', sceauImg ? 300 : 90, ys + (sceauImg ? 126 : 86), 22, '#7a6347');
    return page + 1;
  }

  /** Assemble des pages JPEG dans un PDF (une image pleine page A4 par page). */
  function pdfDepuisJpegs(jpegs, wpx, hpx) {
    var W = 595.28, H = 841.89, parts = [], len = 0, offs = [];
    var enc = function (s) { var b = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 255; return b; };
    var add = function (v) { var b = typeof v === 'string' ? enc(v) : v; parts.push(b); len += b.length; };
    var obj = function (n, morceaux) { offs[n] = len; add(n + ' 0 obj\n'); morceaux.forEach(add); add('\nendobj\n'); };
    add('%PDF-1.4\n%âãÏÓ\n');
    var n = jpegs.length, kids = [];
    for (var i = 0; i < n; i++) kids.push((3 + 3 * i) + ' 0 R');
    obj(1, ['<< /Type /Catalog /Pages 2 0 R >>']);
    obj(2, ['<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + n + ' >>']);
    jpegs.forEach(function (url, i) {
      var bin = atob(url.split(',')[1]), bytes = new Uint8Array(bin.length);
      for (var k = 0; k < bin.length; k++) bytes[k] = bin.charCodeAt(k);
      var p = 3 + 3 * i, im = p + 1, c = p + 2, flux = 'q ' + W + ' 0 0 ' + H + ' 0 0 cm /Im0 Do Q';
      obj(p, ['<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + H + '] /Resources << /XObject << /Im0 ' + im + ' 0 R >> >> /Contents ' + c + ' 0 R >>']);
      obj(im, ['<< /Type /XObject /Subtype /Image /Width ' + wpx + ' /Height ' + hpx + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + bytes.length + ' >>\nstream\n', bytes, '\nendstream']);
      obj(c, ['<< /Length ' + flux.length + ' >>\nstream\n' + flux + '\nendstream']);
    });
    var total = 2 + 3 * n, xref = len, pad = function (v) { return ('0000000000' + v).slice(-10); };
    add('xref\n0 ' + (total + 1) + '\n0000000000 65535 f \n');
    for (var j = 1; j <= total; j++) add(pad(offs[j]) + ' 00000 n \n');
    add('trailer\n<< /Size ' + (total + 1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
    var tout = new Uint8Array(len), o = 0;
    parts.forEach(function (b) { tout.set(b, o); o += b.length; });
    var s = '';
    for (var q = 0; q < tout.length; q += 32768) s += String.fromCharCode.apply(null, tout.subarray(q, q + 32768));
    return 'data:application/pdf;base64,' + btoa(s);
  }

  function exporterRapportPdf(r) {
    toast('Préparation du PDF…');
    var polices = document.fonts ? Promise.all([
      document.fonts.load('italic 500 20px "STIX Two Text"'), document.fonts.load('italic 700 20px "STIX Two Text"')
    ]).catch(function () {}) : Promise.resolve();
    Promise.all([polices, chargerImage('blason'), chargerImage('sceau')]).then(function (res) {
      var W = 1240, PH = 1754;
      var essai = document.createElement('canvas'); essai.width = W; essai.height = 1;
      var nb = dessinerRapport(essai.getContext('2d'), r, res[1], res[2], 0);
      var grand = document.createElement('canvas'); grand.width = W; grand.height = PH * nb;
      dessinerRapport(grand.getContext('2d'), r, res[1], res[2], nb);
      var pages = [];
      for (var i = 0; i < nb; i++) {
        var pc = document.createElement('canvas'); pc.width = W; pc.height = PH;
        pc.getContext('2d').drawImage(grand, 0, -i * PH);
        pages.push(pc.toDataURL('image/jpeg', 0.9));
      }
      var pdf = pdfDepuisJpegs(pages, W, PH);
      var nom = 'Tresorerie-Lumidor-semaine-du-' + r.debut + '.pdf';
      var d = $('#modale');
      d.classList.add('large');
      modale('Rapport de trésorerie — semaine du ' + dateFr(r.debut), [
        { type: 'brut', value: '<img class="apercu-doc" src="' + pages[0] + '" alt="">' },
        { type: 'info', value: nb + ' page' + (nb > 1 ? 's' : '') + ' · format A4' },
        { type: 'brut', value: '<a class="btn primaire" style="text-align:center;text-decoration:none" href="' + pdf + '" download="' + esc(nom) + '">Télécharger le PDF</a>' }
      ], function (v, fin) { fin({ ok: true }); });
      $('#modale-ok').textContent = 'Fermer';
      $('#modale-annuler').classList.add('cache');
      d.addEventListener('close', function rz() {
        d.classList.remove('large'); $('#modale-ok').textContent = 'Enregistrer'; $('#modale-annuler').classList.remove('cache');
        d.removeEventListener('close', rz);
      });
    }).catch(function (err) { toast('Impossible de créer le PDF : ' + (err && err.message || err), true); });
  }

  /* ---------- Carte des produits (PDF A4, une ou plusieurs pages) ---------- */
  function produitsCarte() {
    return (S.etat ? S.etat.catalogue.filter(function (p) { return p.actif; }) : S.carte.produits.slice())
      .sort(function (x, y) { return String(x.nom).localeCompare(String(y.nom), 'fr'); });
  }
  function dessinerCarte(produits, blasonImg) {
    var e = S.etat || S.carte, W = 1240, H = 1754, parPage = 16, rowH = 70, pages = [];
    var nbPages = Math.max(1, Math.ceil(produits.length / parPage));
    var serif = '"STIX Two Text", "Times New Roman", serif';
    for (var pg = 0; pg < nbPages; pg++) {
      var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      var x = cv.getContext('2d');
      // Fond parchemin et alvéoles
      var g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#fdf7e8'); g.addColorStop(1, '#f6e8c6');
      x.fillStyle = g; x.fillRect(0, 0, W, H);
      x.strokeStyle = 'rgba(201,154,58,.10)'; x.lineWidth = 1.5;
      for (var hy = 0; hy < H + 60; hy += 84) for (var hx = 0; hx < W + 60; hx += 97) { hexa(x, hx + ((hy / 84) % 2 ? 48 : 0), hy, 48); x.stroke(); }
      // Cadre
      x.strokeStyle = '#d99a1e'; x.lineWidth = 4; x.strokeRect(28, 28, W - 56, H - 56);
      x.strokeStyle = 'rgba(168,108,12,.5)'; x.lineWidth = 1.5; x.strokeRect(42, 42, W - 84, H - 84);
      // Bandeau
      var b = x.createLinearGradient(0, 42, 0, 272); b.addColorStop(0, '#3a2614'); b.addColorStop(1, '#24170b');
      x.fillStyle = b; x.fillRect(42, 42, W - 84, 230);
      x.fillStyle = '#d99a1e'; x.fillRect(42, 272, W - 84, 6);
      if (blasonImg) {
        var bz = 190, br = Math.min(bz / blasonImg.width, bz / blasonImg.height);
        x.save(); x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 12;
        x.drawImage(blasonImg, 150 - blasonImg.width * br / 2, 157 - blasonImg.height * br / 2, blasonImg.width * br, blasonImg.height * br);
        x.restore();
      } else {
        hexa(x, 150, 157, 78); x.fillStyle = '#2b1d0e'; x.fill(); x.strokeStyle = '#d99a1e'; x.lineWidth = 5; x.stroke();
        var m = x.createLinearGradient(0, 100, 0, 215); m.addColorStop(0, '#f7d377'); m.addColorStop(.6, '#d99a1e'); m.addColorStop(1, '#a86c0c');
        hexa(x, 150, 157, 56); x.fillStyle = m; x.fill();
        x.beginPath(); x.moveTo(150, 120); x.bezierCurveTo(165, 142, 175, 156, 175, 168); x.arc(150, 168, 25, 0, Math.PI); x.bezierCurveTo(125, 156, 135, 142, 150, 120);
        x.fillStyle = 'rgba(255,246,216,.9)'; x.fill();
      }
      x.font = 'italic 700 52px ' + serif; x.fillStyle = '#f3e3bf'; x.textAlign = 'left';
      x.fillText(couper(x, e.app, 640), 258, 150);
      if ('letterSpacing' in x) x.letterSpacing = '6px';
      x.font = 'italic 500 22px ' + serif; x.fillStyle = '#f3c75a'; x.fillText('DOMAINE APICOLE · BORDECIEL', 260, 198);
      if ('letterSpacing' in x) x.letterSpacing = '0px';
      x.font = 'italic 700 64px ' + serif; x.fillStyle = '#f3c75a'; x.textAlign = 'right'; x.fillText('CARTE', W - 84, 150);
      x.font = 'italic 500 24px ' + serif; x.fillStyle = '#e9d4a6';
      x.fillText(nbPages > 1 ? 'Page ' + (pg + 1) + ' / ' + nbPages : 'Nos produits', W - 84, 198);
      // En-têtes des colonnes
      var y0 = 360, cNom = 100, cBreche = 900, cHors = W - 100;
      x.textAlign = 'left'; x.font = 'italic 700 20px ' + serif; x.fillStyle = '#a86c0c';
      x.fillText('PRODUIT', cNom, y0);
      x.textAlign = 'right'; x.fillText('PRIX BRÈCHE', cBreche, y0); x.fillText('HORS BRÈCHE', cHors, y0);
      x.fillStyle = '#d99a1e'; x.fillRect(80, y0 + 18, W - 160, 2);
      // Lignes
      var lot = produits.slice(pg * parPage, (pg + 1) * parPage);
      lot.forEach(function (p, i) {
        var y = y0 + 80 + i * rowH;
        if (i % 2 === 0) { x.fillStyle = 'rgba(217,154,30,.08)'; x.fillRect(80, y - 46, W - 160, rowH); }
        hexa(x, cNom - 2, y - 11, 9); x.fillStyle = '#d99a1e'; x.fill();
        x.textAlign = 'left'; x.font = 'italic 700 32px ' + serif; x.fillStyle = '#2b1d0e';
        x.fillText(couper(x, p.nom, 600), cNom + 22, y);
        x.textAlign = 'right'; x.font = 'italic 700 30px ' + serif; x.fillStyle = '#3a2614';
        x.fillText(argent(p.prix), cBreche, y);
        x.fillText(argent(p.prixHors || p.prix), cHors, y);
      });
      if (!lot.length) { x.textAlign = 'center'; x.font = 'italic 500 28px ' + serif; x.fillStyle = '#7a6347'; x.fillText('Aucun produit à la carte pour le moment.', W / 2, y0 + 100); }
      // Pied de page
      var py = H - 180;
      x.fillStyle = '#d99a1e'; x.fillRect(80, py, W - 160, 2);
      x.textAlign = 'center'; x.font = 'italic 500 28px ' + serif; x.fillStyle = '#3a2614';
      x.fillText('Au plaisir de vous servir.', W / 2, py + 52);
      x.font = 'italic 500 22px ' + serif; x.fillStyle = '#7a6347';
      x.fillText('Prix en ' + e.devise + ' · carte du ' + dateFr(e.aujourdhui), W / 2, py + 92);
      for (var k = 0; k < 5; k++) { hexa(x, W / 2 - 80 + k * 40, py + 130, 12); x.fillStyle = k === 2 ? '#d99a1e' : 'rgba(217,154,30,.45)'; x.fill(); }
      pages.push(cv.toDataURL('image/jpeg', 0.92));
    }
    return pages;
  }
  function exporterCartePdf() {
    toast('Préparation de la carte…');
    var polices = document.fonts ? Promise.all([
      document.fonts.load('italic 500 20px "STIX Two Text"'), document.fonts.load('italic 700 20px "STIX Two Text"')
    ]).catch(function () {}) : Promise.resolve();
    Promise.all([polices, chargerImage('blason')]).then(function (res) {
      var pages = dessinerCarte(produitsCarte(), res[1]);
      var pdf = pdfDepuisJpegs(pages, 1240, 1754);
      var nom = 'Carte-' + String((S.etat || S.carte).app).replace(/[^A-Za-z0-9À-ÿ]+/g, '-').replace(/^-|-$/g, '') + '.pdf';
      var d = $('#modale');
      d.classList.add('large');
      modale('Carte des produits', [
        { type: 'brut', value: '<img class="apercu-doc" src="' + pages[0] + '" alt="">' },
        { type: 'info', value: pages.length + ' page' + (pages.length > 1 ? 's' : '') + ' · format A4' },
        { type: 'brut', value: '<a class="btn primaire" style="text-align:center;text-decoration:none" href="' + pdf + '" download="' + esc(nom) + '">Télécharger le PDF</a>' }
      ], function (v, fin) { fin({ ok: true }); });
      $('#modale-ok').textContent = 'Fermer';
      $('#modale-annuler').classList.add('cache');
      d.addEventListener('close', function rz() {
        d.classList.remove('large'); $('#modale-ok').textContent = 'Enregistrer'; $('#modale-annuler').classList.remove('cache');
        d.removeEventListener('close', rz);
      });
    }).catch(function (err) { toast('Impossible de créer la carte : ' + (err && err.message || err), true); });
  }

  /* ---------- Commandes : lignes de produits ---------- */
  function ligneCommandeHtml() {
    var produits = S.etat.catalogue.filter(function (p) { return p.actif; });
    return '<div class="ligne-cmd">' +
      '<select data-l="produit" required>' + opts(produits.map(function (p) { return { id: p.id, label: libPrix(p) }; }), '', 'Choisir un produit…') + '</select>' +
      '<input data-l="quantite" type="number" step="any" min="0" placeholder="Qté" required>' +
      '<input data-l="prix" type="number" step="any" min="0" placeholder="Auto">' +
      '<button type="button" class="btn petit danger" data-act="cmd-ligne-moins" title="Retirer ce produit">✕</button></div>';
  }
  function lireLignesCommande() {
    return Array.prototype.map.call(document.querySelectorAll('#lignes-cmd .ligne-cmd'), function (l) {
      return {
        produitId: l.querySelector('[data-l=produit]').value,
        quantite: l.querySelector('[data-l=quantite]').value,
        prix: l.querySelector('[data-l=prix]').value
      };
    });
  }
  function majTotalCommande() {
    var t = 0, zc = document.querySelector('#f-commande [name=zone]'), z = zc ? zc.value : '';
    lireLignesCommande().forEach(function (l) {
      var p = trouver(S.etat.catalogue, l.produitId);
      var q = Number(String(l.quantite).replace(',', '.')) || 0;
      var x = String(l.prix).trim() === '' ? (p ? prixZone(p, z) * q : 0) : Number(String(l.prix).replace(',', '.')) || 0;
      t += x;
    });
    var el = $('#total-cmd'); if (el) el.textContent = argent(Math.round(t * 100) / 100);
  }
  function ajouterJours(iso, n) {
    var d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n);
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  /**
   * Estime quand chaque commande en attente sera prête, dans l'ordre d'arrivée :
   * le stock actuel sert d'abord les plus anciennes, puis la production journalière comble le manque.
   * « extra » : lignes d'une commande en cours de saisie, placée après toutes les autres.
   */
  function planLivraisons(enCours, extra) {
    var cat = S.etat.catalogue, dispo = {}, besoin = {}, auj = S.etat.aujourdhui;
    // La réserve n'est jamais promise : si le stock est sous la réserve, la production la reconstitue d'abord.
    cat.forEach(function (p) { dispo[p.id] = Math.max(0, Number(p.stock) || 0) - (Number(p.reserve) || 0); });
    function estimer(lignes) {
      var jours = 0, bloque = [], utile = false;
      (lignes || []).forEach(function (l) {
        var p = trouver(cat, l.produitId), q = Number(String(l.quantite).replace(',', '.')) || 0;
        if (!p || q <= 0) return;
        utile = true;
        besoin[p.id] = (besoin[p.id] || 0) + q;
        var manque = besoin[p.id] - dispo[p.id];
        if (manque <= 0) return;
        if (!(p.prodJour > 0)) { if (bloque.indexOf(p.nom) < 0) bloque.push(p.nom); return; }
        jours = Math.max(jours, Math.ceil(manque / p.prodJour - 1e-9));
      });
      return { jours: jours, date: ajouterJours(auj, jours), bloque: bloque, utile: utile };
    }
    var res = {};
    enCours.forEach(function (c) { res[c.id] = estimer(c.lignes); });
    if (extra) res._nouvelle = estimer(extra);
    return res;
  }
  function celluleEstimation(est) {
    if (est.bloque.length) return '<span class="badge retard">Stock insuffisant</span><div class="note">sans production : ' + esc(est.bloque.join(', ')) + '</div>';
    return '<strong>' + dateFr(est.date) + '</strong> ' + (est.jours === 0 ? '<span class="badge jour">En stock</span>' : '<span class="note">(dans ' + est.jours + ' j)</span>');
  }
  function majEstimationCommande() {
    var f = $('#f-commande'), el = $('#estim-cmd');
    if (!f || !el) return;
    var enCours = S.etat.commandes.filter(function (c) { return c.statut === 'En attente'; });
    var est = planLivraisons(enCours, lireLignesCommande())._nouvelle;
    if (!est.utile) { el.innerHTML = 'La date « À livrer pour » se remplit seule d\'après le stock (hors réserve) et la production ; tu peux la changer.'; return; }
    if (est.bloque.length) {
      el.innerHTML = '<span class="neg">Stock insuffisant pour ' + esc(est.bloque.join(', ')) + ', et aucune production journalière n\'est renseignée : choisis la date à la main.</span>';
      return;
    }
    var champ = f.querySelector('[name=livrerPour]');
    if (champ.getAttribute('data-manuel') !== '1') champ.value = est.date;
    el.innerHTML = 'Estimation : prête le <strong>' + dateFr(est.date) + '</strong>' +
      (est.jours === 0 ? ' (tout est en stock, après les commandes déjà en attente).' : ' (dans ' + est.jours + ' jour(s), en passant après les ' + enCours.length + ' commande(s) en attente).') +
      (champ.getAttribute('data-manuel') === '1' ? ' <button type="button" class="btn petit" data-act="cmd-date-auto">Reprendre l\'estimation</button>' : '');
  }
  function majCommande() { majTotalCommande(); majEstimationCommande(); }
  function vueControleVente() {
    var e = S.etat, edit = a('stock.definir');
    var suivis = e.catalogue.filter(function (p) { return p.ctrlVente && p.maxVente; });
    var h = '<div class="carte"><h3>Contrôle de la quantité vendue</h3>' +
      '<p class="note" style="margin-bottom:10px">Au-delà du maximum, la vente affiche « ⚠ Attention : maximum de vente dépassé ». Ça ne concerne que la vente en cours (un maximum par client) et ça n\'empêche pas la vente.</p>';
    if (edit) {
      h += '<form id="f-ctrl-vente" class="form-ligne" style="margin-bottom:12px">' +
        '<label>Produit<select name="id" required>' + opts(e.catalogue.map(function (p) { return { id: p.id, label: p.nom }; }), '', 'Choisir…') + '</select></label>' +
        '<label style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" name="ctrlVente" style="width:auto"> Contrôler la quantité vendue</label>' +
        '<label>Maximum par vente<input name="maxVente" type="number" step="any" min="0" placeholder="Ex. : 10"></label>' +
        '<button class="btn primaire">Enregistrer</button></form>';
    }
    h += tableau(['Produit', '#Maximum par vente'].concat(edit ? ['#'] : []), suivis.map(function (p) {
      return '<tr><td>' + esc(p.nom) + '</td><td class="num"><strong>' + qte(p.maxVente) + '</strong></td>' +
        (edit ? '<td class="num"><button class="btn petit" data-act="ctrl-vente-off" data-id="' + p.id + '">Retirer le contrôle</button></td>' : '') + '</tr>';
    }), 'Aucun produit sous contrôle pour le moment.') + '</div>';
    return h;
  }
  function vueProduction() {
    var e = S.etat, edit = a('stock.definir');
    var produits = e.catalogue.filter(function (p) { return p.actif && (edit || p.prodJour > 0 || p.reserve > 0); });
    var champ = function (attr, v, id) { return '<input type="number" min="0" step="any" value="' + esc(v || 0) + '" ' + attr + '="' + id + '" style="width:100px">'; };
    var lignes = produits.map(function (p) {
      var libre = Math.max(0, Number(p.stock) || 0) - (p.reserve || 0);
      return '<tr><td>' + esc(p.nom) + '</td><td class="num">' + qte(p.stock) + '</td>' +
        '<td class="num">' + (edit ? champ('data-reserve', p.reserve, p.id) : qte(p.reserve)) + '</td>' +
        '<td class="num ' + (libre < 0 ? 'neg' : '') + '">' + qte(libre) + '</td>' +
        '<td class="num">' + (edit ? champ('data-prodjour', p.prodJour, p.id) : qte(p.prodJour)) + '</td>' +
        (edit ? '<td class="num"><button class="btn petit" data-act="prod-jour" data-id="' + p.id + '">Enregistrer</button></td>' : '') + '</tr>';
    });
    var ent = ['Produit', '#En stock', '#Réserve', '#Libre pour commandes', '#Production / jour'];
    if (edit) ent.push('#');
    return '<div class="carte"><h3>Production et réserve</h3><p class="note" style="margin-bottom:10px">La réserve reste toujours dans le stock : elle n\'est jamais promise aux commandes. La production journalière sert à estimer les dates de livraison (elle reconstitue d\'abord la réserve si le stock est en dessous).' +
      (edit ? ' Mets 0 pour un produit sans réserve ou qui n\'est pas produit.' : ' Modifiable par l\'Intendant.') + '</p>' +
      tableau(ent, lignes, 'Aucune production ni réserve renseignée.') + '</div>';
  }
  function detailLignes(c) {
    return (c.lignes || []).map(function (l) { return qte(l.quantite) + ' × ' + esc(l.produit); }).join('<br>');
  }

  /* ---------- Devis et factures (image .jpeg) ---------- */
  function hexa(ctx, cx, cy, r) {
    ctx.beginPath();
    for (var i = 0; i < 6; i++) {
      var a = Math.PI / 180 * (60 * i - 90);
      ctx[i ? 'lineTo' : 'moveTo'](cx + r * Math.cos(a), cy + r * Math.sin(a));
    }
    ctx.closePath();
  }
  function couper(ctx, texte, largeur) {
    texte = String(texte || '');
    if (ctx.measureText(texte).width <= largeur) return texte;
    while (texte.length > 1 && ctx.measureText(texte + '…').width > largeur) texte = texte.slice(0, -1);
    return texte + '…';
  }
  function dessinerDocument(type, c, sceauImg, blasonImg) {
    var e = S.etat, facture = type === 'facture';
    var lignes = c.lignes || [], rowH = 60;
    var W = 1240, H = Math.max(1100, 1080 + lignes.length * rowH);
    var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    var x = cv.getContext('2d');
    var serif = '"STIX Two Text", "Times New Roman", serif', sans = serif;
    function texte(t, px, py, police, couleur, align) {
      x.font = /italic/.test(police) ? police : 'italic ' + police; x.fillStyle = couleur; x.textAlign = align || 'left'; x.fillText(t, px, py);
    }
    // Fond parchemin et alvéoles
    var g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#fdf7e8'); g.addColorStop(1, '#f6e8c6');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.strokeStyle = 'rgba(201,154,58,.10)'; x.lineWidth = 1.5;
    for (var hy = 0; hy < H + 60; hy += 84) for (var hx = 0; hx < W + 60; hx += 97) {
      hexa(x, hx + ((hy / 84) % 2 ? 48 : 0), hy, 48); x.stroke();
    }
    // Cadre
    x.strokeStyle = '#d99a1e'; x.lineWidth = 4; x.strokeRect(28, 28, W - 56, H - 56);
    x.strokeStyle = 'rgba(168,108,12,.5)'; x.lineWidth = 1.5; x.strokeRect(42, 42, W - 84, H - 84);
    // Bandeau
    var b = x.createLinearGradient(0, 42, 0, 272); b.addColorStop(0, '#3a2614'); b.addColorStop(1, '#24170b');
    x.fillStyle = b; x.fillRect(42, 42, W - 84, 230);
    x.fillStyle = '#d99a1e'; x.fillRect(42, 272, W - 84, 6);
    // Blason : image enregistrée, ou alvéole dorée par défaut
    if (blasonImg) {
      var bz = 190, br = Math.min(bz / blasonImg.width, bz / blasonImg.height);
      var bw = blasonImg.width * br, bh = blasonImg.height * br;
      x.save(); x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 12;
      x.drawImage(blasonImg, 150 - bw / 2, 157 - bh / 2, bw, bh);
      x.restore();
    } else {
    hexa(x, 150, 157, 78); x.fillStyle = '#2b1d0e'; x.fill(); x.strokeStyle = '#d99a1e'; x.lineWidth = 5; x.stroke();
    var m = x.createLinearGradient(0, 100, 0, 215); m.addColorStop(0, '#f7d377'); m.addColorStop(.6, '#d99a1e'); m.addColorStop(1, '#a86c0c');
    hexa(x, 150, 157, 56); x.fillStyle = m; x.fill();
    x.beginPath(); x.moveTo(150, 120); x.bezierCurveTo(165, 142, 175, 156, 175, 168); x.arc(150, 168, 25, 0, Math.PI); x.bezierCurveTo(125, 156, 135, 142, 150, 120);
    x.fillStyle = 'rgba(255,246,216,.9)'; x.fill();
    }
    texte(S.etat.app, 258, 150, '700 52px ' + serif, '#f3e3bf');
    if ('letterSpacing' in x) x.letterSpacing = '6px';
    texte('DOMAINE APICOLE · BORDECIEL', 260, 198, '500 22px ' + serif, '#f3c75a');
    if ('letterSpacing' in x) x.letterSpacing = '0px';
    texte(facture ? 'FACTURE' : 'DEVIS', W - 84, 150, '700 64px ' + serif, '#f3c75a', 'right');
    texte('N° ' + (facture ? 'F-' : 'D-') + c.id, W - 84, 198, '500 24px ' + serif, '#e9d4a6', 'right');
    // Informations
    function info(lib, val, px, py) {
      texte(lib.toUpperCase(), px, py, '700 19px ' + sans, '#a86c0c');
      x.font = 'italic 700 32px ' + sans;
      texte(couper(x, val || '—', 470), px, py + 40, '700 32px ' + sans, '#2b1d0e');
    }
    info('Client', c.client, 90, 350);
    if (ZONES_LIB[c.zone]) info('Tarif', ZONES_LIB[c.zone], 950, 350);
    info('Lieu de vie / de travail', c.lieu, 90, 450);
    info(facture ? 'Date de facture' : 'Date du devis', dateFr(facture ? (c.livreLe || e.aujourdhui) : e.aujourdhui), 700, 350);
    info('Commandé le', dateFr(c.date), 700, 450);
    info(facture ? 'Livré le' : 'À livrer pour', dateFr(facture ? (c.livreLe || c.livrerPour) : c.livrerPour), 950, 450);
    // Tableau
    var y = 600;
    texte('PRODUIT', 90, y, '700 21px ' + serif, '#a86c0c');
    texte('QTÉ', 720, y, '700 21px ' + serif, '#a86c0c', 'right');
    texte('PRIX UNIT.', 930, y, '700 21px ' + serif, '#a86c0c', 'right');
    texte('TOTAL', 1150, y, '700 21px ' + serif, '#a86c0c', 'right');
    x.fillStyle = '#d99a1e'; x.fillRect(80, y + 16, W - 160, 3);
    y += 22;
    lignes.forEach(function (l, i) {
      if (i % 2) { x.fillStyle = 'rgba(243,199,90,.16)'; x.fillRect(80, y, W - 160, rowH); }
      var bas = y + rowH / 2 + 10;
      x.font = 'italic 500 28px ' + sans;
      texte(couper(x, l.produit, 560), 90, bas, '500 28px ' + sans, '#2b1d0e');
      texte(qte(l.quantite), 720, bas, '500 28px ' + sans, '#2b1d0e', 'right');
      texte(argent(l.quantite ? l.prix / l.quantite : 0), 930, bas, '500 28px ' + sans, '#7a6347', 'right');
      texte(argent(l.prix), 1150, bas, '700 28px ' + sans, '#2b1d0e', 'right');
      x.fillStyle = 'rgba(227,209,168,.9)'; x.fillRect(80, y + rowH - 1, W - 160, 1);
      y += rowH;
    });
    // Total
    y += 34;
    var t = x.createLinearGradient(0, y, 0, y + 96); t.addColorStop(0, '#f7d377'); t.addColorStop(1, '#d99a1e');
    x.fillStyle = t; x.fillRect(700, y, 460, 96);
    x.strokeStyle = '#a86c0c'; x.lineWidth = 2; x.strokeRect(700, y, 460, 96);
    texte('TOTAL', 730, y + 60, '700 28px ' + serif, '#24170b');
    var taille = 44;
    do { x.font = 'italic 700 ' + taille + 'px ' + serif; taille -= 2; } while (taille > 20 && x.measureText(argent(c.prix)).width > 265);
    texte(argent(c.prix), 1130, y + 64, x.font, '#24170b', 'right');
    // Sceau (s'il a été enregistré) ou tampon par défaut
    if (sceauImg) {
      var sw = 210, sh = sw * sceauImg.height / sceauImg.width;
      x.save(); x.translate(195, y + 82); x.rotate(-0.08);
      x.shadowColor = 'rgba(60,20,0,.25)'; x.shadowBlur = 10; x.shadowOffsetY = 4;
      x.drawImage(sceauImg, -sw / 2, -sh / 2, sw, sh);
      x.restore();
      if (facture) {
        texte('Acquitté le ' + dateFr(c.livreLe || e.aujourdhui), 330, y + 44, '700 26px ' + serif, '#8a2a16');
        texte('Paiement reçu à la livraison.', 330, y + 80, 'italic 500 24px ' + sans, '#7a6347');
      } else {
        texte('Valable jusqu\'au ' + dateFr(c.livrerPour) + '.', 330, y + 44, 'italic 500 24px ' + sans, '#7a6347');
        texte('Paiement à la livraison.', 330, y + 80, 'italic 500 24px ' + sans, '#7a6347');
      }
    } else if (facture) {
      x.save(); x.translate(300, y + 60); x.rotate(-0.18);
      x.strokeStyle = 'rgba(163,54,31,.8)'; x.lineWidth = 6;
      x.beginPath(); x.arc(0, 0, 92, 0, Math.PI * 2); x.stroke();
      x.lineWidth = 2; x.beginPath(); x.arc(0, 0, 78, 0, Math.PI * 2); x.stroke();
      texte('ACQUITTÉ', 0, 10, '700 32px ' + serif, 'rgba(163,54,31,.85)', 'center');
      texte(dateFr(c.livreLe || e.aujourdhui), 0, 46, '700 20px ' + sans, 'rgba(163,54,31,.85)', 'center');
      x.restore();
    } else {
      texte('Devis valable jusqu\'au ' + dateFr(c.livrerPour) + '.', 90, y + 40, 'italic 500 24px ' + sans, '#7a6347');
      texte('Le paiement se fait à la livraison.', 90, y + 76, 'italic 500 24px ' + sans, '#7a6347');
    }
    // Pied de page
    var py = H - 180;
    x.fillStyle = '#d99a1e'; x.fillRect(80, py, W - 160, 2);
    texte((facture ? 'Merci de votre confiance.' : 'Au plaisir de vous servir.'), W / 2, py + 52, 'italic 500 28px ' + sans, '#3a2614', 'center');
    texte(e.moi.nom === e.moi.roleLabel ? 'Établi par le ' + e.moi.roleLabel + ' — ' + S.etat.app : 'Établi par ' + e.moi.nom + ' · ' + e.moi.roleLabel + ' — ' + S.etat.app, W / 2, py + 92, '500 22px ' + sans, '#7a6347', 'center');
    for (var k = 0; k < 5; k++) { hexa(x, W / 2 - 80 + k * 40, py + 130, 12); x.fillStyle = k === 2 ? '#d99a1e' : 'rgba(217,154,30,.45)'; x.fill(); }
    return cv.toDataURL('image/jpeg', 0.92);
  }
  /* ---------- Images des documents (sceau, blason) : chargement et préparation ---------- */
  var IMAGES = {};
  function chargerImage(nom) {
    if (!S.etat && nom !== 'blason') return Promise.resolve(null);
    var v = (S.etat || S.carte || {})[nom + 'Version'] || '';
    if (!v) return Promise.resolve(null);
    if (IMAGES[nom] && IMAGES[nom].version === v) return Promise.resolve(IMAGES[nom].img);
    return new Promise(function (ok) {
      google.script.run.withSuccessHandler(function (r) {
        if (!r || !r.ok || !r.image) return ok(null);
        var im = new Image();
        im.onload = function () { IMAGES[nom] = { version: v, img: im }; ok(im); };
        im.onerror = function () { ok(null); };
        im.src = r.image;
      }).withFailureHandler(function () { ok(null); })[S.etat ? 'imageDoc' : 'blasonPublic'](S.jeton, nom);
    });
  }
  function chargerSceau() { return chargerImage('sceau'); }
  /**
   * Prépare l'image choisie : si elle a déjà un fond transparent, on le garde ;
   * sinon on retire le fond blanc. Puis on recadre et on réduit.
   */
  function preparerImage(fichier, largeurMax) {
    return new Promise(function (ok, ko) {
      var lecteur = new FileReader();
      lecteur.onerror = function () { ko(new Error('Lecture du fichier impossible.')); };
      lecteur.onload = function () {
        var im = new Image();
        im.onerror = function () { ko(new Error('Ce fichier n\'est pas une image lisible.')); };
        im.onload = function () {
          var cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height;
          var x = cv.getContext('2d'); x.drawImage(im, 0, 0);
          var d = x.getImageData(0, 0, cv.width, cv.height), p = d.data, i;
          var transparente = false;
          for (i = 3; i < p.length; i += 4) { if (p[i] < 250) { transparente = true; break; } }
          var minX = cv.width, minY = cv.height, maxX = -1, maxY = -1;
          for (i = 0; i < p.length; i += 4) {
            if (!transparente) {
              var ecart = 255 - Math.min(p[i], p[i + 1], p[i + 2]);
              p[i + 3] = Math.min(p[i + 3], Math.max(0, Math.min(1, (ecart - 18) / 60)) * 255);
            }
            if (p[i + 3] > 20) {
              var k = i / 4, px = k % cv.width, py = Math.floor(k / cv.width);
              if (px < minX) minX = px; if (px > maxX) maxX = px; if (py < minY) minY = py; if (py > maxY) maxY = py;
            }
          }
          if (maxX < 0) return ko(new Error('L\'image semble vide.'));
          x.putImageData(d, 0, 0);
          var w = maxX - minX + 1, h = maxY - minY + 1, larg = Math.min(largeurMax, w);
          var out = document.createElement('canvas'); out.width = larg; out.height = Math.round(h * larg / w);
          var ox = out.getContext('2d'); ox.imageSmoothingQuality = 'high';
          ox.drawImage(cv, minX, minY, w, h, 0, 0, out.width, out.height);
          var url = out.toDataURL('image/webp', 0.9);
          if (url.indexOf('data:image/webp') !== 0) url = out.toDataURL('image/png');
          ok(url);
        };
        im.src = lecteur.result;
      };
      lecteur.readAsDataURL(fichier);
    });
  }
  function carteImagesDocuments() {
    var e = S.etat;
    var bloc = function (nom, titre, explication, vide) {
      var v = e[nom + 'Version'];
      return '<div class="sceau-reglage" style="margin-bottom:14px">' +
        '<div class="sceau-apercu' + (nom === 'blason' ? ' sombre' : '') + '" id="apercu-' + nom + '">' + (v ? '<span class="note">Chargement…</span>' : '<span class="note">' + vide + '</span>') + '</div>' +
        '<div><h3 style="margin-bottom:6px">' + titre + '</h3><p class="note" style="margin-bottom:10px">' + explication + '</p>' +
        '<label class="btn" style="display:inline-block;text-transform:none;letter-spacing:0;font-size:1rem;color:var(--cire)">Choisir une image…' +
        '<input type="file" data-image-fichier="' + nom + '" accept="image/*" style="display:none"></label> ' +
        (v ? '<button class="btn danger" data-act="image-retirer" data-nom="' + nom + '">Retirer</button>' : '') + '</div></div>';
    };
    return '<div class="carte"><h2>Nom de l\'appli</h2>' +
      '<form id="f-app-nom" class="form-ligne" style="max-width:520px"><label>Nom affiché en haut à gauche' +
      '<input name="nom" maxlength="60" value="' + esc(e.app) + '" required></label>' +
      '<button class="btn">Enregistrer</button></form>' +
      '<p class="note">Utilisé aussi sur l\'écran de connexion, l\'onglet du navigateur, les documents PDF et les messages Discord.</p></div>' +
      '<div class="carte"><h2>Images des devis et factures</h2>' +
      bloc('blason', 'Blason (en haut à gauche)', 'Remplace l\'alvéole dorée du bandeau. Un fond transparent est conservé tel quel.', 'Alvéole par défaut') +
      bloc('sceau', 'Sceau (en bas)', 'Apposé à côté du total. Un fond blanc est retiré automatiquement.', 'Tampon par défaut') +
      '</div>' + (e.contratModele ? '<div class="carte"><h2>Modèle des contrats</h2>' +
        '<form id="f-contrat-modele"><p class="note" style="margin-bottom:8px">Chaque contrat est signé du nom de la personne qui l\'a établi.</p>' +
        '<label>Clauses générales (en petit, sous les engagements)<textarea name="clauses" rows="7">' + esc(e.contratModele.clauses) + '</textarea></label>' +
        '<button class="btn primaire">Enregistrer le modèle</button></form>' +
        '</div>' : '');
  }

  /** Image .jpeg (data URL) d'un devis ou d'une facture, une fois polices et sceau chargés. */
  function imageDocument(type, c) {
    var polices = document.fonts ? Promise.all([
      document.fonts.load('italic 400 20px "STIX Two Text"'), document.fonts.load('italic 500 20px "STIX Two Text"'),
      document.fonts.load('italic 700 20px "STIX Two Text"')
    ]).catch(function () {}) : Promise.resolve();
    return Promise.all([polices, chargerImage('sceau'), chargerImage('blason')]).then(function (res) { return dessinerDocument(type, c, res[1], res[2]); });
  }
  /** Après l'enregistrement d'une commande : envoie son devis en image sur Discord. */
  function envoyerDevisDiscord(id) {
    var c = trouver(S.etat.commandes, id);
    var envoyer = function (image) { appeler('commande.devisDiscord', { id: id, image: image || '' }); };
    if (!c) return envoyer('');
    imageDocument('devis', c).then(envoyer, function () { envoyer(''); });
  }

  function genererDocument(type, c) {
    imageDocument(type, c).then(function (url) {
      var nom = (type === 'facture' ? 'Facture' : 'Devis') + '-' + c.id + '-' + String(c.client).replace(/[^\wÀ-ſ-]+/g, '_') + '.jpg';
      var d = $('#modale');
      d.classList.add('large');
      modale((type === 'facture' ? 'Facture' : 'Devis') + ' — ' + c.client, [
        { type: 'brut', value: '<img class="apercu-doc" src="' + url + '" alt="">' },
        { type: 'brut', value: '<a class="btn primaire" style="text-align:center;text-decoration:none" href="' + url + '" download="' + esc(nom) + '">Télécharger le .jpeg</a>' },
        { type: 'info', value: 'Si le téléchargement ne démarre pas : clic droit (ou appui long) sur l\'image, puis « Enregistrer l\'image ».' }
      ], function (v, fin) { fin({ ok: true }); });
      $('#modale-ok').textContent = 'Fermer';
      $('#modale-annuler').classList.add('cache');
      d.addEventListener('close', function rz() {
        d.classList.remove('large'); $('#modale-ok').textContent = 'Enregistrer'; $('#modale-annuler').classList.remove('cache');
        d.removeEventListener('close', rz);
      });
    });
  }

  /** Un non-Thane ne peut ni toucher au Thane ni à son propre compte. */
  function protege(c) {
    var m = S.etat.moi.role;
    if (m === 'proprio') return false;
    if (m === 'thane') return c.role === 'proprio';
    return c.role === 'thane' || c.role === 'proprio' || c.identifiant === S.etat.moi.identifiant;
  }
  function rolesPermis() {
    var m = S.etat.moi.role;
    return S.etat.roles.filter(function (r) { return m === 'proprio' || (r.id !== 'proprio' && (m === 'thane' || r.id !== 'thane')); });
  }

  /* ---------- Salariés ---------- */
  function vueComptes() {
    var e = S.etat;
    var labels = {}; e.roles.forEach(function (r) { labels[r.id] = r.label; });
    var lignes = e.comptes.map(function (c) {
      return '<tr class="' + (c.actif ? '' : 'inactif') + '"><td>' + esc(c.identifiant) + '</td><td>' + esc(c.nom) + '</td><td>' + esc(labels[c.role] || c.role) + '</td><td>' + (c.actif ? 'Actif' : 'Désactivé') + '</td>' +
        '<td class="num">' + (protege(c) ? '<span class="note">' + (c.identifiant === e.moi.identifiant ? 'Ton compte' : 'Protégé') + '</span>'
          : '<span class="groupe-btn" style="justify-content:flex-end"><button class="btn petit" data-act="compte-modif" data-id="' + c.id + '">Modifier</button>' +
          '<button class="btn petit" data-act="compte-code" data-id="' + c.id + '">Nouveau code</button>' +
          (c.identifiant === e.moi.identifiant ? '' : '<button class="btn petit danger" data-act="compte-suppr" data-id="' + c.id + '">Supprimer</button>') + '</span>') + '</td></tr>';
    });
    return '<div class="carte"><h2>Comptes de connexion</h2><p class="note" style="margin-bottom:10px">Un compte sert à se connecter à l\'appli et à déclarer sa récolte. Pour un salarié, crée plutôt son compte avec « Nouveau salarié » ci-dessus : sa fiche de salaire y est reliée d\'office.</p>' +
      '<details class="ajout-compte"><summary class="btn">+ Créer un compte seul (sans salaire)</summary><form id="f-compte" class="form-ligne" style="margin-top:10px">' +
      '<label>Identifiant<input name="identifiant" required autocomplete="off"></label>' +
      '<label>Nom affiché<input name="nom" required></label>' +
      '<label>Rôle<select name="role">' + opts(rolesPermis(), 'vendeur') + '</select></label>' +
      '<label>Mot de passe<input name="mdp" type="password" required autocomplete="new-password"></label>' +
      '<button class="btn primaire">Créer</button></form></details>' +
      tableau(['Identifiant', 'Nom', 'Rôle', 'Statut', '#'], lignes) +
      '<p class="note" style="margin-top:10px"><strong>Thane</strong> : tout · <strong>Intendant</strong> : accueil avec chiffres, stock, ventes, dépenses, salariés, historique, et gère les comptes (sauf celui du Thane) · <strong>Vendeur</strong> : catalogue (sans chiffres), stock, ventes et commandes.</p></div>';
  }

  /** Une ligne par personne : son compte de connexion et sa fiche de salaire ensemble. */
  function vueMembres() {
    var e = S.etat, labels = {}; e.roles.forEach(function (r) { labels[r.id] = r.label; });
    var TARIFS = [{ id: '0', label: 'Non' }].concat((e.tarifsCitoyennete || [30, 60]).map(function (t) { return { id: String(t), label: t + ' ' + e.devise }; }));
    var rayons = (e.salaires && e.salaires.rayonsParCompte) || {};
    var lignes = e.comptes.map(function (c) { return { c: c, x: e.effectifs.filter(function (f) { return f.compteId === c.id; })[0] }; })
      .concat(e.effectifs.filter(function (f) { return !f.compteId || !e.comptes.some(function (c) { return c.id === f.compteId; }); }).map(function (f) { return { c: null, x: f }; }));
    var salarie = function (l) { return l.x && l.x.actif; };
    lignes.sort(function (p, q) { return (salarie(q) - salarie(p)) || ((p.c && !p.c.actif) - (q.c && !q.c.actif)) || (p.c || p.x).nom.localeCompare((q.c || q.x).nom, 'fr'); });
    var alertes = 0;
    var html = lignes.map(function (l) {
      var c = l.c, x = l.x, sal = salarie(l), r = c ? (rayons[c.id] || 0) : 0, alerte = c && c.actif && !sal && r > 0;
      if (alerte) alertes++;
      var qui = '<strong>' + esc((c || x).nom) + '</strong>' + (c ? '<br><span class="note">' + esc(c.identifiant) + ' · ' + esc(labels[c.role] || c.role) + (c.actif ? '' : ' · <span class="neg">compte désactivé</span>') + '</span>' : '<br><span class="neg note">sans compte : ne peut pas déclarer sa récolte</span>') +
        (alerte ? '<br><span class="badge alerte-membre">⚠ ' + qte(r) + ' rayons déclarés cette semaine sans être salarié</span>' : '');
      var salaire = sal ? argent(x.salaire) + '<br><span class="note">' + esc(x.poste || '') + '</span>' : '<span class="note">' + (x ? 'Fiche inactive' : 'Pas salarié') + '</span>';
      var prime = sal ? '<label class="interrupteur"><input type="checkbox" data-prime="' + x.id + '"' + (x.avecPrime ? ' checked' : '') + '><span>' + (x.avecPrime ? 'Oui' : 'Non') + '</span></label>' : '';
      var citoy = sal ? '<select class="citoy" data-citoy="' + x.id + '" aria-label="Citoyenneté de ' + esc(x.nom) + '">' + opts(TARIFS, String(x.citoyennete || 0)) + '</select>' : '';
      var btns = [];
      if (sal) btns.push('<button class="btn petit" data-act="eff-modif" data-id="' + x.id + '">Salaire</button>');
      else if (c) btns.push('<button class="btn petit primaire" data-act="membre-salarier" data-id="' + c.id + '">Rendre salarié</button>');
      else if (x) btns.push('<button class="btn petit" data-act="eff-modif" data-id="' + x.id + '">Salaire</button>');
      if (c && !protege(c)) {
        btns.push('<button class="btn petit" data-act="compte-modif" data-id="' + c.id + '">Compte</button>', '<button class="btn petit" data-act="compte-code" data-id="' + c.id + '">Nouveau code</button>');
        if (c.identifiant !== e.moi.identifiant) btns.push('<button class="btn petit danger" data-act="compte-suppr" data-id="' + c.id + '">Supprimer le compte</button>');
      } else if (c) btns.push('<span class="note">' + (c.identifiant === e.moi.identifiant ? 'Ton compte' : 'Protégé') + '</span>');
      if (x) btns.push('<button class="btn petit danger" data-act="eff-suppr" data-id="' + x.id + '">Retirer la fiche de salaire</button>');
      return '<tr class="' + ((c && !c.actif) || (!sal && !c) ? 'inactif' : '') + (alerte ? ' a-verifier' : '') + '"><td>' + qui + '</td><td class="num">' + salaire + '</td><td>' + prime + '</td><td>' + citoy + '</td><td class="num"><span class="groupe-btn" style="justify-content:flex-end;flex-wrap:wrap">' + btns.join('') + '</span></td></tr>';
    });
    var h = '<div class="carte"><div class="titre-ligne"><h2>Membres</h2><span class="note">' + lignes.filter(salarie).length + ' salariés · ' + e.comptes.filter(function (c) { return c.actif; }).length + ' comptes actifs</span></div>' +
      (alertes ? '<p class="alerte-ligne">⚠ ' + alertes + ' membre' + (alertes > 1 ? 's déclarent' : ' déclare') + ' des récoltes sans être salarié : ces rayons ne comptent dans aucun salaire. Clique « Rendre salarié » si c\'est un oubli.</p>' : '') +
      '<details class="ajout-salarie"' + (lignes.length ? '' : ' open') + '><summary class="btn primaire">+ Nouveau membre</summary><form id="f-membre" class="form-salarie">' +
      '<div class="form-ligne"><label>Nom<input name="nom" required></label><label>Identifiant de connexion<input name="identifiant" autocomplete="off" placeholder="ex. bjorn"></label>' +
      '<label>Rôle<select name="role">' + opts(rolesPermis(), 'vendeur') + '</select></label><label>Mot de passe<input name="mdp" type="password" autocomplete="new-password"></label></div>' +
      '<fieldset class="compte-salarie"><legend><label class="case-prime"><input type="checkbox" name="salarie" checked> Salarié</label></legend><div class="form-ligne champs-salaire">' +
      '<label>Poste<input name="poste" placeholder="Récolteur, Cuisinier…"></label><label>Salaire fixe / semaine (' + esc(e.devise) + ')<input name="salaire" type="number" step="any" min="0" placeholder="Ex. 100"></label>' +
      '<label>Citoyenneté<select name="citoyennete">' + opts(TARIFS, '0') + '</select></label><label class="case-prime"><input type="checkbox" name="prime" checked> Prime de récolte</label></div></fieldset>' +
      '<p class="note">Sans identifiant, le salarié n\'a pas de compte : il ne peut pas déclarer sa récolte et ne touche que son fixe.</p>' +
      '<button class="btn primaire">Ajouter le membre</button></form></details>';
    return h + tableau(['Membre', '#Salaire fixe', 'Prime de récolte', 'Citoyenneté', '#'], html, 'Aucun membre.') +
      '<p class="note" style="margin-top:8px"><strong>Thane</strong> : tout · <strong>Intendant</strong> : chiffres, stock, ventes, dépenses, salariés, historique, comptes (sauf celui du Thane) · <strong>Vendeur</strong> : catalogue, stock, ventes et commandes. La citoyenneté est ajoutée d\'office aux dépenses de chaque semaine.</p></div>';
  }

  /** Semaine affichée dans l'onglet Salariés : la semaine en cours ou une semaine clôturée. */
  function semaineSalaires() {
    var Sal = S.etat.salaires, liste = [Sal.courante].concat(Sal.passees || []);
    var w = liste.filter(function (x) { return x.debut === S.semSal; })[0] || Sal.courante;
    return { w: w, liste: liste, i: liste.indexOf(w), courante: w === Sal.courante };
  }

  function vueSalairesSemaine() {
    var e = S.etat, Sal = e.salaires, sw = semaineSalaires(), w = sw.w, liste = sw.liste, payer = a('depenses') && sw.courante;
    var plusVieille = liste[sw.i + 1], plusRecente = liste[sw.i - 1];
    var nav = '<div class="sem-nav"><button class="btn" data-act="sal-sem" data-v="' + (plusVieille ? plusVieille.debut : '') + '"' + (plusVieille ? '' : ' disabled') + ' title="Semaine précédente">◀</button>' +
      '<select data-semsal aria-label="Semaine">' + liste.map(function (x, i) { return '<option value="' + x.debut + '"' + (x === w ? ' selected' : '') + '>' + (i === 0 ? 'Semaine en cours (depuis le ' + dateFr(x.debut) + ')' : 'Semaine du ' + dateFr(x.debut) + ' au ' + dateFr(x.fin)) + '</option>'; }).join('') + '</select>' +
      '<button class="btn" data-act="sal-sem" data-v="' + (plusRecente ? plusRecente.debut : '') + '"' + (plusRecente ? '' : ' disabled') + ' title="Semaine suivante">▶</button></div>';
    var L = w.lignes || [], somme = function (k) { return L.reduce(function (t, x) { return t + (Number(x[k]) || 0); }, 0); };
    var du = somme('du'), paye = L.reduce(function (t, x) { return t + Math.min(x.paye, x.du); }, 0), reste = Math.max(0, du - paye);
    var h = '<div class="titre-ligne"><h2>Salaires</h2>' + nav + '</div>';
    if (sw.courante) {
      h += Sal.arret
        ? '<div class="carte bandeau-arret"><div><strong>⏸ Compte des salaires arrêté</strong> le ' + esc(Sal.arret.le) + ' par ' + esc(Sal.arret.par) + '. Les salaires ci-dessous ne bougent plus : les récoltes déclarées depuis comptent pour la semaine prochaine.</div>' +
          '<button class="btn" data-act="sal-reprendre">Reprendre le compte</button></div>'
        : '<div class="carte bandeau-arret ouvert"><div>Les salaires suivent les récoltes déclarées. Quand tu veux payer, arrête le compte : ce qui sera déclaré ensuite comptera pour la semaine prochaine.</div>' +
          '<button class="btn primaire" data-act="sal-arreter">⏹ Arrêter le compte des salaires</button></div>';
    } else {
      h += '<p class="note" style="margin:0 0 12px">Semaine clôturée. Un salaire resté impayé peut encore être réglé avec « Payer en retard » : il s\'ajoute aux dépenses de la semaine en cours.' + (w.estime ? ' Les montants sont <strong>estimés</strong> avec les salaires fixes d\'aujourd\'hui (cette semaine date d\'avant l\'onglet Salariés) ; « payé » vient des dépenses archivées.' : '') + '</p>';
    }
    h += '<div class="kpis"><div class="kpi vedette"><div class="lib">À verser</div><div class="val">' + argent(du) + '</div></div>' +
      '<div class="kpi"><div class="lib">Déjà payé</div><div class="val pos">' + argent(paye) + '</div></div>' +
      '<div class="kpi"><div class="lib">Reste à payer</div><div class="val' + (reste ? ' neg' : '') + '">' + argent(reste) + '</div></div>' +
      '<div class="kpi"><div class="lib">Rayons déclarés</div><div class="val">' + qte(somme('rayons')) + '</div></div></div>';
    var lignes = L.slice().sort(function (x, y) { return y.du - x.du || x.nom.localeCompare(y.nom, 'fr'); }).map(function (x) {
      var ok = x.paye >= x.du && x.du > 0, statut = ok ? '<span class="pos">✔ Payé</span>' : x.paye > 0 ? 'Partiel (' + argent(x.paye) + ')' : x.du > 0 ? '<span class="note">À payer</span>' : '<span class="note">—</span>';
      if (!sw.courante && !w.estime && a('depenses') && !ok && x.du > 0 && x.id) statut += ' <button class="btn petit primaire" data-act="sal-retard" data-id="' + x.id + '">Payer en retard</button>';
      if (payer) {
        if (!ok && x.du > 0) statut += ' <button class="btn petit primaire" data-act="eff-payer" data-id="' + x.employeId + '">Confirmer le paiement</button>';
        if (x.paye > 0) statut += ' <button class="btn petit" data-act="eff-annuler-paie" data-id="' + x.employeId + '">Annuler</button>';
      }
      return '<tr class="' + (ok ? 'paye' : '') + '"><td>' + esc(x.nom) + '</td><td class="num">' + argent(x.fixe) + '</td><td class="num">' + (x.compteId ? qte(x.rayons) : '<span class="note">pas de compte</span>') + '</td>' +
        '<td class="num">' + (x.avecPrime ? (x.prime ? '+ ' + argent(x.prime) : '<span class="note">0</span>') : '<span class="note">sans prime</span>') + '</td>' +
        '<td class="num"><strong>' + argent(x.du) + '</strong></td><td>' + statut + '</td></tr>';
    });
    h += '<div class="carte"><h3>Salaires à verser</h3>' + tableau(['Salarié', '#Fixe', '#Rayons', '#Prime de récolte', '#À verser', 'Paiement'], lignes, 'Aucun salarié actif.') +
      '<p class="note" style="margin-top:8px">À verser = fixe + (rayons − ' + Sal.seuil + ') × ' + qte(Sal.taux) + ' au-delà de ' + Sal.seuil + ' rayons, pour ceux qui touchent la prime. « Confirmer le paiement » ajoute une dépense « Salaire ».</p></div>';
    return h + vueTop3(w, sw.courante);
  }

  var MEDAILLES = ['🥇', '🥈', '🥉'];
  function vueTop3(w, courante) {
    var e = S.etat, Sal = e.salaires, top = w.top || [], pr = w.prime || [];
    var annulable = pr.length && pr.every(function (x) { return (Sal.depensesIds || []).indexOf(x.depenseId) >= 0; });
    var h = '<div class="carte top3"><div class="titre-ligne"><h3>Meilleurs récolteurs de la semaine</h3>' +
      (pr.length ? '<span class="pos">Prime de ' + argent(pr.reduce(function (t, x) { return t + x.montant; }, 0)) + ' versée le ' + dateFr(pr[0].date) + '</span>' + (annulable && a('depenses') ? ' <button class="btn petit" data-act="prime-annuler" data-v="' + w.debut + '">Annuler la prime</button>' : '')
        : top.length && a('depenses') ? '<button class="btn primaire" data-act="prime" data-v="' + w.debut + '">🏆 Prime</button>' : '') +
      (top.length && e.discordRecolteActif ? ' <button class="btn petit" data-act="top3-discord" data-v="' + w.debut + '" title="Publier le podium sur le salon Discord de la récolte">Annoncer sur Discord</button>' : '') + '</div>';
    if (!top.length) return h + '<p class="note">Personne n\'a déclaré de récolte cette semaine.</p></div>';
    h += '<div class="podium">' + top.map(function (t, i) {
      var p = pr.filter(function (x) { return x.rang === i + 1; })[0];
      return '<div class="marche m' + (i + 1) + '"><div class="medaille">' + MEDAILLES[i] + '</div><div class="qui">' + esc(t.nom) + '</div><div class="combien">' + qte(t.rayons) + ' rayons</div>' +
        '<div class="part">' + (p ? '+ ' + argent(p.montant) + ' <span class="note">(' + p.pourcent + ' %)</span>' : '<span class="note">' + Sal.partage[i] + ' % de la prime</span>') + '</div></div>';
    }).join('') + '</div>';
    return h + (courante || pr.length ? '' : '<p class="note" style="margin-top:8px">La prime d\'une semaine clôturée est ajoutée aux dépenses de la semaine en cours.</p>') + '</div>';
  }

  function vueGestionSalaries() {
    var e = S.etat;
    var comptes = (e.comptesListe || []).map(function (c) { return { id: c.id, label: c.nom + (c.actif ? '' : ' (inactif)') }; });
    var TARIFS = [{ id: '0', label: 'Non' }].concat((e.tarifsCitoyennete || [30, 60]).map(function (t) { return { id: String(t), label: t + ' ' + e.devise }; }));
    var h = '<div class="carte"><div class="titre-ligne"><h2>Salariés</h2><span class="note">' + e.effectifs.filter(function (x) { return x.actif; }).length + ' actifs</span></div>' +
      '<details class="ajout-salarie"' + (e.effectifs.length ? '' : ' open') + '><summary class="btn primaire">+ Nouveau salarié</summary><form id="f-salarie" class="form-salarie">' +
      '<div class="form-ligne"><label>Nom<input name="nom" required></label><label>Poste<input name="poste" placeholder="Récolteur, Cuisinier…"></label>' +
      '<label>Salaire fixe / semaine (' + esc(e.devise) + ')<input name="salaire" type="number" step="any" min="0" placeholder="Ex. 100" required></label>' +
      '<label>Citoyenneté<select name="citoyennete">' + opts(TARIFS, '0') + '</select></label>' +
      '<label class="case-prime"><input type="checkbox" name="prime" checked> Prime de récolte</label></div>' +
      (a('comptes') ? '<fieldset class="compte-salarie"><legend>Son compte pour se connecter</legend><div class="form-ligne">' +
        '<label>Compte existant<select name="compteId">' + opts(comptes, '', '— Aucun / en créer un —') + '</select></label>' +
        '<label>ou nouvel identifiant<input name="identifiant" autocomplete="off" placeholder="ex. bjorn"></label>' +
        '<label>Rôle<select name="role">' + opts(rolesPermis(), 'vendeur') + '</select></label>' +
        '<label>Mot de passe<input name="mdp" type="password" autocomplete="new-password"></label></div>' +
        '<p class="note">Sans compte, le salarié ne peut pas déclarer sa récolte : il ne touche que son fixe.</p></fieldset>'
        : '<div class="form-ligne"><label>Compte<select name="compteId">' + opts(comptes, '', '— Aucun —') + '</select></label></div>') +
      '<button class="btn primaire">Ajouter le salarié</button></form></details>';
    var lignes = e.effectifs.map(function (x) {
      var compte = (e.comptesListe || []).filter(function (c) { return c.id === x.compteId; })[0];
      return '<tr class="' + (x.actif ? '' : 'inactif') + '"><td><strong>' + esc(x.nom) + '</strong>' + (x.actif ? '' : ' <span class="note">(inactif)</span>') + '<br><span class="note">' + (compte ? 'compte : ' + esc(compte.nom) : '<span class="neg">aucun compte</span>') + '</span></td>' +
        '<td>' + esc(x.poste) + '</td><td class="num">' + argent(x.salaire) + '</td>' +
        '<td><label class="interrupteur"><input type="checkbox" data-prime="' + x.id + '"' + (x.avecPrime ? ' checked' : '') + (x.actif ? '' : ' disabled') + '><span>' + (x.avecPrime ? 'Oui' : 'Non') + '</span></label></td>' +
        '<td><select class="citoy" data-citoy="' + x.id + '"' + (x.actif ? '' : ' disabled') + ' aria-label="Citoyenneté de ' + esc(x.nom) + '">' + opts(TARIFS, String(x.citoyennete || 0)) + '</select></td>' +
        '<td class="num"><span class="groupe-btn" style="justify-content:flex-end"><button class="btn petit" data-act="eff-modif" data-id="' + x.id + '">Modifier</button>' +
        '<button class="btn petit danger" data-act="eff-suppr" data-id="' + x.id + '">Retirer</button></span></td></tr>';
    });
    return h + tableau(['Salarié', 'Poste', '#Fixe / semaine', 'Prime de récolte', 'Citoyenneté', '#'], lignes, 'Aucun salarié.') +
      '<p class="note" style="margin-top:8px">La citoyenneté cochée est ajoutée d\'office aux dépenses de chaque semaine.</p></div>';
  }

  function vueGrades() {
    var e = S.etat;
    var grades = e.roles.filter(function (r) { return r.id !== 'thane' && r.id !== 'proprio'; });
    var labels = {}; e.roles.forEach(function (r) { labels[r.id] = r.label; });
    var lignes = e.comptes.filter(function (c) { return c.actif; }).map(function (c) {
      var fixe = c.role === 'thane' || c.role === 'proprio' || c.identifiant === e.moi.identifiant;
      return '<tr><td>' + esc(c.nom) + '</td><td>' + (fixe ? esc(labels[c.role] || c.role) + (c.identifiant === e.moi.identifiant ? ' <span class="note">(toi)</span>' : '')
        : '<select data-grade="' + c.id + '" style="max-width:200px">' + opts(grades, c.role) + '</select>') + '</td></tr>';
    });
    return '<div class="carte"><h2>Grades des membres</h2><p class="note" style="margin-bottom:10px">Choisis un nouveau grade dans la liste : il s\'applique tout de suite. <strong>Intendant</strong> : chiffres, dépenses, effectifs, historique et grades · <strong>Vendeur</strong> : catalogue, stock, ventes et commandes.</p>' +
      tableau(['Membre', 'Grade'], lignes, 'Aucun membre.') + '</div>';
  }

  function tableJournal() {
    var f = S.filtreJournal, t = f.texte.trim().toLowerCase();
    var suppr = a('journal.suppr');
    var lignes = (S.etat.journal || []).map(function (x, i) { return { x: x, i: i }; }).filter(function (o) {
      var x = o.x;
      return (!f.par || x.par === f.par) && (!f.action || x.action === f.action) &&
        (!t || (x.par + ' ' + x.action + ' ' + x.details).toLowerCase().indexOf(t) >= 0);
    }).map(function (o) {
      var x = o.x, q = String(x.quand).split(' à ');
      return '<tr><td style="white-space:nowrap">' + dateFr(q[0]) + ' <span class="note">' + esc((q[1] || '').slice(0, 5)) + '</span></td>' +
        '<td>' + esc(x.par) + '</td><td><strong>' + esc(x.action) + '</strong></td><td>' + esc(x.details) + '</td>' +
        (suppr ? '<td class="num"><button class="btn petit danger" data-act="journal-suppr" data-i="' + o.i + '" title="Supprimer cette ligne">✕</button></td>' : '') + '</tr>';
    });
    return tableau(suppr ? ['Date', 'Membre', 'Action', 'Détails', '#'] : ['Date', 'Membre', 'Action', 'Détails'], lignes, 'Aucune action ne correspond.');
  }

  /* ---------- Interactions ---------- */
  function trouver(liste, id) { return (liste || []).filter(function (x) { return x.id === id; })[0]; }
  function soumettre(id, action, apres) {
    var f = $(id);
    if (!f) return;
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var btn = f.querySelector('button'); btn.disabled = true;
      appeler(action, lireForm(f), function (r) { btn.disabled = false; if (r.ok && apres) apres(); });
    });
  }

  function brancher() {
    soumettre('#f-produit', 'catalogue.ajouter');
    var fcv = $('#f-ctrl-vente');
    if (fcv) {
      var selP = fcv.querySelector('[name=id]'), caseC = fcv.querySelector('[name=ctrlVente]'), champM = fcv.querySelector('[name=maxVente]');
      selP.addEventListener('change', function () {
        var p = trouver(S.etat.catalogue, selP.value);
        caseC.checked = !!(p && p.ctrlVente); champM.value = p && p.maxVente ? p.maxVente : '';
      });
      fcv.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var v = lireForm(fcv);
        if (v.ctrlVente && !(Number(v.maxVente) > 0)) { toast('Indique le maximum par vente.', true); return; }
        appeler('produit.controleVente', { id: v.id, ctrlVente: v.ctrlVente, maxVente: v.maxVente });
      });
    }
    var fv = $('#f-vente');
    if (fv) {
      var depasse = function () {
        var v = lireForm(fv), p = trouver(S.etat.catalogue, v.produitId), q = Number(String(v.quantite).replace(',', '.'));
        return p && p.ctrlVente && p.maxVente > 0 && q > p.maxVente ? { p: p, q: q } : null;
      };
      var majAlerte = function () {
        var d = depasse(), el = $('#alerte-max-vente');
        if (!el) return;
        if (d) { el.textContent = '⚠ Attention : maximum de vente dépassé — ' + qte(d.q) + ' × ' + d.p.nom + ' pour un maximum de ' + qte(d.p.maxVente) + ' par client.'; el.classList.remove('cache'); }
        else el.classList.add('cache');
      };
      fv.addEventListener('input', majAlerte);
      fv.addEventListener('change', majAlerte);
      fv.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var v = lireForm(fv), d = depasse(), btn = fv.querySelector('button.primaire');
        var envoyer = function (fin) { btn.disabled = true; appeler('vente.ajouter', v, function (r) { btn.disabled = false; if (fin) fin(r); }); };
        if (!d) return envoyer();
        modale('⚠ Attention : maximum de vente dépassé', [
          { type: 'info', classe: 'erreur', value: qte(d.q) + ' × ' + d.p.nom + ' pour ' + (v.acheteur || 'ce client') + ', alors que le maximum est de ' + qte(d.p.maxVente) + ' par vente.' },
          { type: 'info', value: 'Tu peux quand même enregistrer la vente.' }
        ], function (x, fin) { envoyer(fin); });
        $('#modale-ok').textContent = 'Enregistrer quand même';
        $('#modale').addEventListener('close', function rz() { $('#modale-ok').textContent = 'Enregistrer'; $('#modale').removeEventListener('close', rz); });
      });
    }
    var fc = $('#f-commande');
    if (fc) {
      fc.addEventListener('input', majCommande);
      fc.addEventListener('change', majCommande);
      var champLivr = fc.querySelector('[name=livrerPour]');
      champLivr.addEventListener('input', function () { champLivr.setAttribute('data-manuel', '1'); });
      fc.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var v = lireForm(fc);
        v.lignes = lireLignesCommande();
        var btn = fc.querySelector('button.primaire'); btn.disabled = true;
        if (!v.livraisonOuverte && !v.livreurId) { toast('Choisis qui fait la livraison, ou coche « Qui peut faire la livraison ? ».', true); return; }
        appeler('commande.ajouter', { date: v.date, client: v.client, lieu: v.lieu, zone: v.zone, livrerPour: v.livrerPour, heureLivraison: v.heureLivraison, livreurId: v.livreurId, livraisonOuverte: v.livraisonOuverte, lignes: v.lignes, devisSuivra: true }, function (r) {
          btn.disabled = false;
          if (r.ok && r.discord && r.id) envoyerDevisDiscord(r.id);
        });
      });
    }
    soumettre('#f-depense', 'depense.ajouter');
    soumettre('#f-treso', 'tresorerie.ajouter');
    soumettre('#f-salarie', 'salarie.ajouter');
    soumettre('#f-contrat-modele', 'contrat.reglages');
    Array.prototype.forEach.call(document.querySelectorAll('img[data-ct]'), function (img) {
      var k = trouver(S.etat.contrats || [], img.getAttribute('data-ct'));
      if (k) vignetteContrat(k).then(function (url) { img.src = url; img.classList.add('pret'); });
    });
    var fm = $('#f-membre');
    if (fm) {
      var caseSal = fm.querySelector('[name=salarie]'), zone = fm.querySelector('.champs-salaire');
      var majSal = function () { zone.classList.toggle('cache', !caseSal.checked); fm.salaire.required = caseSal.checked; };
      caseSal.addEventListener('change', majSal); majSal();
      fm.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var v = lireForm(fm), btn = fm.querySelector('button'); btn.disabled = true;
        appeler('salarie.ajouter', v, function () { btn.disabled = false; });
      });
    }
    var finv = $('#f-inventaire');
    if (finv) {
      var majInv = function () {
        Array.prototype.forEach.call(finv.querySelectorAll('[data-inv]'), function (inp) {
          var p = trouver(S.etat.catalogue, inp.dataset.inv), cel = finv.querySelector('[data-ecart="' + inp.dataset.inv + '"]');
          if (inp.value === '') { cel.textContent = ''; cel.className = 'num'; return; }
          var d = Math.round(((Number(String(inp.value).replace(',', '.')) || 0) - p.stock) * 100) / 100;
          cel.textContent = d ? (d > 0 ? '+' : '−') + qte(Math.abs(d)) : '✔'; cel.className = 'num ' + (d ? signe(d) : 'pos');
        });
      };
      finv.addEventListener('input', majInv); majInv();
      finv.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var lignes = Array.prototype.map.call(finv.querySelectorAll('[data-inv]'), function (inp) { return { produitId: inp.dataset.inv, quantite: inp.value }; })
          .filter(function (l) { return l.quantite !== ''; });
        if (!lignes.length) return toast('Tape au moins une quantité comptée.', true);
        var btn = finv.querySelector('button.primaire'); btn.disabled = true;
        appeler('stock.inventaire', { lignes: lignes, note: finv.note.value }, function (r) { btn.disabled = false; if (r.ok) { S.inventaire = false; rendre(); } });
      });
    }
    var semSal = document.querySelector('[data-semsal]');
    if (semSal) semSal.addEventListener('change', function () { S.semSal = semSal.value; rendre(); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-prime]'), function (cb) {
      cb.addEventListener('change', function () { cb.disabled = true; appeler('effectif.prime', { id: cb.dataset.prime, prime: cb.checked }, function () { cb.disabled = false; }); });
    });
    soumettre('#f-compte', 'compte.ajouter');
    soumettre('#f-discord', 'discord.definir');
    soumettre('#f-discord-recolte', 'discord.recolte.definir');
    Array.prototype.forEach.call(document.querySelectorAll('[data-grade]'), function (sel) {
      sel.addEventListener('change', function () { appeler('compte.grade', { id: sel.getAttribute('data-grade'), role: sel.value }); });
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-filtre]'), function (el) {
      el.addEventListener(el.tagName === 'INPUT' ? 'input' : 'change', function () {
        S.filtreJournal[el.getAttribute('data-filtre')] = el.value;
        var t = $('#table-journal'); if (t) t.innerHTML = tableJournal();
      });
    });
    var cs = $('#choix-semaine-treso');
    if (cs) cs.addEventListener('change', function () { chargerSemaineTreso(cs.value); });
    soumettre('#f-taxe', 'taxe.definir');
    soumettre('#f-recolte', 'recolte.ajouter');
    Array.prototype.forEach.call(document.querySelectorAll('[data-citoy]'), function (sel) {
      sel.addEventListener('change', function () { sel.disabled = true; appeler('effectif.citoyennete', { id: sel.dataset.citoy, tarif: sel.value }, function () { sel.disabled = false; }); });
    });
    soumettre('#f-app-nom', 'app.nom');
    var fr = $('#f-recette');
    if (fr) {
      fr.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var nouvelle = S.recetteEdit === 'nouvelle';
        var v = { nom: fr.nom.value, entrees: lireLignesRecette('entrees'), sorties: lireLignesRecette('sorties') };
        if (!nouvelle) v.id = S.recetteEdit;
        var btn = fr.querySelector('button.primaire'); btn.disabled = true;
        appeler(nouvelle ? 'recette.ajouter' : 'recette.modifier', v, function (r) {
          btn.disabled = false;
          if (r.ok) { S.recetteEdit = null; rendre(); }
        });
      });
    }
    Array.prototype.forEach.call(document.querySelectorAll('[data-image-fichier]'), function (inp) {
      var nom = inp.getAttribute('data-image-fichier');
      inp.addEventListener('change', function () {
        if (!inp.files || !inp.files[0]) return;
        toast('Préparation de l\'image…');
        preparerImage(inp.files[0], nom === 'blason' ? 360 : 320).then(function (url) { appeler('image.definir', { nom: nom, image: url }); })
          .catch(function (err) { toast(err.message, true); });
      });
      chargerImage(nom).then(function (im) {
        var ap = $('#apercu-' + nom);
        if (ap && im) ap.innerHTML = '<img src="' + im.src + '" alt="">';
      });
    });
    var cat = $('#dep-cat');
    if (cat) {
      var maj = function () { $('#dep-employe').classList.toggle('cache', cat.value !== 'Salaire'); };
      cat.addEventListener('change', maj); maj();
    }
  }

  $('#vue').addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-act]');
    if (!b) return;
    var act = b.getAttribute('data-act'), id = b.getAttribute('data-id'), v = b.getAttribute('data-v'), e = S.etat;
    var saisie = function () {
      var inp = $('[data-qte="' + id + '"]');
      var v = inp && inp.value.trim();
      if (!v) { toast('Indique une quantité.', true); return null; }
      return v;
    };
    switch (act) {
      case 'cloturer':
        return ouvrirCloture();
      case 'ctrl-vente-off':
        return confirmer('Retirer le contrôle de la quantité vendue pour « ' + trouver(e.catalogue, id).nom + ' » ?', 'produit.controleVente', { id: id, ctrlVente: false });
      case 'prod-modif':
        var p = trouver(e.catalogue, id);
        return modale('Modifier le produit', [
          { name: 'nom', label: 'Nom', value: p.nom },
          { name: 'prix', label: 'Prix Brèche (' + e.devise + ')', type: 'number', value: p.prix },
          { name: 'prixHors', label: 'Prix hors Brèche (' + e.devise + ')', type: 'number', value: p.prixHors || p.prix },
          { name: 'actif', label: 'Disponible à la vente', type: 'checkbox', value: p.actif }
        ], function (v, fin) { v.id = id; appeler('catalogue.modifier', v, fin); });
      case 'prod-suppr':
        return confirmer('Supprimer « ' + trouver(e.catalogue, id).nom + ' » du catalogue ?', 'catalogue.supprimer', { id: id });
      case 'stock-plus':
      case 'stock-moins':
        var q = saisie(); if (q === null) return;
        return appeler('stock.ajuster', { produitId: id, delta: act === 'stock-plus' ? q : '-' + q });
      case 'stock-definir':
        var q2 = saisie(); if (q2 === null) return;
        return appeler('stock.definir', { produitId: id, quantite: q2 });
      case 'vente-suppr':
        return confirmer('Supprimer cette vente ?' + (true ? ' La quantité sera remise en stock.' : ''), 'vente.supprimer', { id: id });
      case 'cmd-livrer':
        var cl = trouver(e.commandes, id);
        return confirmer('Livrer la commande de ' + cl.client + ' (' + cl.lignes.map(function (l) { return qte(l.quantite) + ' × ' + l.produit; }).join(', ') + ' — ' + argent(cl.prix) + ') ? Les ventes seront enregistrées.', 'commande.livrer', { id: id });
      case 'cmd-prendre':
        return appeler('commande.prendreLivraison', { id: id });
      case 'cmd-lacher':
        return confirmer('Te retirer de cette livraison ? Elle redeviendra « Qui peut livrer ? ».', 'commande.lacherLivraison', { id: id });
      case 'cmd-ligne-plus':
        $('#lignes-cmd').insertAdjacentHTML('beforeend', ligneCommandeHtml());
        return;
      case 'cmd-ligne-moins':
        if (document.querySelectorAll('#lignes-cmd .ligne-cmd').length > 1) b.closest('.ligne-cmd').remove();
        else toast('Une commande doit contenir au moins un produit.', true);
        return majCommande();
      case 'cmd-date-auto':
        $('#f-commande [name=livrerPour]').removeAttribute('data-manuel');
        return majEstimationCommande();
      case 'prod-jour':
        var champPj = document.querySelector('[data-prodjour="' + id + '"]'), champRs = document.querySelector('[data-reserve="' + id + '"]');
        return appeler('production.definir', { produitId: id, quantite: champPj ? champPj.value : '', reserve: champRs ? champRs.value : '' });
      case 'discord-tester':
        return appeler('discord.tester', {});
      case 'discord-devis-test':
        var dj = new Date(e.aujourdhui + 'T12:00:00'); dj.setDate(dj.getDate() + 3);
        var exemple = {
          id: 'C8F2A91B0', date: e.aujourdhui, client: 'Gilfanion Orofin', lieu: 'Dent de Faldar', zone: '', prix: 980,
          livrerPour: dj.getFullYear() + '-' + ('0' + (dj.getMonth() + 1)).slice(-2) + '-' + ('0' + dj.getDate()).slice(-2),
          lignes: [
            { produit: 'Pot de miel Commerces Extérieurs', quantite: 200, prix: 400 },
            { produit: 'Rayon de miel Sauvages', quantite: 30, prix: 180 },
            { produit: 'Sucrelune', quantite: 16, prix: 400 }
          ]
        };
        toast('Préparation du devis d\'exemple…');
        return imageDocument('devis', exemple).then(function (image) { appeler('discord.testerDevis', { image: image }); },
          function () { toast('Impossible de générer l\'image du devis.', true); });
      case 'discord-recolte-tester':
        return appeler('discord.recolte.tester', {});
      case 'discord-recolte-retirer':
        return confirmer('Désactiver les annonces de la récolte sur Discord ?', 'discord.recolte.retirer', {});
      case 'discord-retirer':
        return confirmer('Désactiver les notifications Discord ?', 'discord.retirer', {});
      case 'image-retirer':
        var nomImg = b.getAttribute('data-nom');
        return confirmer('Retirer ' + ({ blason: 'le blason', sceau: 'le sceau', signature: 'la signature' }[nomImg] || 'l\'image') + ' ? Les documents reprendront l\'image par défaut.', 'image.retirer', { nom: nomImg });
      case 'sceau-retirer':
        return confirmer('Retirer le sceau ? Les documents utiliseront le tampon par défaut.', 'sceau.retirer', {});
      case 'journal-suppr':
        var ent = (e.journal || [])[Number(b.getAttribute('data-i'))];
        if (!ent) return;
        return confirmer('Supprimer du journal « ' + ent.action + ' » de ' + ent.par + ' (' + String(ent.quand).replace(' à ', ' ') + ') ?', 'journal.supprimer',
          { quand: ent.quand, par: ent.par, action: ent.action, details: ent.details });
      case 'rec-nouvelle':
        S.recetteEdit = 'nouvelle'; return rendre();
      case 'rec-modif':
        S.recetteEdit = id; return rendre();
      case 'rec-annuler':
        S.recetteEdit = null; return rendre();
      case 'rec-ligne-plus':
        $('#rec-' + b.getAttribute('data-cible')).insertAdjacentHTML('beforeend', ligneRecetteHtml());
        return;
      case 'rec-ligne-moins':
        var bloc = b.closest('#rec-entrees, #rec-sorties');
        if (bloc.querySelectorAll('.ligne-rec').length > 1) b.closest('.ligne-rec').remove();
        else toast('Il faut au moins un produit de chaque côté.', true);
        return;
      case 'rec-suppr':
        return confirmer('Supprimer la recette « ' + trouver(e.recettes, id).nom + ' » ?', 'recette.supprimer', { id: id });
      case 'fabriquer':
        var rc = trouver(e.recettes, id);
        var nf = parseInt(($('[data-fois="' + id + '"]') || {}).value, 10) || 1;
        var plat = function (l) { return l.map(function (x) { return qte(x.quantite * nf) + ' × ' + nomProduit(x.produitId); }).join(', '); };
        return confirmer('Fabriquer ' + (nf > 1 ? nf + ' × ' : '') + rc.nom + ' ? Retire : ' + plat(rc.entrees) + ' — Ajoute : ' + plat(rc.sorties) + '.', 'fabrication.lancer', { recetteId: id, fois: nf });
      case 'cmd-devis':
        return genererDocument('devis', trouver(e.commandes, id));
      case 'cmd-facture':
        return genererDocument('facture', trouver(e.commandes, id));
      case 'cmd-annuler':
        return confirmer('Annuler la commande de ' + trouver(e.commandes, id).client + ' ?', 'commande.annuler', { id: id });
      case 'cmd-suppr':
        return confirmer('Supprimer définitivement cette commande de la liste ?', 'commande.supprimer', { id: id });
      case 'dep-suppr':
        return confirmer('Supprimer cette dépense ?', 'depense.supprimer', { id: id });
      case 'treso-suppr':
        return confirmer('Supprimer cette opération de trésorerie ?', 'tresorerie.supprimer', { id: id });
      case 'verser-benefice':
      case 'payer-taxe':
        var f = $('#f-treso'), ra = S.rapportAffiche;
        if (!f || !ra) return;
        if (act === 'payer-taxe') {
          f.libelle.value = 'Taxe ' + qte(ra.taux) + ' % — semaine du ' + dateFr(ra.debut);
          f.sens.value = 'retrait'; f.montant.value = ra.taxe;
        } else {
          f.libelle.value = 'Bénéfice après taxe — semaine du ' + dateFr(ra.debut);
          f.sens.value = ra.net < 0 ? 'retrait' : 'ajout'; f.montant.value = Math.abs(ra.net);
        }
        f.montant.focus(); f.scrollIntoView({ block: 'center' });
        return;
      case 'recolte-sem':
        var dir = Number(id);
        S.semRecolte = dir === 0 ? 0 : Math.max(-1, Math.min(6, (S.semRecolte || 0) + dir)); S.recoltePre = null;
        return rendre();
      case 'recolte-case':
        var pc = String(id).split('|');
        S.recoltePre = { date: pc[0], m: Number(pc[1]) }; rendre();
        var frc = $('#f-recolte'); if (frc) frc.scrollIntoView({ block: 'center', behavior: 'smooth' });
        return;
      case 'recolte-suppr':
        var rs = trouver((e.recolte || {}).lignes, id);
        return confirmer('Retirer cette déclaration de ' + (rs ? qte(rs.quantite) + ' rayons (' + rs.nom + ')' : 'récolte') + ' ? Le stock sera corrigé.', 'recolte.supprimer', { id: id });
      case 'recolte-plus':
        var fr = $('#f-recolte'), pour = fr && fr.querySelector('[name=compteId]');
        b.disabled = true;
        return appeler('recolte.ajouter', { quantite: (e.recolte || {}).paquet || 6, compteId: pour ? pour.value : '' }, function () { b.disabled = false; });
      case 'recolte-modif':
        var rm = trouver((e.recolte || {}).lignes, id) || trouver((e.recolte || {}).apresArret, id);
        return modale('Corriger la récolte de ' + rm.nom, [{ name: 'quantite', label: 'Nombre de rayons', type: 'number', value: rm.quantite }], function (v, fin) { v.id = id; appeler('recolte.modifier', v, fin); });
      case 'carte-pdf':
        return exporterCartePdf();
      case 'aller-treso':
        S.onglet = 'tresorerie';
        try { sessionStorage.setItem('miel_onglet', S.onglet); } catch (er) {}
        return rendre();
      case 'treso-pdf':
        return exporterRapportPdf(S.rapportAffiche);
      case 'eff-modif':
        var x = trouver(e.effectifs, id);
        return modale('Modifier le salarié', [
          { name: 'nom', label: 'Nom', value: x.nom },
          { name: 'poste', label: 'Poste', value: x.poste },
          { name: 'compteId', label: 'Compte (ses rayons déclarés comptent pour son salaire)', type: 'select', value: x.compteId || '', options: [{ id: '', label: '— Aucun —' }].concat((e.comptesListe || []).map(function (c) { return { id: c.id, label: c.nom }; })) },
          { name: 'salaire', label: 'Salaire fixe / semaine (' + e.devise + ')', type: 'number', value: x.salaire },
          { name: 'prime', label: 'Touche la prime de récolte (au-delà de 100 rayons)', type: 'checkbox', value: x.avecPrime },
          { name: 'citoyennete', label: 'Citoyenneté (ajoutée aux dépenses chaque semaine)', type: 'select', value: String(x.citoyennete || 0), options: [{ id: '0', label: 'Non' }].concat((e.tarifsCitoyennete || [30, 60]).map(function (t) { return { id: String(t), label: t + ' ' + e.devise }; })) },
          { name: 'actif', label: 'Actif (compté dans les salaires)', type: 'checkbox', value: x.actif }
        ], function (v, fin) { v.id = id; appeler('effectif.modifier', v, fin); });
      case 'sal-sem':
        if (!v) return;
        S.semSal = v; return rendre();
      case 'aller':
        return changerOnglet(v);
      case 'contrats-filtre':
        S.filtreContrats = v; return rendre();
      case 'contrat-nouveau':
      case 'contrat-modif':
        return formulaireContrat(act === 'contrat-modif' ? trouver(e.contrats, id) : null);
      case 'contrat-supp':
        var ks = trouver(e.contrats, id);
        modale('Supplément — ' + ks.client, [
          { type: 'brut', value: '<p class="note">Clause 4 : les ' + esc(ks.designation) + ' en plus pour la même semaine sont payés au tarif ' + esc(ks.nomSupp) + ', soit <strong>' + qte(ks.prixSupp) + ' ' + e.devise + '</strong> l\'unité. Ils s\'ajoutent à la livraison de la semaine si elle n\'est pas encore faite.</p>' },
          { name: 'quantite', label: 'Quantité supplémentaire (' + ks.unite + ')', type: 'number' },
          { type: 'brut', value: '<p id="supp-total" class="note"></p>' }
        ], function (vv, fin) { vv.id = id; appeler('contrat.supplement', vv, fin); });
        $('#modale-form').quantite.addEventListener('input', function () { var q = Number(String(this.value).replace(',', '.')) || 0; $('#supp-total').innerHTML = q ? 'Total : <strong>' + argent(Math.round(q * ks.prixSupp * 100) / 100) + '</strong>' : ''; });
        return;
      case 'contrat-suspendre':
        var kp = trouver(e.contrats, id), SUS = e.contratModele.suspensions;
        modale('Suspendre ' + kp.numero + ' — ' + kp.client, [
          { name: 'type', label: 'Raison', type: 'select', options: Object.keys(SUS).map(function (x) { return { id: x, label: SUS[x].charAt(0).toUpperCase() + SUS[x].slice(1) }; }), value: 'economique' },
          { name: 'semaines', label: 'Durée (raison économique : 2 semaines consécutives au plus)', type: 'select', options: [{ id: '1', label: 'Cette semaine' }, { id: '2', label: 'Cette semaine et la suivante' }], value: '1' },
          { name: 'motif', label: 'Précision (facultatif)', placeholder: 'Ex. période creuse' },
          { type: 'brut', value: '<p class="note">Force majeure, décès ou prix à renégocier : le contrat reste suspendu jusqu\'à ce que tu cliques « Reprendre ». La livraison de cette semaine, si elle n\'est pas faite, est annulée.</p>' }
        ], function (vv, fin) { vv.id = id; appeler('contrat.suspendre', vv, fin); });
        var majSus = function () { var eco = $('#modale-form').type.value === 'economique'; $('#modale-form').semaines.closest('label').style.display = eco ? '' : 'none'; };
        $('#modale-form').type.addEventListener('change', majSus); majSus();
        return;
      case 'contrat-reprendre':
        return confirmer('Reprendre le contrat ? La livraison de cette semaine sera recréée si son jour n\'est pas passé dans la semaine.', 'contrat.reprendre', { id: id });
      case 'contrat-annuler':
        var ka = trouver(e.contrats, id);
        return modale('Annuler ' + ka.numero + ' — ' + ka.client, [
          { type: 'brut', value: '<p class="note">Le contrat s\'arrête : plus aucune livraison n\'est créée. Il reste visible dans « Annulés ».</p>' },
          { name: 'motif', label: 'Motif', placeholder: 'Ex. commun accord, revente des pots…' },
          { name: 'annulerLivraison', label: 'Annuler aussi la livraison de cette semaine si elle n\'est pas faite', type: 'checkbox', value: true }
        ], function (vv, fin) { vv.id = id; appeler('contrat.annuler', vv, fin); });
      case 'contrat-pdf':
        return documentContrat(trouver(e.contrats, id));
      case 'top3-discord':
        return confirmer('Annoncer le top 3 de cette semaine sur le salon Discord de la récolte ?', 'top3.annoncer', { semaine: v });
      case 'inventaire':
        S.inventaire = !S.inventaire; rendre();
        if (S.inventaire) { var pi = document.querySelector('[data-inv]'); if (pi) pi.focus(); }
        return;
      case 'tonneau-transfert':
        var T = e.tonneau, prods = e.catalogue.map(function (p) { return { id: p.id, label: p.nom }; });
        modale('Transférer le tonneau de production', [
          { name: 'i', type: 'brut', value: '<p class="note">Le tonneau de production contient <strong>' + qte(T.declare) + ' rayons déclarés</strong> depuis le dernier transfert. Indique ce que tu verses réellement dans le stock : l\'écart est gardé pour comparer.</p>' },
          { name: 'produitId', label: 'Vers le produit', type: 'select', options: prods, value: T.produitId },
          { name: 'reel', label: 'Quantité réellement transférée', type: 'number', value: T.declare },
          { name: 'ec', type: 'brut', value: '<p id="tr-ecart" class="note"></p>' },
          { name: 'note', label: 'Note (facultatif)', placeholder: 'Ex. rayons abîmés' }
        ], function (vv, fin) { appeler('tonneau.transferer', vv, fin); });
        var majTr = function () { var r = Number(String($('#modale-form').reel.value).replace(',', '.')) || 0, d = Math.round((r - T.declare) * 100) / 100;
          $('#tr-ecart').innerHTML = d ? 'Écart avec les déclarations : <strong class="' + signe(d) + '">' + (d > 0 ? '+' : '−') + qte(Math.abs(d)) + ' rayons</strong>' : 'Exactement ce qui a été déclaré.'; };
        $('#modale-form').reel.addEventListener('input', majTr); majTr();
        $('#modale-ok').textContent = 'Transférer';
        $('#modale').addEventListener('close', function rz() { $('#modale-ok').textContent = 'Enregistrer'; $('#modale').removeEventListener('close', rz); });
        return;
      case 'membre-salarier':
        var mc = trouver(e.comptes, id), TAR = [{ id: '0', label: 'Non' }].concat((e.tarifsCitoyennete || [30, 60]).map(function (t) { return { id: String(t), label: t + ' ' + e.devise }; }));
        return modale('Rendre ' + mc.nom + ' salarié', [
          { name: 'poste', label: 'Poste', placeholder: 'Récolteur, Cuisinier…' },
          { name: 'salaire', label: 'Salaire fixe / semaine (' + e.devise + ')', type: 'number' },
          { name: 'prime', label: 'Touche la prime de récolte (au-delà de 100 rayons)', type: 'checkbox', value: true },
          { name: 'citoyennete', label: 'Citoyenneté', type: 'select', options: TAR, value: '0' }
        ], function (vv, fin) { vv.compteId = id; appeler('membre.salarier', vv, fin); });
      case 'sal-retard':
        var hr = (semaineSalaires().w.lignes || []).filter(function (x) { return x.id === id; })[0];
        return confirmer('Payer maintenant le salaire de ' + hr.nom + ' pour la semaine du ' + dateFr(semaineSalaires().w.debut) + ' : ' + argent(hr.du - hr.paye) + ' ? Une dépense « Salaire » est ajoutée à la semaine en cours.', 'salaire.payerRetard', { id: id });
      case 'sal-arreter':
        return confirmer('Arrêter le compte des salaires de cette semaine ? Les salaires actuels sont gardés tels quels ; tout ce qui sera déclaré ensuite comptera pour la semaine prochaine.', 'salaires.arreter', {});
      case 'sal-reprendre':
        return confirmer('Reprendre le compte des salaires ? Les récoltes déclarées depuis l\'arrêt compteront de nouveau pour cette semaine.', 'salaires.reprendre', {});
      case 'prime':
        var wp = [e.salaires.courante].concat(e.salaires.passees || []).filter(function (w) { return w.debut === v; })[0];
        modale('Prime des meilleurs récolteurs', [
          { name: 'montant', label: 'Montant total de la prime (' + e.devise + ')', type: 'number', placeholder: 'Ex. 500' },
          { name: 'apercu', type: 'brut', value: '<div id="prime-apercu" class="prime-apercu"></div>' + (e.discordRecolteActif ? '<p class="note">Le podium et la prime seront annoncés sur le salon Discord de la récolte.</p>' : '') }
        ], function (vv, fin) { vv.semaine = v; appeler('prime.donner', vv, fin); });
        var apercu = function () {
          var m = Number(String($('#modale-form').montant.value).replace(',', '.')) || 0;
          $('#prime-apercu').innerHTML = wp.top.map(function (t, i) { var p = e.salaires.partage[i]; return '<div>' + MEDAILLES[i] + ' <strong>' + esc(t.nom) + '</strong> — ' + p + ' % = <strong>' + argent(Math.round(m * p) / 100) + '</strong></div>'; }).join('') +
            '<p class="note">Chaque part est ajoutée aux dépenses de la semaine en cours (catégorie « Prime »).</p>';
        };
        $('#modale-form').montant.addEventListener('input', apercu); apercu();
        $('#modale-ok').textContent = 'Verser la prime';
        $('#modale').addEventListener('close', function rz() { $('#modale-ok').textContent = 'Enregistrer'; $('#modale').removeEventListener('close', rz); });
        return;
      case 'prime-annuler':
        return confirmer('Annuler la prime de cette semaine ? Les dépenses « Prime » correspondantes seront retirées.', 'prime.annuler', { semaine: v });
      case 'eff-payer':
        var ep = trouver(e.effectifs, id);
        return confirmer('Valider le paiement du salaire de ' + ep.nom + ' : ' + argent(Math.max(0, ep.salaireSemaine - ep.payeSemaine)) + ' ? Une dépense « Salaire » sera ajoutée.', 'effectif.payer', { id: id });
      case 'eff-annuler-paie':
        var ea = trouver(e.effectifs, id);
        return confirmer('Annuler le paiement de ' + ea.nom + ' cette semaine (' + argent(ea.payeSemaine) + ') ? Sa dépense « Salaire » sera retirée.', 'effectif.annulerPaiement', { id: id });
      case 'eff-suppr':
        return confirmer('Retirer ' + trouver(e.effectifs, id).nom + ' des effectifs ?', 'effectif.supprimer', { id: id });
      case 'compte-modif':
        var c = trouver(e.comptes, id);
        return modale('Modifier le compte « ' + c.identifiant + ' »', [
          { name: 'nom', label: 'Nom affiché', value: c.nom },
          { name: 'role', label: 'Rôle', type: 'select', options: rolesPermis(), value: c.role },
          { name: 'mdp', label: 'Nouveau mot de passe (laisser vide pour ne pas changer)', type: 'password' },
          { name: 'actif', label: 'Compte actif', type: 'checkbox', value: c.actif }
        ], function (v, fin) { v.id = id; appeler('compte.modifier', v, fin); });
      case 'compte-code':
        var cc = trouver(e.comptes, id);
        modale('Générer un nouveau code pour ' + cc.nom + ' ?', [
          { name: 'x', type: 'info', value: 'L\'ancien code ne fonctionnera plus. Le nouveau code ne sera affiché qu\'une seule fois.' }
        ], function (v, fin) {
          appeler('compte.nouveauCode', { id: id }, function (r) {
            fin(r);
            if (r.ok && r.code) setTimeout(function () { afficherCode(cc.nom, r.code); }, 60);
          });
        });
        $('#modale-ok').textContent = 'Générer';
        $('#modale').addEventListener('close', function rz() { $('#modale-ok').textContent = 'Enregistrer'; $('#modale').removeEventListener('close', rz); });
        return;
      case 'compte-suppr':
        return confirmer('Supprimer le compte « ' + trouver(e.comptes, id).identifiant + ' » ?', 'compte.supprimer', { id: id });
    }
  });

  /* ---------- Carte des produits publique (sans connexion) ---------- */
  function ouvrirCartePublique() {
    $('#ecran-connexion').classList.add('cache');
    $('#ecran-carte').classList.remove('cache');
    google.script.run.withSuccessHandler(function (r) {
      S.carte = r;
      $('#carte-titre').textContent = r.app;
      $('#carte-liste').innerHTML = tableau(['Produit', '#Prix Brèche', '#Prix hors Brèche', 'Disponibilité'], r.produits.map(function (p) {
        return '<tr><td>' + esc(p.nom) + '</td><td class="num">' + argent(p.prix) + '</td><td class="num">' + argent(p.prixHors || p.prix) + '</td><td>' +
          (p.dispo ? 'Disponible' : '<span class="note">Épuisé</span>') + '</td></tr>';
      }), 'Aucun produit à la carte pour le moment.');
    }).withFailureHandler(function () {
      $('#carte-liste').innerHTML = '<p class="erreur">Impossible de charger la carte.</p>';
    }).cartePublique();
  }
  $('#btn-carte-publique').addEventListener('click', ouvrirCartePublique);
  $('#btn-carte-pdf').addEventListener('click', function () { if (S.carte) exporterCartePdf(); else toast('La carte est encore en chargement…'); });
  $('#btn-carte-retour').addEventListener('click', function () {
    if (S.jeton) return demarrer();
    $('#ecran-carte').classList.add('cache');
    $('#ecran-connexion').classList.remove('cache');
  });

  /* ---------- Démarrage ---------- */
  if (S.jeton) demarrer(); else chargerComptes();
  // Lien direct vers la carte : …/exec?page=carte
  try {
    google.script.url.getLocation(function (loc) {
      if (loc && loc.parameter && loc.parameter.page === 'carte' && !S.jeton) ouvrirCartePublique();
    });
  } catch (e) {}
})();
