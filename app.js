"use strict";
/* Caractère de Christ : tout le contenu vient de data/*.json (semaines, images, réglages). */
var CFG, WEEKS, IMG;
var etat = { onglet: "semaine", semaine: 0, version: "lsg" };

function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
/* Toute phrase commence par une majuscule. */
function cap(s) { s = String(s == null ? "" : s).trim(); return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
function store(k, v) { try { if (v === undefined) { var r = localStorage.getItem(k); return r ? JSON.parse(r) : null; } localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } }
function lib(k) { return CFG.libelles[k] || k; }
function fmtDate(iso) { var p = iso.split("-"); return new Date(+p[0], +p[1] - 1, +p[2], 12).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }); }
function imageSemaine(n) {
  var id = IMG.semaines[String(n)] || IMG.parDefaut;
  return IMG.dossier + id + IMG.extension;
}
function semaineCourante() {
  var now = new Date(), idx = 0;
  WEEKS.forEach(function (w, i) { var p = w.date.split("-"); if (new Date(+p[0], +p[1] - 1, +p[2], 12) <= now) idx = i; });
  return idx;
}
function lus() { return store("lus") || {}; }

var ICONES = {
  car: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.4A5.4 5.4 0 0 1 12 6.2a5.4 5.4 0 0 1 9.6 5.4C19.5 16.4 12 21 12 21z"/></svg>',
  pra: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 13l4 4L19 7"/></svg>',
  egl: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/></svg>',
  deh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/></svg>',
  ver: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2z"/><path d="M4 21V5"/></svg>'
};

/* ---------- Démarrage ---------- */
function charger(u) { return fetch(u, { cache: "no-cache" }).then(function (r) { if (!r.ok) throw new Error(u); return r.json(); }); }
Promise.all([charger("data/config.json"), charger("data/weeks.json"), charger("data/images.json")]).then(function (d) {
  CFG = d[0]; WEEKS = d[1]; IMG = d[2];
  document.title = CFG.nom;
  document.getElementById("titre").textContent = CFG.nom;
  document.getElementById("version").textContent = "v" + CFG.version;
  appliquerTheme();
  appliquerBandeau();
  etat.semaine = semaineCourante();
  construireOnglets();
  afficher();
}).catch(function () {
  document.getElementById("main").innerHTML = '<p class="chargement">Impossible de charger le contenu. Vérifie la connexion puis recharge la page.</p>';
});

var THEMES = [["aurore", "Aurore"], ["nuit", "Nuit étoilée"], ["vitrail", "Vitrail"], ["magazine", "Magazine"]];
function appliquerTheme() {
  var q = (location.search.match(/theme=(\w+)/) || [])[1];
  var t = q || (CFG.choixStyle ? store("theme") : null) || CFG.theme || "aurore";
  if (!THEMES.some(function (x) { return x[0] === t; })) t = "aurore";
  document.documentElement.setAttribute("data-theme", t);
  if (q) store("theme", q);
  var c = CFG.couleurs || {}, root = document.documentElement.style;
  Object.keys(c).forEach(function (k) { if (t === "aurore") root.setProperty("--" + k, c[k]); else root.removeProperty("--" + k); });
  var meta = document.querySelector('meta[name="theme-color"]'), bg = getComputedStyle(document.querySelector(".banner")).backgroundColor;
  var sel = document.getElementById("style-choix");
  if (!sel && CFG.choixStyle) {
    sel = document.createElement("select"); sel.id = "style-choix"; sel.setAttribute("aria-label", "Style de l’appli");
    sel.innerHTML = THEMES.map(function (x) { return '<option value="' + x[0] + '">' + x[1] + '</option>'; }).join("");
    sel.onchange = function () { store("theme", sel.value); appliquerTheme(); };
    document.querySelector(".banner").insertBefore(sel, document.getElementById("version"));
  }
  if (sel) sel.value = t;
}
var BANDEAUX = [["aube", "Aube"], ["lumiere", "Lumière"], ["mosaique", "Mosaïque"], ["nuitor", "Nuit dorée"]];
function appliquerBandeau() {
  var q = (location.search.match(/bandeau=(\w+)/) || [])[1];
  var b = q || (CFG.choixStyle ? store("bandeau") : null) || CFG.bandeau || "aube";
  if (!BANDEAUX.some(function (x) { return x[0] === b; })) b = "aube";
  document.documentElement.setAttribute("data-bandeau", b);
  if (q) store("bandeau", q);
  var st = document.getElementById("sous-titre"); if (st) st.textContent = CFG.sousTitre || "";
  var sel = document.getElementById("bandeau-choix");
  if (!sel && CFG.choixStyle) {
    sel = document.createElement("select"); sel.id = "bandeau-choix"; sel.setAttribute("aria-label", "Bandeau");
    sel.innerHTML = BANDEAUX.map(function (x) { return '<option value="' + x[0] + '">Bandeau ' + x[1] + '</option>'; }).join("");
    sel.onchange = function () { store("bandeau", sel.value); appliquerBandeau(); };
    document.querySelector(".banner").insertBefore(sel, document.getElementById("version"));
  }
  if (sel) sel.value = b;
}
function onglets() { return CFG.onglets.filter(function (o) { return !o.necessite || CFG[o.necessite]; }); }
function construireOnglets() {
  var box = document.getElementById("onglets"); box.innerHTML = "";
  onglets().forEach(function (o) {
    var b = document.createElement("button");
    b.type = "button"; b.id = "tab-" + o.id; b.setAttribute("role", "tab");
    b.innerHTML = '<img src="icons/' + esc(o.icone) + '.png" alt="">' + esc(o.titre);
    b.onclick = function () { aller(o.id); };
    box.appendChild(b);
  });
}
function aller(id) { etat.onglet = id; afficher(); window.scrollTo(0, 0); }
function afficher() {
  if (etat.onglet !== "groupe" && typeof arreterEcoutes === "function") arreterEcoutes();
  onglets().forEach(function (o) { var b = document.getElementById("tab-" + o.id); if (b) b.setAttribute("aria-selected", o.id === etat.onglet); });
  var main = document.getElementById("main");
  if (etat.onglet === "semaine") vueSemaine(main);
  else if (etat.onglet === "parcours") vueParcours(main);
  else if (etat.onglet === "gouvernail") vueGouvernail(main);
  else if (etat.onglet === "groupe" && typeof vueGroupe === "function") vueGroupe(main);
  else main.innerHTML = '<p class="chargement">Bientôt disponible.</p>';
}

