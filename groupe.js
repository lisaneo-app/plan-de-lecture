/* Onglet Groupe : groupes autogérés, évaluations partagées (Firebase : authentification anonyme + Firestore). */
var FB = { db: null, uid: null, pret: null };
var GRP = { unsub: [], membres: [], evals: [], groupe: null, semaine: null };
var VOIR = { oui: "Oui", revoir: "À revoir", non: "Non" };
var ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function chargerScript(u) {
  return new Promise(function (ok, ko) { var s = document.createElement("script"); s.src = u; s.onload = ok; s.onerror = function () { ko(new Error(u)); }; document.head.appendChild(s); });
}
function fbPret() {
  if (FB.pret) return FB.pret;
  var base = "https://www.gstatic.com/firebasejs/10.14.1/";
  FB.pret = chargerScript(base + "firebase-app-compat.js")
    .then(function () { return Promise.all([chargerScript(base + "firebase-auth-compat.js"), chargerScript(base + "firebase-firestore-compat.js")]); })
    .then(function () {
      firebase.initializeApp(CFG.firebase);
      FB.db = firebase.firestore();
      return firebase.auth().signInAnonymously();
    })
    .then(function (c) { FB.uid = c.user.uid; })
    .catch(function (e) { FB.pret = null; throw e; });
  return FB.pret;
}
function initiale(p) { return esc(String(p || "?").trim().charAt(0).toUpperCase() || "?"); }
function codeAleatoire(nom) {
  var base = String(nom || "GROUPE").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 14) || "GROUPE";
  var a = new Uint8Array(5); crypto.getRandomValues(a);
  var suf = ""; for (var i = 0; i < 5; i++) suf += ALPHA.charAt(a[i] % ALPHA.length);
  return base + "-" + suf;
}
function arreterEcoutes() { GRP.unsub.forEach(function (f) { try { f(); } catch (e) {} }); GRP.unsub = []; }
function messageErreur(e) {
  var c = e && e.code || "";
  if (c === "permission-denied") return "Action refusée. Vérifie le code ou tes droits dans ce groupe.";
  if (c === "unavailable" || /network/i.test(String(e && e.message))) return "Pas de connexion. Réessaie dans un instant.";
  return "Une erreur est survenue. Réessaie dans un instant.";
}
function gmsg(t, bad) { var e = document.getElementById("grp-msg"); if (e) { e.textContent = t || ""; e.className = "discret" + (bad ? " erreur" : ""); } }

function vueGroupe(main) {
  main.innerHTML = '<p class="chargement">Connexion…</p>';
  arreterEcoutes();
  fbPret().then(function () {
    var s = store("grp");
    if (s && s.code) ouvrirGroupe(main, s.code); else ecranAccueil(main, false);
  }).catch(function () {
    main.innerHTML = '<section class="gcarte"><h2>Groupe indisponible</h2><p class="intro">La connexion au service de groupes a échoué. Vérifie ta connexion puis réessaie.</p><button type="button" class="btn" id="grp-retry">Réessayer</button></section>';
    document.getElementById("grp-retry").onclick = function () { vueGroupe(main); };
  });
}

