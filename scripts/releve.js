#!/usr/bin/env node
/* =====================================================================
   RELEVÉ DE USHL.CA → data/releve.js

   Lit la ligue au complet directement sur ushl.ca (API JSON + classement +
   XtraStats) et écrit le relevé intégré à la page : c'est ce qui s'affiche
   à l'ouverture, avant même que le navigateur ait joint le site, et hors
   ligne. Sans dépendance : Node 18 ou plus.

       npm run releve

   L'action GitHub .github/workflows/releve.yml le lance à heure fixe et
   enregistre le fichier s'il a changé. Si le site ne répond pas ou renvoie
   un relevé incomplet, rien n'est écrit : le relevé précédent demeure.
   ===================================================================== */
const fs = require('fs');
const path = require('path');
const U = require('../js/ushl.js');

const SORTIE = path.join(__dirname, '..', 'data', 'releve.js');
const DELAI_MS = 30000;

/* ushl.ca a un filtre anti-robots : sur une rafale de requêtes, il répond
   «200» avec une page «One moment, please…». `valider` la reconnaît et la
   requête est refaite après une pause croissante. */
const PAGE_ANTI_ROBOT = /One moment, please/i;
async function lire(url, {essais = 4, valider = t => !PAGE_ANTI_ROBOT.test(t)} = {}){
  let derniere;
  for (let i = 1; i <= essais; i++){
    try {
      const rep = await fetch(url, {signal: AbortSignal.timeout(DELAI_MS), headers: {'user-agent': 'releve-ushl'}});
      if (!rep.ok) throw new Error('HTTP ' + rep.status);
      const texte = await rep.text();
      if (!valider(texte)) throw new Error(PAGE_ANTI_ROBOT.test(texte) ? 'filtre anti-robots' : 'réponse inattendue');
      return texte;
    } catch (e){
      derniere = e;
      if (i < essais) await new Promise(r => setTimeout(r, 3000 * i));
    }
  }
  throw new Error(`${url} : ${derniere.message}`);
}
const estJsonData = t => { try { return Array.isArray(JSON.parse(t).data); } catch { return false; } };
async function lireApi(url){
  return JSON.parse(await lire(url, {valider: estJsonData})).data;
}
/* Une page secondaire qui manque n'empêche pas le relevé. */
const facultatif = promesse => promesse.catch(e => { console.warn('  ⚠ ' + e.message); return null; });

function verifier({equipes, patineurs, gardiens}){
  const codes = Object.keys(equipes);
  const maigres = codes.filter(c => equipes[c].filter(j => !U.estFictif(j.nom)).length < 15);
  if (codes.length < 30) throw new Error(`${codes.length} équipes seulement dans la réponse de l'API`);
  if (maigres.length) throw new Error(`alignement incomplet : ${maigres.join(', ')}`);
  if (patineurs.length < 300) throw new Error(`${patineurs.length} patineurs seulement dans les statistiques`);
  if (gardiens.length < 30) throw new Error(`${gardiens.length} gardiens seulement dans les statistiques`);
}

/* Calendrier du relevé précédent (si la page du calendrier ne répond pas). */
/* ---------- Forme des joueurs (sommaires des matchs) ----------
   Les sommaires déjà lus sont gardés dans .cache/sommaires (cache de l'action
   GitHub entre deux exécutions) : seuls les nouveaux matchs sont demandés. */
const CACHE_SOMMAIRES = path.join(__dirname, '..', '.cache', 'sommaires');
async function lireSommaires(nums){
  fs.mkdirSync(CACHE_SOMMAIRES, {recursive: true});
  const sommaires = new Map();
  let lus = 0, manques = 0;
  for (const num of nums){
    const fichier = path.join(CACHE_SOMMAIRES, num + '.json');
    if (fs.existsSync(fichier)){ sommaires.set(num, JSON.parse(fs.readFileSync(fichier, 'utf8'))); continue; }
    try {
      const html = await lire(U.URLS_USHL.match(num), {valider: t => !!U.parseSommaireMatch(t)});
      const s = U.parseSommaireMatch(html);
      fs.writeFileSync(fichier, JSON.stringify(s));
      sommaires.set(num, s); lus++;
      await new Promise(r => setTimeout(r, 700));   // pas de rafale : filtre anti-robots
    } catch (e){ manques++; console.warn('  ⚠ sommaire ' + num + ' : ' + e.message); }
  }
  return {sommaires, lus, manques};
}
function relevePrecedent(){
  try { return new Function(fs.readFileSync(SORTIE, 'utf8') + ';return USHL_RELEVE')(); }
  catch { return null; }
}

function calendrierPrecedent(){
  return (relevePrecedent()?.calendrier || []).map(t => U.decompacter(U.CLES_MATCH, t));
}

const objet = (cles, o) => Object.entries(o).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(U.compacter(cles, v))}`).join(',\n');

/* Une rangée par ligne : les enregistrements automatiques restent lisibles
   dans l'historique (un échange = deux lignes qui changent). */
const lignes = (cles, liste) => liste.map(o => '  ' + JSON.stringify(U.compacter(cles, o))).join(',\n');
function ecrire(r){
  const equipes = Object.keys(r.equipes).map(code =>
    ` ${JSON.stringify(code)}: [\n${lignes(U.CLES_JOUEUR, r.equipes[code])}\n ]`).join(',\n');
  const minutes = Object.entries(r.minutes).map(([k, v]) => `  ${JSON.stringify(k)}: ${v}`).join(',\n');
  const texte = `/* Relevé de ushl.ca — produit par scripts/releve.js. Ne pas modifier à la main :
   «npm run releve» le régénère. Formats : voir les CLES_* de js/ushl.js. */