/* ---------- Semaine ---------- */
function carte(cls, icone, titre, corps) { return '<section class="carte s-' + cls.slice(2) + '"><div class="tete"><div class="pastille ' + cls + '">' + ICONES[icone] + '</div><h3>' + esc(titre) + '</h3></div>' + corps + '</section>'; }
function vueSemaine(main) {
  var w = WEEKS[etat.semaine], l = lus(), h = "";
  h += '<div class="semaines" id="chips" aria-label="Choisir la semaine">';
  WEEKS.forEach(function (x, i) { h += '<button type="button" data-i="' + i + '" aria-pressed="' + (i === etat.semaine) + '"' + (l[x.n] ? ' class="lu"' : "") + '>S' + x.n + '</button>'; });
  h += '</div>';
  var revue = w.serie === "Dimanche Bilan";
  h += '<div class="hero" style="background-image:url(\'' + imageSemaine(w.n) + '\')"><div class="texte"><div class="meta">' + esc(lib("semaine")) + ' ' + w.n + ' · ' + esc(cap(fmtDate(w.date))) + '</div><h2>' + esc(cap(w.name)) + '</h2><span class="serie">' + esc(cap(w.serie)) + '</span></div></div>';
  h += '<label class="lu-ligne"><input type="checkbox" id="lu"' + (l[w.n] ? " checked" : "") + '> ' + esc(lib("medite")) + '</label>';
  h += '<div class="grille">';
  if (w.caractere) h += carte("c-car", "car", lib("caractere"), '<p>' + esc(cap(w.caractere)) + '</p>');
  if (w.pratique) h += carte("c-pra", "pra", lib("pratique"), '<p>' + esc(cap(w.pratique)) + '</p>' + (w.examen ? '<div class="mot question"><b>' + esc(lib("question")) + '</b>' + esc(cap(w.examen)) + '</div>' : ""));
  if (revue) h += '<section class="carte s-rev"><p><b>' + esc(lib("revue")) + '.</b> Reprends les semaines écoulées avec les six questions du gouvernail CHRIST.</p><button type="button" class="btn" id="vers-gouv">' + esc(lib("ouvrirGouvernail")) + '</button></section>';
  if (w.valeur) h += carte("c-egl", "egl", lib("eglise"), '<p>' + esc(cap(w.valeur)) + '</p>' + (w.signal ? '<div class="mot signal"><b>' + esc(lib("signal")) + '</b>' + esc(cap(w.signal)) + '</div>' : ""));
  if (w.temoignage) h += carte("c-deh", "deh", lib("dehors"), '<p>' + esc(cap(w.temoignage)) + '</p>');
  if (w.refs && w.refs.length) {
    var r = '<div class="versions"><small>Touche une référence pour lire le texte.</small><div class="seg" role="group" aria-label="Version"><button type="button" id="v-lsg" aria-pressed="' + (etat.version === "lsg") + '">Segond 1910</button><button type="button" id="v-dby" aria-pressed="' + (etat.version === "dby") + '">Darby</button></div></div>';
    w.refs.forEach(function (x) {
      var manque = !(x[etat.version] && x[etat.version].length);
      var vs = manque ? x.lsg : x[etat.version];
      r += '<details class="ref"><summary>' + esc(x.ref) + '</summary>' + (manque ? '<p class="discret">Numérotation différente dans cette version : texte Segond 1910 affiché.</p>' : "") + '<p class="txt">' + vs.map(function (v) { return '<sup>' + esc(v[0]) + '</sup>' + esc(v[1]); }).join(" ") + '</p></details>';
    });
    h += carte("c-ver", "ver", lib("textes"), r).replace('class="carte', 'class="carte large');
  }
  h += '</div>';
  h += '<div class="pied-semaine"><button type="button" id="prec"' + (etat.semaine === 0 ? " disabled" : "") + '>' + esc(lib("precedente")) + '</button><button type="button" id="suiv"' + (etat.semaine === WEEKS.length - 1 ? " disabled" : "") + '>' + esc(lib("suivante")) + '</button></div>';
  h += '<p class="pied">Textes bibliques : Louis Segond 1910 et Darby (domaine public).</p>';
  main.innerHTML = h;
  main.querySelectorAll("#chips button").forEach(function (b) { b.onclick = function () { etat.semaine = +b.dataset.i; afficher(); window.scrollTo(0, 0); }; });
  var ch = main.querySelector('#chips button[aria-pressed="true"]'); if (ch && ch.scrollIntoView) ch.scrollIntoView({ inline: "center", block: "nearest" });
  document.getElementById("lu").onchange = function (e) { var m = lus(); if (e.target.checked) m[w.n] = 1; else delete m[w.n]; store("lus", m); afficher(); };
  var vl = document.getElementById("v-lsg"); if (vl) { vl.onclick = function () { etat.version = "lsg"; afficher(); }; document.getElementById("v-dby").onclick = function () { etat.version = "dby"; afficher(); }; }
  var vg = document.getElementById("vers-gouv"); if (vg) vg.onclick = function () { aller("gouvernail"); };
  document.getElementById("prec").onclick = function () { if (etat.semaine > 0) { etat.semaine--; afficher(); window.scrollTo(0, 0); } };
  document.getElementById("suiv").onclick = function () { if (etat.semaine < WEEKS.length - 1) { etat.semaine++; afficher(); window.scrollTo(0, 0); } };
}