/* ---------- Accueil : rejoindre ou créer ---------- */
function ecranAccueil(main, creation) {
  var prenomMemo = (store("grp.prenom") || "");
  var h = '<section class="gcarte">';
  if (!creation) {
    h += '<h2>Rejoindre mon groupe</h2><p class="intro">Entre le code donné par le responsable de ton petit groupe.</p>' +
      '<label class="fld">Code du groupe<input id="grp-code" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Par exemple FEMMES-K7Q3Z"></label>' +
      '<label class="fld">Mon prénom<input id="grp-prenom" maxlength="30" autocomplete="given-name" value="' + esc(prenomMemo) + '"></label>' +
      '<button class="btn" id="grp-join" type="button" style="width:100%">Rejoindre le groupe</button><p id="grp-msg" class="discret" role="status"></p>' +
      '<p class="discret" style="margin-top:14px">Tu es responsable d’un groupe ? <a href="#" id="grp-vers-creer">Créer un groupe</a></p>';
  } else {
    h += '<h2>Créer un groupe</h2><p class="intro">Tu deviens le responsable du groupe. Tu recevras un code à transmettre à tes membres.</p>' +
      '<label class="fld">Nom du groupe<input id="grp-nom" maxlength="60" placeholder="Par exemple Groupe de maison"></label>' +
      '<label class="fld">Mon prénom<input id="grp-prenom" maxlength="30" autocomplete="given-name" value="' + esc(prenomMemo) + '"></label>' +
      '<label class="fld">Code de création<input id="grp-cc" autocomplete="off" type="password" placeholder="Fourni par ton assemblée"></label>' +
      '<button class="btn" id="grp-creer" type="button" style="width:100%">Créer le groupe</button><p id="grp-msg" class="discret" role="status"></p>' +
      '<p class="discret" style="margin-top:14px"><a href="#" id="grp-vers-rejoindre">Retour</a></p>';
  }
  main.innerHTML = h + '</section>';
  var q = function (id) { return document.getElementById(id); };
  if (!creation) {
    q("grp-vers-creer").onclick = function (e) { e.preventDefault(); ecranAccueil(main, true); };
    q("grp-join").onclick = function () { rejoindre(main, q("grp-code").value, q("grp-prenom").value); };
  } else {
    q("grp-vers-rejoindre").onclick = function (e) { e.preventDefault(); ecranAccueil(main, false); };
    q("grp-creer").onclick = function () { creerGroupe(main, q("grp-nom").value, q("grp-prenom").value, q("grp-cc").value); };
  }
}
function dansUnAn() { return firebase.firestore.Timestamp.fromDate(new Date(Date.now() + 365 * 864e5)); }
function nettoyerCode(c) { return String(c || "").trim().toUpperCase().replace(/\s+/g, ""); }
function rejoindre(main, code, prenom) {
  code = nettoyerCode(code); prenom = String(prenom || "").trim();
  if (code.length < 8 || !prenom) { gmsg("Entre le code du groupe et ton prénom.", true); return; }
  gmsg("Vérification…");
  var ref = FB.db.collection("groups").doc(code);
  ref.get().then(function (d) {
    if (!d.exists) { gmsg("Ce code ne correspond à aucun groupe.", true); return; }
    if (d.data().ferme === true && (d.data().admins || []).indexOf(FB.uid) < 0) { gmsg("Ce groupe n’accepte plus de nouveaux membres.", true); return; }
    return ref.collection("membres").doc(FB.uid).set({ prenom: prenom, depuis: firebase.firestore.FieldValue.serverTimestamp(), expire: dansUnAn() }).then(function () {
      store("grp", { code: code }); store("grp.prenom", prenom); ouvrirGroupe(main, code);
    });
  }).catch(function (e) { gmsg(messageErreur(e), true); });
}
function creerGroupe(main, nom, prenom, cc) {
  nom = String(nom || "").trim(); prenom = String(prenom || "").trim();
  if (!nom || !prenom || !cc) { gmsg("Remplis le nom du groupe, ton prénom et le code de création.", true); return; }
  gmsg("Création en cours…");
  var code = codeAleatoire(nom), db = FB.db, T = firebase.firestore.FieldValue.serverTimestamp();
  var cr = db.collection("createurs").doc(FB.uid);
  cr.set({ code: cc }).then(function () {
    var b = db.batch();
    b.update(cr, { groupe: code });
    b.set(db.collection("groups").doc(code), { nom: nom, admins: [FB.uid], ferme: false, creeLe: T, expire: dansUnAn() });
    b.set(db.collection("groups").doc(code).collection("membres").doc(FB.uid), { prenom: prenom, depuis: T, expire: dansUnAn() });
    return b.commit();
  }).then(function () { store("grp", { code: code }); store("grp.prenom", prenom); ouvrirGroupe(main, code); })
    .catch(function (e) {
      if (e && e.code === "permission-denied") gmsg("Code de création refusé, ou un groupe existe déjà depuis cet appareil.", true);
      else gmsg(messageErreur(e), true);
    });
}