const USHL_RELEVE = {
date: ${JSON.stringify(r.date)},
equipes: {
${equipes}
},
patineurs: [
${lignes(U.CLES_PATINEUR, r.patineurs)}
],
gardiens: [
${lignes(U.CLES_GARDIEN, r.gardiens)}
],
classement: [
${lignes(U.CLES_FICHE, r.classement)}
],
classementOfficiel: ${r.classementOfficiel},
dateMinutes: ${JSON.stringify(r.dateMinutes)},
minutes: {
${minutes}
},
reference: [
${lignes(U.CLES_XTRA, r.reference)}
],
calendrier: [
${lignes(U.CLES_MATCH, r.calendrier)}
],
jourForme: ${JSON.stringify(r.jourForme)},
forme: {
${objet(U.CLES_FORME, r.forme.patineurs)}
},
formeGardiens: {
${objet(U.CLES_FORME_G, r.forme.gardiens)}
}
};
`;
  fs.mkdirSync(path.dirname(SORTIE), {recursive: true});
  fs.writeFileSync(SORTIE, texte);
}

(async () => {
  console.log('Relevé de ushl.ca…');
  // une requête à la fois : une rafale déclencherait le filtre anti-robots
  const joueurs = await lireApi(U.REQUETES_API.joueurs);
  const statsP = await lireApi(U.REQUETES_API.patineurs);
  const statsG = await lireApi(U.REQUETES_API.gardiens);
  const pageClassement = await facultatif(lire(U.URLS_USHL.classement, {valider: t => U.parseClassement(t).length >= 30}));
  const pageXtra = await facultatif(lire(U.URLS_USHL.xtra, {valider: t => U.parseXtraLigue(t).length >= 100}));
  const pageCalendrier = await facultatif(lire(U.URLS_USHL.calendrier, {valider: t => U.parseCalendrier(t).length >= 1000}));
  const r = {
    date: new Date().toISOString(),
    equipes: U.equipesDepuisApi(joueurs),
    patineurs: U.patineursDepuisApi(statsP),
    gardiens: U.gardiensDepuisApi(statsG)
  };
  verifier(r);

  const officiel = pageClassement ? U.parseClassement(pageClassement) : [];
  r.classementOfficiel = officiel.length >= 30;
  r.classement = r.classementOfficiel ? officiel : U.classementDepuisStats(r.patineurs, r.gardiens);

  // calendrier : sans la page, on garde celui du relevé précédent plutôt qu'un calendrier vide
  r.calendrier = pageCalendrier ? U.parseCalendrier(pageCalendrier) : calendrierPrecedent();

  const xtra = pageXtra ? U.parseXtraLigue(pageXtra) : [];
  r.dateMinutes = pageXtra ? U.dateXtra(pageXtra) : null;
  // Avant le premier match, XtraStats montre encore la saison précédente :
  // ses totaux servent de référence, pas de minutes de la saison en cours.
  const archive = !r.patineurs.some(p => p.gp > 0) && xtra.some(x => x.gp > 0);
  r.minutes = archive ? {} : U.minutesDepuisXtra(xtra);
  r.reference = archive ? xtra : [];

  // forme sur les 5 derniers matchs de chaque équipe
  const joues = r.calendrier.filter(m => m.bv !== null && m.num);
  const nums = new Set();
  for (const eq of new Set(joues.flatMap(m => [m.vis, m.loc])))
    joues.filter(m => m.vis === eq || m.loc === eq).slice(-U.MATCHS_FORME).forEach(m => nums.add(m.num));
  const {sommaires, lus, manques} = await lireSommaires([...nums].sort((a, b) => a - b));
  if (sommaires.size){
    r.forme = U.formeDepuisSommaires(r.calendrier, sommaires);
    r.jourForme = joues.at(-1)?.jour ?? null;
  } else {
    const p = relevePrecedent();   // aucun sommaire lisible : on garde la forme précédente
    r.forme = {patineurs: Object.fromEntries(Object.entries(p?.forme || {}).map(([k, t]) => [k, U.decompacter(U.CLES_FORME, t)])),
      gardiens: Object.fromEntries(Object.entries(p?.formeGardiens || {}).map(([k, t]) => [k, U.decompacter(U.CLES_FORME_G, t)]))};
    r.jourForme = p?.jourForme ?? null;
  }

  ecrire(r);
  console.log(`  forme : ${Object.keys(r.forme.patineurs).length} patineurs, ${Object.keys(r.forme.gardiens).length} gardiens`
    + ` (${nums.size} sommaires, ${lus} lus maintenant${manques ? `, ${manques} manquants` : ''})`);
  const nbJoueurs = Object.values(r.equipes).reduce((n, e) => n + e.length, 0);
  console.log(`  ${Object.keys(r.equipes).length} équipes, ${nbJoueurs} joueurs`);
  console.log(`  ${r.patineurs.length} patineurs et ${r.gardiens.length} gardiens (statistiques)`);
  console.log(`  calendrier : ${r.calendrier.length} matchs, ${r.calendrier.filter(m => m.bv !== null).length} joués${pageCalendrier ? '' : ' (relevé précédent)'}`);
  console.log(`  classement ${r.classementOfficiel ? 'officiel' : 'calculé des décisions des gardiens'} : ${r.classement.length} équipes`);
  console.log(archive
    ? `  saison pas commencée : ${r.reference.length} joueurs de référence (XtraStats du ${r.dateMinutes})`
    : `  minutes jouées : ${Object.keys(r.minutes).length} patineurs` + (r.dateMinutes ? ` (XtraStats du ${r.dateMinutes})` : ''));
  console.log('→ ' + path.relative(process.cwd(), SORTIE));
})().catch(e => {
  console.error('Relevé abandonné, fichier précédent conservé : ' + e.message);
  process.exit(1);
});
