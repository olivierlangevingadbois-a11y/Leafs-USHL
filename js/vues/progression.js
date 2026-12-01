/* ---------- Progression ---------- */
const BADGES_NIVEAUX = {
  memorable:'<span class="badge-etat memorable">Mémorable</span>',
  excellente:'<span class="badge-etat excellente">Excellente</span>',
  satisfaisante:'<span class="badge-etat satisfaisante">Satisfaisante</span>',
  correcte:'<span class="badge-etat correcte">Correcte</span>',
  decevante:'<span class="badge-etat decevante">Décevante</span>',
  oublier:'<span class="badge-etat oublier">À oublier</span>',
  sousmemo:'<span class="badge-etat sousmemo">Sous le Mémorable</span>',
  indef:'<span class="badge-etat indef">à définir</span>'
};
/* Projection sur la saison complète : le total actuel ramené au nombre de
   matchs de l'équipe (84). Elle n'entre pas dans l'évaluation officielle,
   qui porte sur les totaux réels — c'est un indicateur de rythme. Seules les
   statistiques cumulatives (buts, points, mises en échec…) se projettent ;
   un pourcentage ou un ratio garde sa valeur. La base est le nombre de matchs
   de l'ÉQUIPE : un joueur blessé ou un gardien partagé garde sa part. */
function matchsSaisonClub(){
  return matchsDe(CONFIG.equipe).length || CONFIG.matchsSaison;
}
function projectionSaison(cle, valeur, prod){
  const joues = matchsEquipe(), saison = matchsSaisonClub();
  if (!STATS_DEF[cle]?.rythme || valeur === null || valeur === undefined || !isFinite(valeur)) return null;
  if (!prod || prod._reference || joues <= 0 || joues >= saison) return null;
  return valeur * saison / joues;
}
/* Évaluation d'un joueur sur chaque statistique de son profil : le statut
   officiel (total réel) et, pour une statistique cumulative en cours de
   saison, le statut que donnerait la projection sur 84 matchs. `attendu` est
   le statut qui sert aux alertes, aux filtres et au ModS estimé : la
   projection quand elle existe, sinon le réel. */