/* ---------- Vue du groupe ---------- */
function prolonger(ref, g) {
  var seuil = Date.now() + 300 * 864e5, e = g && g.expire && g.expire.toMillis ? g.expire.toMillis() : 0;
  if (e < seuil) { ref.update({ expire: dansUnAn() }).catch(function () {}); }
  ref.collection("membres").doc(FB.uid).update({ expire: dansUnAn() }).catch(function () {});
}
function ouvrirGroupe(main, code) {
  var ref = FB.db.collection("groups").doc(code);
  GRP.rafraichi = false; GRP.semaine = etat.semaine; GRP.membres = []; GRP.evals = []; GRP.groupe = null;
  main.innerHTML = '<div id="grp-racine"><p class="chargement">Chargement du groupe…</p></div>';
  var premier = true;
  GRP.unsub.push(ref.onSnapshot(function (d) {
    if (!d.exists) { store("grp", null); arreterEcoutes(); ecranAccueil(main, false); gmsg("Ce groupe n’existe plus.", true); return; }
    GRP.groupe = d.data(); GRP.groupe.id = code; dessinerGroupe(ref);
    if (!GRP.rafraichi) { GRP.rafraichi = true; prolonger(ref, GRP.groupe); }
  }, function (e) { store("grp", null); arreterEcoutes(); ecranAccueil(main, false); gmsg(e && e.code === "permission-denied" ? "Tu n’es plus membre de ce groupe." : messageErreur(e), true); }));
  GRP.unsub.push(ref.collection("membres").onSnapshot(function (s) {
    GRP.membres = s.docs.map(function (x) { var o = x.data(); o.uid = x.id; return o; });
    var moi = GRP.membres.filter(function (m) { return m.uid === FB.uid; })[0];
    if (!moi && !premier && GRP.membres.length) { store("grp", null); arreterEcoutes(); ecranAccueil(main, false); gmsg("Tu n’es plus membre de ce groupe.", true); return; }
    premier = false; if (GRP.groupe) dessinerGroupe(ref);
  }, function () {}));
  ecouterSemaine(ref);
}
function ecouterSemaine(ref) {
  if (GRP.unsubSem) { try { GRP.unsubSem(); } catch (e) {} }
  GRP.unsubSem = ref.collection("evals").where("semaine", "==", WEEKS[GRP.semaine].n).onSnapshot(function (s) {
    GRP.evals = s.docs.map(function (x) { return x.data(); });
    if (GRP.groupe && !GRP.saisie) dessinerGroupe(ref);
  }, function () {});
  GRP.unsub.push(function () { if (GRP.unsubSem) GRP.unsubSem(); });
}
function estAdmin() { return GRP.groupe && (GRP.groupe.admins || []).indexOf(FB.uid) >= 0; }
function monEval() { return GRP.evals.filter(function (e) { return e.uid === FB.uid; })[0] || null; }