/* ---------- Parcours ---------- */
function vueParcours(main) {
  var l = lus(), nb = Object.keys(l).length, ici = semaineCourante();
  var h = '<div class="gcarte"><h2>Le parcours</h2><p class="intro">' + WEEKS.length + ' dimanches, du ' + esc(fmtDate(WEEKS[0].date)) + '.</p><div class="avancement" aria-hidden="true"><span style="width:' + Math.round(100 * nb / WEEKS.length) + '%"></span></div><small>' + nb + ' semaine' + (nb > 1 ? "s" : "") + ' méditée' + (nb > 1 ? "s" : "") + ' sur ' + WEEKS.length + '</small></div>';
  var derniere = null;
  WEEKS.forEach(function (w, i) {
    if (w.serie !== derniere) { if (derniere !== null) h += '</div>'; h += '<h3 class="groupe-serie">' + esc(cap(w.serie)) + '</h3><div class="liste-sem">'; derniere = w.serie; }
    h += '<button type="button" data-i="' + i + '" class="' + (i === ici ? "ici" : "") + '" style="background-image:url(\'' + imageSemaine(w.n) + '\')"><em>S' + w.n + '</em>' + (l[w.n] ? '<i>✓</i>' : "") + '<span>' + esc(cap(w.name)) + '</span></button>';
  });
  h += '</div>';
  main.innerHTML = h;
  main.querySelectorAll(".liste-sem button").forEach(function (b) { b.onclick = function () { etat.semaine = +b.dataset.i; aller("semaine"); }; });
}