function evaluerJoueur(j, prod, ctx, matrices, overrides){
  return (j._profil.stats || []).map(cle => {
    const s = seuilsPour(j, cle, matrices, overrides);
    const ev = evaluerStat(cle, valeurStat(j, prod, cle, ctx), s.seuils);
    const proj = projectionSaison(cle, ev.valeur, prod);
    const evProj = proj !== null ? evaluerStat(cle, proj, s.seuils) : null;
    return {cle, ev, evProj, proj, attendu: evProj || ev, source: s.source};
  });
}
const enDifficulteStatut = st => st === 'decevante' || st === 'oublier';
function fmtMod(v){ return v===null||v===undefined ? '—' : (v>0?'+':'')+v; }
function rendreProgression(){
  const matrices = chargerMatrices();
  const overrides = chargerOverrides();
  const grille = $('#progGrille');
  const ctx = {
    pmRangs: calculerPmRangs(ETAT.scoring.patineurs),
    limites: ETAT.limites
  };
  let html = '';
  for (const j of ETAT.roster){
    const p = j._profil;
    const prod = productionDe(j);
    const grpF = j.po==='G'?'g':(j.po==='D'?'d':'av');
    const evals = evaluerJoueur(j, prod, ctx, matrices, overrides);
    // filtres et ModS : sur le rythme (projection) en cours de saison
    const nbMemo = evals.filter(e=>e.attendu.statut==='memorable').length;
    const nbDiff = evals.filter(e=>enDifficulteStatut(e.attendu.statut)).length;
    const projete = evals.some(e=>e.evProj);
    const f = ETAT.filtreProg;
    if (f==='av'&&grpF!=='av') continue;
    if (f==='d'&&grpF!=='d') continue;
    if (f==='g'&&grpF!=='g') continue;
    if (f==='memo'&&nbMemo===0) continue;
    if (f==='difficulte'&&nbDiff===0) continue;

    const mods = modsEstime(evals.map(e=>({ev: e.attendu})));
    const four = fourchetteRecote(j, mods);
    const tag = j.po==='G' ? 'g-tag' : (j.po==='D' ? 'd-tag' : '');
    html += `<div class="joueur-carte" data-grp="${grpF}">
      <div class="jc-tete">
        <span class="jc-nom">${echap(j.nom)}</span>
        <span class="profil-tag ${tag}">${p.profil}</span>
        <span class="jc-meta">${j.age} ans · OV ${j.ov}<br>${fmtArgent(j.salaire)} · ${j.ct} an${j.ct>1?'s':''}</span>
      </div>
      <div class="jc-mods">ModA ${fmtMod(modA(j))} · ModS ${projete ? '<span title="D\'après la projection sur la saison complète">projeté</span>' : 'estimé'} <b>${fmtMod(mods)}</b>${mods!==null?` · Recote probable des cotes-clés : <b>${fmtMod(four.min)}</b> à <b>${fmtMod(four.max)}</b>`:''}</div>
      <div class="jc-corps">`;
    for (const {cle, ev, proj, evProj} of evals){
      const def = STATS_DEF[cle];
      const cleJoueur = normaliserNom(j.nom);
      const seuils = ev.seuils;
      const memoSeuil = seuils ? seuils[0] : null;
      // barre : échelle linéaire de Décevante (10 %) à Mémorable (90 %)
      let pctBarre = 0, jalons = '', pos = null;
      if (seuils && ev.valeur!==null && isFinite(ev.valeur)
          && memoSeuil!==null && seuils[4]!==null && memoSeuil>seuils[4]){
        const dec = seuils[4], memo = memoSeuil;
        pos = v => 10 + 80*Math.max(0, Math.min(1, (v-dec)/(memo-dec)));
        pctBarre = pos(ev.valeur);
        jalons = [1,2,3].map(i=> seuils[i]!==null?`<div class="jalon" style="left:${pos(seuils[i]).toFixed(1)}%" title="${NIVEAUX[i].nom} : ${fmtStat(cle,seuils[i])}"></div>`:'').join('')
               + `<div class="jalon memo" style="left:90%" title="Mémorable : ${fmtStat(cle,memo)}"></div>`;
      } else if (ev.valeur!==null && memoSeuil!==null && memoSeuil>0){
        pos = v => Math.max(0, Math.min(100, v/memoSeuil*90));
        pctBarre = pos(ev.valeur);
        jalons = `<div class="jalon memo" style="left:90%" title="Mémorable : ${fmtStat(cle,memoSeuil)}"></div>`;
      }
      let detailRang = '';
      if (cle==='pmrang'){
        const r = ctx.pmRangs.get(normaliserNom(j.nom));
        if (r) detailRang = ` <span class="att">(${r.rang}ᵉ/${r.total} · ${r.pm>0?'+':''}${r.pm})</span>`;
      }
      html += `<div class="stat-ligne">
        <div class="sl-tete">
          <span class="nom-stat">${def.nom}${BADGES_NIVEAUX[ev.statut]||''}</span>
          <span class="valeurs">
            ${ev.valeur!==null?fmtStat(cle,ev.valeur):'—'}${detailRang}
            <span class="att"> / Mémorable </span>
            <input class="att-input" type="number" step="any" data-joueur="${cleJoueur}" data-stat="${cle}"
              value="${memoSeuil!==null?memoSeuil:''}" placeholder="—" title="Seuil Mémorable ${def.nom} — modifiable (à dépasser strictement)">
          </span>
        </div>
        <div class="barre">
          ${jalons}
          ${proj !== null && pos ? `<div class="proj-marque" style="left:${pos(proj).toFixed(1)}%" title="Projection sur ${matchsSaisonClub()} matchs : ${fmtStat(cle, proj)}"></div>` : ''}
          <div class="rempli ${ev.statut==='memorable'?'memo':''}" style="width:${pctBarre.toFixed(1)}%"></div>
        </div>
        ${proj !== null ? `<div class="sl-proj">Projection sur ${matchsSaisonClub()} matchs : <b>${fmtStat(cle, proj)}</b>${BADGES_NIVEAUX[evProj.statut] || ''}</div>` : ''}
      </div>`;
    }
    html += `</div>`;
    if (prod && prod._reference){
      html += `<div class="jc-note">Repère : saison précédente complète (aucun match encore disputé cette saison). Les barres reflètent ces totaux face aux seuils actuels.</div>`;
    } else if (prod && prod.mp === null && j.po !== 'G' && (j._profil.stats||[]).some(c=>['mp','mg','hits20','shots20'].includes(c))){
      html += `<div class="jc-note">Minutes jouées indisponibles pour le moment (page XtraStats) : les statistiques par 20 minutes ne peuvent pas être évaluées.</div>`;
    }
    if (!prod){
      html += `<div class="jc-note">Aucune production disponible pour ce joueur.</div>`;
    }
    html += `</div>`;
  }
  grille.innerHTML = html || '<p style="color:var(--txt-faint)">Aucun joueur ne correspond au filtre.</p>';
  grille.querySelectorAll('.att-input').forEach(inp=>{
    inp.addEventListener('change', ()=>{
      const o = chargerOverrides();
      const cleJ = inp.dataset.joueur, cleS = inp.dataset.stat;
      if (!o[cleJ]) o[cleJ] = {};
      if (inp.value==='') delete o[cleJ][cleS];
      else o[cleJ][cleS] = Number(inp.value);
      sauverOverrides(o);
      flash('Cible Mémorable enregistrée');
      rendreProgression();
    });
  });
}