function dessinerGroupe(ref) {
  var root = document.getElementById("grp-racine"); if (!root) return;
  if (document.activeElement && root.contains(document.activeElement) && /TEXTAREA|INPUT/.test(document.activeElement.tagName)) return;
  var G = CFG.gouvernail, w = WEEKS[GRP.semaine], n = GRP.membres.length, rep = GRP.evals.length, adm = estAdmin();
  var h = '<section class="gcarte"><h2>' + esc(GRP.groupe.nom) + '</h2><p class="intro">' + n + (n > 1 ? " membres" : " membre") + ' · Code du groupe : <b class="codegrp">' + esc(GRP.groupe.id) + '</b></p>';
  h += '<div class="pied-semaine" style="margin-bottom:8px"><button type="button" id="grp-prev" aria-label="Semaine précédente"' + (GRP.semaine <= 0 ? " disabled" : "") + '>‹</button><b style="align-self:center;text-align:center">Semaine ' + w.n + ' : ' + esc(cap(w.name)) + '</b><button type="button" id="grp-next" aria-label="Semaine suivante"' + (GRP.semaine >= WEEKS.length - 1 ? " disabled" : "") + '>›</button></div>';
  h += '<div style="display:flex;justify-content:space-between"><b>Ont répondu cette semaine</b><b>' + rep + ' / ' + n + '</b></div><div class="bar"><i style="width:' + (n ? Math.round(rep * 100 / n) : 0) + '%;background:linear-gradient(90deg,#ff8a5c,#c13fa0)"></i><i style="flex:1;background:#e6dff5"></i></div>';
  GRP.membres.slice().sort(function (a, b) { return String(a.prenom).localeCompare(String(b.prenom), "fr"); }).forEach(function (m) {
    var a = GRP.evals.some(function (e) { return e.uid === m.uid; }), isAd = (GRP.groupe.admins || []).indexOf(m.uid) >= 0;
    h += '<div class="mb"><div class="av">' + initiale(m.prenom) + '</div><b style="flex:1">' + esc(m.prenom) + (m.uid === FB.uid ? " (moi)" : "") + (isAd ? ' <small class="discret">· responsable</small>' : "") + '</b>' +
      (a ? '<span class="pill p-oui">A répondu</span>' : '<span class="pill" style="background:#b9b0d4">En attente</span>');
    if (adm && m.uid !== FB.uid) h += '<button type="button" class="mini" data-retire="' + esc(m.uid) + '" aria-label="Retirer ' + esc(m.prenom) + '">Retirer</button>' + (isAd ? "" : '<button type="button" class="mini" data-resp="' + esc(m.uid) + '">Responsable</button>');
    h += '</div>';
  });
  h += '</section>';

  /* Synthèse */
  h += '<section class="gcarte"><h2 style="font-size:1.15rem">Le gouvernail du groupe</h2><p class="intro" style="margin-bottom:8px">Réponses de la semaine, par question.</p>';
  G.questions.forEach(function (q) {
    var c = { oui: 0, revoir: 0, non: 0 }, t = 0;
    GRP.evals.forEach(function (e) { var v = e.r && e.r[q[0]] && e.r[q[0]].v; if (c[v] != null) { c[v]++; t++; } });
    h += '<div><b>' + esc(q[0]) + ' · ' + esc(q[1]) + '</b><div class="bar">' + (t ? '<i style="width:' + c.oui * 100 / t + '%;background:#2f8a55"></i><i style="width:' + c.revoir * 100 / t + '%;background:#c98512"></i><i style="width:' + c.non * 100 / t + '%;background:#c4443f"></i>' : '<i style="flex:1;background:#e6dff5"></i>') + '</div></div>';
  });
  h += '<p class="discret">Vert : oui · Orangé : à revoir · Rouge : non</p></section>';

  /* Ma saisie */
  var me = monEval() || { r: {} };
  h += '<h2 class="titre-section">Mes réponses, partagées avec le groupe</h2><div id="grp-gq">';
  G.questions.forEach(function (q) {
    var a = (me.r || {})[q[0]] || { v: "", n: "" };
    h += '<div class="gq" data-l="' + q[0] + '"><div class="tete"><div class="lettre">' + q[0] + '</div><div class="q"><b>' + esc(q[1]) + '</b>' + esc(q[2]) + '</div></div><div class="choix" role="group">';
    ["oui", "revoir", "non"].forEach(function (v) { h += '<button type="button" data-q="' + q[0] + '" data-v="' + v + '" aria-pressed="' + (a.v === v) + '">' + VOIR[v] + '</button>'; });
    h += '</div><textarea data-q="' + q[0] + '" maxlength="500" placeholder="Note (facultatif)" aria-label="Note ' + esc(q[1]) + '">' + esc(a.n) + '</textarea></div>';
  });
  h += '</div><p id="grp-msg" class="discret" role="status"></p>';

  /* Réponses des autres */
  h += '<section class="gcarte"><h2 style="font-size:1.15rem">Les réponses du groupe</h2>';
  var autres = GRP.evals.filter(function (e) { return e.uid !== FB.uid; });
  if (!autres.length) h += '<p class="discret">Aucune réponse des autres membres pour cette semaine.</p>';
  autres.forEach(function (e) {
    h += '<div class="rep"><div class="mb" style="border:0;padding:0"><div class="av">' + initiale(e.prenom) + '</div><b style="flex:1">' + esc(e.prenom) + '</b></div>';
    G.questions.forEach(function (q) {
      var a = e.r && e.r[q[0]]; if (!a || !a.v) return;
      h += '<div class="ligne-rep"><b>' + q[0] + '</b> <span class="pill p-' + (a.v === "oui" ? "oui" : a.v === "non" ? "non" : "rev") + '">' + VOIR[a.v] + '</span>' + (a.n ? ' <span>' + esc(a.n) + '</span>' : "") + '</div>';
    });
    h += '</div>';
  });
  h += '</section>';

  /* Gestion */
  h += '<section class="gcarte"><h2 style="font-size:1.15rem">Gérer ma place</h2><div class="actions">';
  if (adm) {
    h += '<button type="button" class="btn alt" id="grp-copier">Copier le code</button><button type="button" class="btn alt" id="grp-ferme">' + (GRP.groupe.ferme ? "Rouvrir aux nouveaux" : "Fermer aux nouveaux") + '</button><button type="button" class="btn alt" id="grp-suppr">Supprimer le groupe</button>';
  }
  h += '<button type="button" class="btn alt" id="grp-quitter">Quitter le groupe</button></div></section>';
  root.innerHTML = h;
  lierGroupe(ref);
}

