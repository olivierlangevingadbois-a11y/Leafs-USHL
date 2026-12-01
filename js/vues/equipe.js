/* =====================================================================
   PAGES D'ÉQUIPE : un tableau de bord par club de la ligue
   ---------------------------------------------------------------------
   Bandeau des 32 logos, puis la page de l'équipe choisie : sa fiche, son
   calendrier, sa formation et ses statistiques. L'adresse suit l'équipe
   (#equipes/BOSTON). Le calendrier sert aussi à «Mon club».
   ===================================================================== */
const ETAT_EQUIPE = {code: CONFIG.equipe, onglet: 'formation', periodes: {}, tri: {col: 'ov', desc: true}};

/* ---------- Calendrier ----------
   ushl.ca compte la saison en jours de simulation (Jour 1 à 143), sans vraies
   dates : la grille aligne 7 jours par rangée, et regroupe 4 semaines par
   période, comme un mois. */
const JOURS_SEMAINE = 7, SEMAINES_PERIODE = 4;
function periodesSaison(){
  const dernier = Math.max(1, ...ETAT.calendrier.matchs.map(m => m.jour));
  const semaines = Math.ceil(dernier / JOURS_SEMAINE);
  const periodes = [];
  for (let s = 0; s < semaines; s += SEMAINES_PERIODE){
    // une queue de moins de 2 semaines rejoint la période précédente
    const fin = (semaines - (s + SEMAINES_PERIODE) < 2) ? semaines : s + SEMAINES_PERIODE;
    periodes.push({debut: s * JOURS_SEMAINE + 1, fin: Math.min(dernier, fin * JOURS_SEMAINE), semaines: fin - s});
    if (fin === semaines) break;
  }
  return periodes;
}
function periodeDuJour(jour){
  const ps = periodesSaison();
  return Math.max(0, ps.findIndex(p => jour >= p.debut && jour <= p.fin));
}
/* Couleur de texte lisible sur la couleur du club (domicile). */
function texteSurCouleur(hex){
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = c => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b) > 0.35 ? '#0a0f18' : '#ffffff';
}
const libelleResultat = m => `${m.res} ${m.bp}-${m.bc}${m.prol ? ' (P)' : ''}`;

/* Fiche dérivée du calendrier : domicile, extérieur, 10 derniers, série. */
function bilanCalendrier(code){
  const joues = matchsDe(code).filter(m => m.joue);
  const fiche = ms => {
    const f = {w: 0, l: 0, t: 0};
    for (const m of ms) f[m.res === 'V' ? 'w' : m.res === 'D' ? 'l' : 't']++;
    return `${f.w}-${f.l}-${f.t}`;
  };
  let serie = null;
  for (const m of [...joues].reverse()){
    if (!serie) serie = {res: m.res, n: 0};
    if (m.res !== serie.res) break;
    serie.n++;
  }
  return {
    domicile: fiche(joues.filter(m => m.dom)), exterieur: fiche(joues.filter(m => !m.dom)),
    dix: fiche(joues.slice(-10)), serie: serie ? serie.res + serie.n : null,
    gf: joues.reduce((n, m) => n + m.bp, 0), ga: joues.reduce((n, m) => n + m.bc, 0), joues: joues.length
  };
}