/* ---------- Gouvernail ---------- */
var LABEL = { oui: "Oui", revoir: "À revoir", non: "Non" };
var brouillon = store("gouv.brouillon") || { nom: "", perimetre: "Vie personnelle", suite: "", r: {} };
var archives = store("gouv.archives") || [];
function sauver() { store("gouv.brouillon", brouillon); }
function bilan() {
  var Q = CFG.gouvernail.questions;
  var v = Q.map(function (q) { return (brouillon.r[q[0]] || {}).v || ""; }), n = v.filter(Boolean).length;
  if (n < Q.length) return { c: "idle", t: "Réponds aux six questions (" + n + "/" + Q.length + ")" };
  if (v.indexOf("non") >= 0) return { c: "bad", t: "À reprendre avant de décider" };
  if (v.indexOf("revoir") >= 0) return { c: "warn", t: "À préciser avant d’avancer" };
  return { c: "ok", t: "Les six questions sont validées" };
}
function texteResume() {
  var s = "Gouvernail CHRIST : " + (brouillon.nom || "projet sans nom") + " (" + brouillon.perimetre + ")\n";
  CFG.gouvernail.questions.forEach(function (q) { var a = brouillon.r[q[0]] || {}; s += q[0] + " " + q[1] + " : " + (LABEL[a.v] || "pas de réponse") + (a.n ? " (" + a.n + ")" : "") + "\n"; });
  var x = (brouillon.r.x || {}).v; if (x) s += "Sous-question cultures (R) : " + LABEL[x] + "\n";
  return s + "Prochain bilan : " + (brouillon.suite ? fmtDate(brouillon.suite) : "à fixer");
}
function vueGouvernail(main) {
  var G = CFG.gouvernail, h = '<div class="hero hero-g" style="background-image:url(\'' + imageSemaine(10) + '\')"><div class="texte"><h2>' + esc(G.titre) + '</h2><p class="intro">' + esc(G.intro) + '</p></div></div><div class="gcarte gform"><div class="champs"><label>Nom du projet<input id="g-nom" type="text" placeholder="Exemple : repas d’accueil de mars" value="' + esc(brouillon.nom) + '"></label><label>Périmètre<select id="g-per">' +
    ["Vie personnelle", "Église", "Dehors"].map(function (p) { return '<option' + (p === brouillon.perimetre ? " selected" : "") + '>' + p + '</option>'; }).join("") + '</select></label></div></div><div id="gq"></div>';
  h += '<div class="gcarte"><div class="prog" aria-hidden="true">' + G.questions.map(function (q) { return '<span data-l="' + q[0] + '"></span>'; }).join("") + '</div><span id="verdict" class="verdict idle"></span><div class="champs" style="margin-top:14px"><label>Date du prochain bilan<input id="g-suite" type="date" value="' + esc(brouillon.suite) + '"></label></div><div id="resume" class="resume"></div><div class="actions"><button class="btn" id="g-save" type="button">Enregistrer sur cet appareil</button><button class="btn alt" id="g-copy" type="button">Copier le résumé</button><button class="btn alt" id="g-new" type="button">Nouveau projet</button></div><p class="discret">Les réponses restent sur cet appareil. Rien n’est envoyé à un serveur.</p><p id="g-msg" class="discret" role="status"></p></div>';
  h += '<div class="gcarte" id="arch"' + (archives.length ? "" : " hidden") + '><h3>Bilans enregistrés</h3><div id="arch-liste"></div></div>';
  main.innerHTML = h;
  dessinerQuestions();
  document.getElementById("g-nom").oninput = function (e) { brouillon.nom = e.target.value; sauver(); majBilan(); };
  document.getElementById("g-per").onchange = function (e) { brouillon.perimetre = e.target.value; sauver(); majBilan(); };
  document.getElementById("g-suite").onchange = function (e) { brouillon.suite = e.target.value; sauver(); majBilan(); };
  document.getElementById("g-save").onclick = function () { archives.unshift({ nom: brouillon.nom, perimetre: brouillon.perimetre, le: new Date().toISOString(), data: JSON.parse(JSON.stringify(brouillon)) }); archives = archives.slice(0, 20); store("gouv.archives", archives); dessinerArchives(); msg("Bilan enregistré sur cet appareil."); };
  document.getElementById("g-copy").onclick = function () { var t = texteResume(); try { navigator.clipboard.writeText(t).then(function () { msg("Résumé copié."); }, function () { msg("Copie refusée : sélectionne le résumé ci-dessus et copie-le."); }); } catch (e) { msg("Copie refusée : sélectionne le résumé ci-dessus et copie-le."); } };
  document.getElementById("g-new").onclick = function () { brouillon = { nom: "", perimetre: "Vie personnelle", suite: "", r: {} }; sauver(); afficher(); };
  dessinerArchives(); majBilan();
}
function msg(t) { var e = document.getElementById("g-msg"); if (e) e.textContent = t; }
function majBilan() {
  var b = bilan(), e = document.getElementById("verdict"); if (!e) return;
  e.className = "verdict " + b.c; e.textContent = b.t;
  document.getElementById("resume").textContent = texteResume();
  document.querySelectorAll(".prog span").forEach(function (s) { s.classList.toggle("on", !!(brouillon.r[s.dataset.l] || {}).v); });
}
function dessinerQuestions() {
  var G = CFG.gouvernail, h = "";
  G.questions.forEach(function (q) {
    var a = brouillon.r[q[0]] || { v: "", n: "" };
    h += '<div class="gq" data-l="' + q[0] + '"><div class="tete"><div class="lettre">' + q[0] + '</div><div class="q"><b>' + esc(q[1]) + '</b>' + esc(q[2]) + '</div></div><div class="choix" role="group" aria-label="Réponse ' + esc(q[1]) + '">';
    ["oui", "revoir", "non"].forEach(function (v) { h += '<button type="button" data-q="' + q[0] + '" data-v="' + v + '" aria-pressed="' + (a.v === v) + '">' + LABEL[v] + '</button>'; });
    h += '</div>';
    if (q[0] === "R") {
      var x = (brouillon.r.x || {}).v || "";
      h += '<div class="sous"><p><b>Sous-question facultative.</b> ' + esc(G.sousQuestionR) + '</p><div class="choix" role="group" aria-label="Réponse sous-question cultures">';
      ["oui", "revoir", "non"].forEach(function (v) { h += '<button type="button" data-sub="x" data-v="' + v + '" aria-pressed="' + (x === v) + '">' + LABEL[v] + '</button>'; });
      h += '</div></div>';
    }
    h += '<textarea data-q="' + q[0] + '" placeholder="Note (facultatif)" aria-label="Note ' + esc(q[1]) + '">' + esc(a.n) + '</textarea></div>';
  });
  var box = document.getElementById("gq"); box.innerHTML = h;
  box.querySelectorAll("button").forEach(function (b) {
    b.onclick = function () {
      var k = b.dataset.sub || b.dataset.q; brouillon.r[k] = brouillon.r[k] || { v: "", n: "" };
      brouillon.r[k].v = (brouillon.r[k].v === b.dataset.v) ? "" : b.dataset.v; sauver(); dessinerQuestions(); majBilan();
    };
  });
  box.querySelectorAll("textarea").forEach(function (t) { t.oninput = function () { var k = t.dataset.q; brouillon.r[k] = brouillon.r[k] || { v: "", n: "" }; brouillon.r[k].n = t.value; sauver(); majBilan(); }; });
}
function dessinerArchives() {
  var card = document.getElementById("arch"), box = document.getElementById("arch-liste"); if (!card) return;
  card.hidden = !archives.length; box.innerHTML = "";
  archives.forEach(function (s, i) {
    var row = document.createElement("div"); row.className = "enreg";
    row.innerHTML = '<div><b>' + esc(s.nom || "Projet sans nom") + '</b><br><small>' + esc(s.perimetre) + ' · ' + esc(new Date(s.le).toLocaleDateString("fr-FR")) + '</small></div>';
    var acts = document.createElement("div"); acts.style.cssText = "display:flex;gap:8px";
    var o = document.createElement("button"); o.type = "button"; o.className = "btn alt"; o.textContent = "Rouvrir"; o.onclick = function () { brouillon = JSON.parse(JSON.stringify(s.data)); sauver(); afficher(); window.scrollTo(0, 0); };
    var d = document.createElement("button"); d.type = "button"; d.className = "btn alt"; d.textContent = "Supprimer"; d.onclick = function () { archives.splice(i, 1); store("gouv.archives", archives); dessinerArchives(); };
    acts.appendChild(o); acts.appendChild(d); row.appendChild(acts); box.appendChild(row);
  });
}

/* ---------- Installation et mises à jour ---------- */
if ("serviceWorker" in navigator) { window.addEventListener("load", function () { navigator.serviceWorker.register("sw.js").catch(function () {}); }); }