function lierGroupe(ref) {
  var q = function (id) { return document.getElementById(id); };
  q("grp-prev").onclick = function () { GRP.semaine = Math.max(0, GRP.semaine - 1); GRP.evals = []; ecouterSemaine(ref); dessinerGroupe(ref); };
  q("grp-next").onclick = function () { GRP.semaine = Math.min(WEEKS.length - 1, GRP.semaine + 1); GRP.evals = []; ecouterSemaine(ref); dessinerGroupe(ref); };
  var box = q("grp-gq"), tmp = null;
  var local = JSON.parse(JSON.stringify((monEval() || { r: {} }).r || {}));
  function enregistrer() {
    var d = { uid: FB.uid, prenom: (GRP.membres.filter(function (m) { return m.uid === FB.uid; })[0] || {}).prenom || "", semaine: WEEKS[GRP.semaine].n, r: local, maj: firebase.firestore.FieldValue.serverTimestamp(), expire: dansUnAn() };
    ref.collection("evals").doc(FB.uid + "_" + d.semaine).set(d).then(function () { gmsg("Enregistré et partagé avec le groupe."); GRP.saisie = false; }).catch(function (e) { gmsg(messageErreur(e), true); });
  }
  box.querySelectorAll("button").forEach(function (b) {
    b.onclick = function () {
      var l = b.dataset.q; local[l] = local[l] || { v: "", n: "" };
      local[l].v = local[l].v === b.dataset.v ? "" : b.dataset.v;
      box.querySelectorAll('button[data-q="' + l + '"]').forEach(function (x) { x.setAttribute("aria-pressed", x.dataset.v === local[l].v); });
      GRP.saisie = true; enregistrer();
    };
  });
  box.querySelectorAll("textarea").forEach(function (t) {
    t.oninput = function () { var l = t.dataset.q; local[l] = local[l] || { v: "", n: "" }; local[l].n = t.value; GRP.saisie = true; clearTimeout(tmp); tmp = setTimeout(enregistrer, 900); };
    t.onblur = function () { if (GRP.saisie) { clearTimeout(tmp); enregistrer(); } };
  });
  var cp = q("grp-copier"); if (cp) cp.onclick = function () { try { navigator.clipboard.writeText(GRP.groupe.id); gmsg("Code copié. Transmets-le à tes membres."); } catch (e) { gmsg("Code : " + GRP.groupe.id); } };
  var fe = q("grp-ferme"); if (fe) fe.onclick = function () { ref.update({ ferme: !GRP.groupe.ferme }).catch(function (e) { gmsg(messageErreur(e), true); }); };
  document.querySelectorAll("[data-retire]").forEach(function (b) {
    b.onclick = function () { if (confirm("Retirer ce membre du groupe ?")) ref.collection("membres").doc(b.dataset.retire).delete().catch(function (e) { gmsg(messageErreur(e), true); }); };
  });
  document.querySelectorAll("[data-resp]").forEach(function (b) {
    b.onclick = function () { ref.update({ admins: firebase.firestore.FieldValue.arrayUnion(b.dataset.resp) }).catch(function (e) { gmsg(messageErreur(e), true); }); };
  });
  q("grp-quitter").onclick = function () {
    if (!confirm("Quitter ce groupe ? Tu pourras le rejoindre à nouveau avec le code.")) return;
    var seul = estAdmin() && (GRP.groupe.admins || []).length <= 1 && GRP.membres.length > 1;
    if (seul) { gmsg("Nomme d’abord un autre responsable avant de quitter.", true); return; }
    ref.collection("membres").doc(FB.uid).delete().then(function () { store("grp", null); arreterEcoutes(); afficher(); }).catch(function (e) { gmsg(messageErreur(e), true); });
  };
  var su = q("grp-suppr"); if (su) su.onclick = function () {
    if (!confirm("Supprimer définitivement ce groupe et toutes ses réponses ? Cette action est irréversible.")) return;
    var tout = []; GRP.membres.forEach(function (m) { tout.push(ref.collection("membres").doc(m.uid)); });
    ref.collection("evals").get().then(function (s) {
      var b = FB.db.batch(); s.docs.forEach(function (d) { b.delete(d.ref); }); b.commit().then(function () {
        var b2 = FB.db.batch(); GRP.membres.forEach(function (m) { if (m.uid !== FB.uid) b2.delete(ref.collection("membres").doc(m.uid)); });
        return b2.commit();
      }).then(function () { return ref.delete(); }).then(function () { return ref.collection("membres").doc(FB.uid).delete(); })
        .then(function () { store("grp", null); arreterEcoutes(); afficher(); }).catch(function (e) { gmsg(messageErreur(e), true); });
    }).catch(function (e) { gmsg(messageErreur(e), true); });
  };
}