/* Calendrier d'une équipe dans `zone`. `cle` mémorise la période affichée. */
function rendreCalendrier(code, zone, cle = 'equipe'){
  if (!zone) return;
  const matchs = matchsDe(code);
  if (!matchs.length){
    zone.innerHTML = '<p class="vide">Calendrier indisponible pour le moment : il arrive avec le prochain relevé de ushl.ca.</p>';
    return;
  }
  const periodes = periodesSaison();
  const courant = jourCourant();
  const idx = Math.min(periodes.length - 1, ETAT_EQUIPE.periodes[cle] ?? periodeDuJour(courant));
  ETAT_EQUIPE.periodes[cle] = idx;
  const p = periodes[idx];
  const parJour = new Map(matchs.map(m => [m.jour, m]));
  const couleur = CLUBS[code]?.couleur || '#1a4fa3';
  const prochain = matchs.find(m => !m.joue);

  let cases = '';
  for (let j = p.debut; j < p.debut + p.semaines * JOURS_SEMAINE; j++){
    if (j > p.fin){ cases += '<div class="cal-case hors"></div>'; continue; }
    const m = parJour.get(j);
    const classes = ['cal-case', m ? (m.dom ? 'dom' : 'ext') : 'libre',
      m?.joue ? 'joue' : '', j === courant ? 'courant' : '', m && m === prochain ? 'prochain' : ''].filter(Boolean).join(' ');
    const titre = m ? `Jour ${j} — ${m.dom ? 'contre' : 'à'} ${CLUBS[m.adv]?.nom || m.adv}` +
      (m.joue ? ` : ${m.res === 'V' ? 'victoire' : m.res === 'D' ? 'défaite' : 'nulle'} ${m.bp}-${m.bc}${m.prol ? ' en prolongation' : ''}` : ' (à venir)') : `Jour ${j}`;
    const contenu = m
      ? `<span class="cal-jour">${j}</span><span class="cal-adv">${imgLogo(m.adv, 'logo cal-logo')}<b>${m.dom ? '' : '@'}${CLUBS[m.adv]?.abr || m.adv}</b></span>`
        + `<span class="cal-res ${m.joue ? 'res-' + m.res : ''}">${m.joue ? libelleResultat(m) : (m === prochain ? 'prochain' : '&nbsp;')}</span>`
      : `<span class="cal-jour">${j}</span>`;
    const style = m?.dom ? ` style="--fond:${couleur}; --texte:${texteSurCouleur(couleur)}"` : '';
    cases += m?.joue && m.num
      ? `<a class="${classes}"${style} href="${URLS_USHL.match(m.num)}" target="_blank" rel="noopener" title="${echap(titre)} — sommaire du match">${contenu}</a>`
      : `<div class="${classes}"${style} title="${echap(titre)}">${contenu}</div>`;
  }
  const options = periodes.map((q, i) =>
    `<option value="${i}"${i === idx ? ' selected' : ''}>Jours ${q.debut} à ${q.fin}</option>`).join('');
  zone.innerHTML = `
    <div class="cal-tete">
      <button class="cal-fleche secondaire" data-cal="-1" aria-label="Période précédente"${idx === 0 ? ' disabled' : ''}>‹</button>
      <select class="cal-periode" aria-label="Période du calendrier">${options}</select>
      <button class="cal-fleche secondaire" data-cal="1" aria-label="Période suivante"${idx === periodes.length - 1 ? ' disabled' : ''}>›</button>
      <span class="note-outils">jour en cours : ${courant}</span>
    </div>
    <div class="cal-grille">${cases}</div>
    <div class="cal-legende">
      <span><i class="pastille-leg" style="background:${couleur}"></i>Domicile</span>
      <span><i class="pastille-leg ext"></i>Extérieur</span>
      <span><i class="pastille-leg courant"></i>Jour en cours</span>
      <span class="note-outils">V victoire · D défaite · N nulle · (P) prolongation — clic sur un match joué : son sommaire sur ushl.ca</span>
    </div>`;
  const changer = i => { ETAT_EQUIPE.periodes[cle] = i; rendreCalendrier(code, zone, cle); };
  zone.querySelector('.cal-periode').addEventListener('change', e => changer(+e.target.value));
  zone.querySelectorAll('.cal-fleche').forEach(b => b.addEventListener('click', () => changer(idx + +b.dataset.cal)));
}

/* ---------- Page d'une équipe ---------- */
function choisirEquipe(code, {adresse = true} = {}){
  if (!CLUBS[code]) return false;
  if (code !== ETAT_EQUIPE.code) ETAT_EQUIPE.periodes.equipe = undefined;
  ETAT_EQUIPE.code = code;
  if (vueCourante().vue !== 'equipes') ouvrirVue('equipes', {adresse: false});
  else rendreEquipe();
  if (adresse && location.hash !== '#equipes/' + code) history.replaceState(null, '', '#equipes/' + code);
  return true;
}
function rendreBandeauEquipes(){
  const zone = document.getElementById('equipesBandeau');
  if (!zone) return;
  // ordre du classement par section quand il est connu, sinon alphabétique
  const fiches = ETAT.classement.fiches;
  const ordre = [...LIGUE_EQUIPES].sort((a, b) => {
    const fa = fiches.find(f => f.equipe === a), fb = fiches.find(f => f.equipe === b);
    return (fa?.div || '').localeCompare(fb?.div || '') || a.localeCompare(b);
  });
  zone.innerHTML = ordre.map(code =>
    `<button class="eq-choix${code === ETAT_EQUIPE.code ? ' actif' : ''}${code === CONFIG.equipe ? ' mien' : ''}" data-equipe="${code}"
      title="${echap(CLUBS[code]?.nom || code)}" aria-pressed="${code === ETAT_EQUIPE.code}">${imgLogo(code, 'logo eq-logo')}<span>${CLUBS[code]?.abr || code}</span></button>`).join('');
  zone.querySelector('.eq-choix.actif')?.scrollIntoView?.({block: 'nearest', inline: 'center'});
}
function rendreEquipe(){
  const page = document.getElementById('equipePage');
  if (!page) return;
  const code = ETAT_EQUIPE.code, club = CLUBS[code] || {nom: code, couleur: '#1a4fa3'};
  rendreBandeauEquipes();
  if (location.hash.startsWith('#equipes') && location.hash !== '#equipes/' + code) history.replaceState(null, '', '#equipes/' + code);
  const f = ficheEquipe(code);
  const trie = classementTrie(ETAT.classement.fiches);
  const rang = trie.findIndex(x => x.equipe === code) + 1;
  const rangDiv = f?.div ? trie.filter(x => x.div === f.div).findIndex(x => x.equipe === code) + 1 : 0;
  const b = bilanCalendrier(code);
  const joueurs = joueursEquipe(code);
  const masse = joueurs.reduce((n, j) => n + (j.ct > 0 ? (j.salaire || 0) : 0), 0);
  const prochain = matchsDe(code).find(m => !m.joue);
  const ord = n => n + (n === 1 ? 'er' : 'e');
  page.style.setProperty('--equipe', club.couleur);
  page.innerHTML = `
    <div class="eq-tete">
      <div class="eq-tete-logo">${imgLogo(code, 'logo-ecusson')}</div>
      <div class="eq-tete-titre">
        <h2>${echap(club.nom)}</h2>
        <div class="eq-tete-fiche">${f ? `<b>${f.w}-${f.l}-${f.t}</b> · ${f.pts} pts` : 'aucun match'}${rang ? ` · ${ord(rang)} de la ligue` : ''}${rangDiv ? ` · ${ord(rangDiv)} ${echap(f.div)}` : ''}</div>
      </div>
      ${code === CONFIG.equipe ? '<span class="eq-mien">Mon club</span>' : ''}
    </div>
    <div class="sommaire">
      <div class="stat-carte"><div class="lbl">Domicile · Extérieur</div><div class="val">${b.domicile} · ${b.exterieur}</div>
        <div class="det">${b.joues} matchs au calendrier</div></div>
      <div class="stat-carte"><div class="lbl">10 derniers</div><div class="val">${b.dix}</div>
        <div class="det">${f?.serie ? 'série ' + f.serie : b.serie ? 'série ' + b.serie : '—'}</div></div>
      <div class="stat-carte"><div class="lbl">Buts pour · contre</div><div class="val">${f?.gf ?? b.gf} · ${f?.ga ?? b.ga}</div>
        <div class="det">différentiel ${((f?.gf ?? b.gf) - (f?.ga ?? b.ga)) > 0 ? '+' : ''}${(f?.gf ?? b.gf) - (f?.ga ?? b.ga)}</div></div>
      <div class="stat-carte"><div class="lbl">Prochain match</div><div class="val">${prochain ? `${prochain.dom ? 'vs' : '@'} ${CLUBS[prochain.adv]?.abr || prochain.adv}` : '—'}</div>
        <div class="det">${prochain ? `jour ${prochain.jour}` : 'saison terminée'}</div></div>
      <div class="stat-carte"><div class="lbl">Masse salariale</div><div class="val">${fmtArgentCourt(masse)}$</div>
        <div class="det">${joueurs.length} joueurs · OV moyen ${joueurs.length ? (joueurs.reduce((n, j) => n + j.ov, 0) / joueurs.length).toFixed(1) : '—'}</div></div>
    </div>
    <div class="segments eq-onglets" role="group" aria-label="Contenu de la page d'équipe">
      ${[['formation','Formation'],['calendrier','Calendrier'],['stats','Statistiques']].map(([k, l]) =>
        `<button data-onglet="${k}" class="${ETAT_EQUIPE.onglet === k ? 'actif' : ''}">${l}</button>`).join('')}
    </div>
    <div id="equipeContenu"></div>`;
  page.querySelectorAll('.eq-onglets button').forEach(bt => bt.addEventListener('click', () => {
    ETAT_EQUIPE.onglet = bt.dataset.onglet; rendreEquipe();
  }));
  const contenu = document.getElementById('equipeContenu');
  if (ETAT_EQUIPE.onglet === 'calendrier') rendreCalendrier(code, contenu, 'equipe');
  else if (ETAT_EQUIPE.onglet === 'formation'){
    contenu.innerHTML = tableFormationEquipe(code, joueurs);
    brancherTri(contenu.querySelector('table'), ETAT_EQUIPE.tri, rendreEquipe);
  }
  else contenu.innerHTML = tableStatsEquipe(code, joueurs);
}

/* Formation d'une équipe : forme, les 13 cotes, OV, profil, contrat — comme
   celle du club, triable, avec la mini-fiche au survol du nom. */
function tableFormationEquipe(code, joueurs){
  const tri = ETAT_EQUIPE.tri;
  const cols = [['forme','Forme','Forme sur les 5 derniers matchs : 🔥 en feu, 🧊 à froid'],['nom','Nom'],['no','No'],['po','PO'],['age','Âge'],
    ...COTES_COLONNES.map(c => [c, c === 'sc' ? 'SC' : c.toUpperCase()]),
    ['ov','OV'],['profil','Profil'],['salaire','Salaire'],['ct','CT']];
  const valeur = (j, c) => c === 'profil' ? j._profil.profil : c === 'forme' ? (formeDe(j, code)?.score ?? null) : j[c];
  const liste = [...joueurs].sort((a, b) => comparer(valeur(a, tri.col), valeur(b, tri.col), tri.desc));
  return `<div class="table-wrap"><table id="tableFormationEquipe" class="table-formation">${enteteTriable(cols, tri)}<tbody>`
    + liste.map(j => `<tr>${celluleForme(j, code)}<td>${badgePosition(j.po)}${nomAvecBulle(j, code)}${etiquetteEtat(j)}</td>`
      + `<td>${j.no ?? '—'}</td><td>${j.po}</td><td>${j.age}</td>${cellulesCotes(j)}`
      + `<td class="${j.ov>=82?'cote-elite':(j.ov>=78?'cote-forte':'')}"><strong>${j.ovEstime ? '~' : ''}${j.ov}</strong></td>`
      + `<td class="gauche">${etiquetteProfil(j)}</td><td>${fmtArgent(j.salaire)}</td><td>${j.ct ?? '—'}</td></tr>`).join('')
    + '</tbody></table></div>';
}
/* Statistiques de la saison d'une équipe : patineurs puis gardiens. */
function tableStatsEquipe(code, joueurs){
  const nb = v => v ?? '—';
  const lignes = joueurs.map(j => ({j, p: productionDe(j, code)})).filter(l => l.p && l.p.gp);
  const patineurs = lignes.filter(l => l.j.po !== 'G').sort((a, b) => (b.p.pts ?? 0) - (a.p.pts ?? 0) || (b.p.goals ?? 0) - (a.p.goals ?? 0));
  const gardiens = lignes.filter(l => l.j.po === 'G').sort((a, b) => (b.p.gp ?? 0) - (a.p.gp ?? 0));
  if (!lignes.length) return '<p class="vide">Aucun match disputé pour le moment.</p>';
  return `<div class="table-wrap"><table><thead><tr><th class="sans-tri">Patineurs</th><th class="sans-tri">PJ</th><th class="sans-tri">B</th>
    <th class="sans-tri">P</th><th class="sans-tri">PTS</th><th class="sans-tri">+/-</th><th class="sans-tri">PUN</th><th class="sans-tri">BAN</th>
    <th class="sans-tri">T</th><th class="sans-tri">MEÉ</th><th class="sans-tri">MIN</th></tr></thead><tbody>`
    + patineurs.map(({j, p}) => `<tr><td>${badgePosition(j.po)}${nomAvecBulle(j, code)}</td><td>${nb(p.gp)}</td><td>${nb(p.goals)}</td><td>${nb(p.assists)}</td>
      <td><strong>${nb(p.pts)}</strong></td><td>${fmtStat('plusminus', p.plusminus)}</td><td>${nb(p.pim)}</td><td>${nb(p.ppg)}</td>
      <td>${nb(p.shots)}</td><td>${nb(p.hits)}</td><td>${nb(p.mp)}</td></tr>`).join('')
    + (gardiens.length ? `<tr class="sous-entete"><td>Gardiens</td><td>PJ</td><td>V</td><td>D</td><td>N</td><td>MOY</td><td>%A</td><td>BL</td>
      <td colspan="3" class="gauche">MIN</td></tr>` + gardiens.map(({j, p}) => `<tr><td>${badgePosition('G')}${nomAvecBulle(j, code)}</td>
      <td>${nb(p.gp)}</td><td>${nb(p.w)}</td><td>${nb(p.l)}</td><td>${nb(p.t)}</td><td>${p.avg != null ? p.avg.toFixed(2) : '—'}</td>
      <td>${p.svpct != null ? p.svpct.toFixed(3).replace(/^0/, '') : '—'}</td><td>${nb(p.so)}</td><td colspan="3" class="gauche">${nb(p.mp)}</td></tr>`).join('') : '')
    + '</tbody></table></div>';
}
