/* =====================================================================
   POSTE DU DG — USHL PRO (tableau de bord, un club au choix parmi les 32)
   Monofichier vanilla HTML/CSS/JS — aucune dépendance, aucun build.
   Données : API JSON de ushl.ca (voir js/ushl.js), relevé intégré en secours.
   ===================================================================== */
'use strict';

/* ------------------ LES 32 CLUBS DE LA USHL PRO ------------------
   Le tableau de bord n'appartient à aucun club en particulier : chaque DG
   choisit le sien dans les Réglages et l'application s'habille à ses couleurs.
   Le choix est conservé dans le navigateur, une installation par DG. */
const CLUBS = {
  'TORONTO':    {nom:'Maple Leafs de Toronto',    couleur:'#00205B', abr:'TOR'},
  'BOSTON':     {nom:'Bruins de Boston',          couleur:'#FFB81C', abr:'BOS'},
  'OTTAWA':     {nom:"Sénateurs d'Ottawa",        couleur:'#C8102E', abr:'OTT'},
  'NEWJERSEY':  {nom:'Devils du New Jersey',      couleur:'#CE1126', abr:'NJD'},
  'NYRANGERS':  {nom:'Rangers de New York',       couleur:'#0038A8', abr:'NYR'},
  'ISLANDERS':  {nom:'Islanders de New York',     couleur:'#00539B', abr:'NYI'},
  'MONTREAL':   {nom:'Canadiens de Montréal',     couleur:'#AF1E2D', abr:'MTL'},
  'FLORIDE':    {nom:'Panthers de la Floride',    couleur:'#C8102E', abr:'FLA'},
  'CAROLINA':   {nom:'Hurricanes de la Caroline', couleur:'#CC0000', abr:'CAR'},
  'CHICAGO':    {nom:'Blackhawks de Chicago',     couleur:'#CF0A2C', abr:'CHI'},
  'COLORADO':   {nom:'Avalanche du Colorado',     couleur:'#6F263D', abr:'COL'},
  'VANCOUVER':  {nom:'Canucks de Vancouver',      couleur:'#00205B', abr:'VAN'},
  'CALGARY':    {nom:'Flames de Calgary',         couleur:'#D2001C', abr:'CGY'},
  'EDMONTON':   {nom:"Oilers d'Edmonton",         couleur:'#FF4C00', abr:'EDM'},
  'MINNESOTA':  {nom:'Wild du Minnesota',         couleur:'#154734', abr:'MIN'},
  'LOSANGELES': {nom:'Kings de Los Angeles',      couleur:'#A2AAAD', abr:'LAK'},
  'SANJOSE':    {nom:'Sharks de San Jose',        couleur:'#006D75', abr:'SJS'},
  'ANAHEIM':    {nom:"Ducks d'Anaheim",           couleur:'#F47A38', abr:'ANA'},
  'DALLAS':     {nom:'Stars de Dallas',           couleur:'#006847', abr:'DAL'},
  'UTAH':       {nom:"Mammoth de l'Utah",         couleur:'#71AFE5', abr:'UTA'},
  'WINNIPEG':   {nom:'Jets de Winnipeg',          couleur:'#041E42', abr:'WPG'},
  'VEGAS':      {nom:'Golden Knights de Vegas',   couleur:'#B4975A', abr:'VGK'},
  'SEATTLE':    {nom:'Kraken de Seattle',         couleur:'#99D9D9', abr:'SEA'},
  'PITTSBURGH': {nom:'Penguins de Pittsburgh',    couleur:'#FCB514', abr:'PIT'},
  'BUFFALO':    {nom:'Sabres de Buffalo',         couleur:'#003087', abr:'BUF'},
  'ST.LOUIS':   {nom:'Blues de Saint-Louis',      couleur:'#002F87', abr:'STL'},
  'NASHVILLE':  {nom:'Predators de Nashville',    couleur:'#FFB81C', abr:'NSH'},
  'WASHINGTON': {nom:'Capitals de Washington',    couleur:'#C8102E', abr:'WSH'},
  'DETROIT':    {nom:'Red Wings de Detroit',      couleur:'#CE1126', abr:'DET'},
  'COLUMBUS':   {nom:'Blue Jackets de Columbus',  couleur:'#002654', abr:'CBJ'},
  'PHILLY':     {nom:'Flyers de Philadelphie',    couleur:'#F74902', abr:'PHI'},
  'TAMPABAY':   {nom:'Lightning de Tampa Bay',    couleur:'#1B72D0', abr:'TBL'}
};
/* Logos officiels de la LNH (version pour fond sombre), servis par le site de
   la ligue. Mis en cache par le service worker pour l'usage hors ligne. */
const logoClub = code => CLUBS[code] ? `https://assets.nhle.com/logos/nhl/svg/${CLUBS[code].abr}_dark.svg` : null;
/* Balise <img> d'un logo ; si l'image ne charge pas, l'abréviation la remplace. */
function imgLogo(code, classe = 'logo'){
  const url = logoClub(code);
  if (!url) return '';
  return `<img class="${classe}" src="${url}" alt="" loading="lazy" decoding="async" `
    + `onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'${classe} logo-texte',textContent:'${CLUBS[code].abr}'}))">`;
}
const CLUB_DEFAUT = 'TORONTO';
const CLE_CLUB = 'tml_club_v1';
/* Club du DG assis devant l'écran (localStorage indisponible → club par défaut). */
function litClubChoisi(){
  try {
    const c = localStorage.getItem(CLE_CLUB);
    if (c && CLUBS[c]) return c;
  } catch (e){ /* stockage refusé : on reste sur le club par défaut */ }
  return CLUB_DEFAUT;
}
const CLUB_ACTIF = litClubChoisi();
/* ------------------ CONFIGURATION ------------------ */
const CONFIG = {
  equipe: CLUB_ACTIF,
  club: CLUBS[CLUB_ACTIF],
  /* Relais anti-CORS, pour les seules pages que l'API ne couvre pas
     (classement officiel, XtraStats, fiche d'un joueur, matrices). */
  relais: [
    u => 'https://api.allorigins.win/raw?url=' + encodeURIComponent(u),
    u => 'https://corsproxy.io/?url=' + encodeURIComponent(u),
    u => 'https://api.codetabs.com/v1/proxy?quest=' + encodeURIComponent(u),
    u => 'https://proxy.cors.sh/' + u,
    u => 'https://thingproxy.freeboard.io/fetch/' + u
  ],
  // limites d'utilisation des gardiens (projet gestiongardiens, généré depuis ushl.ca)
  urlLimites: 'https://merciermathieu5.github.io/gestiongardiens/limites.json',
  /* Fraîcheur : en deçà, l'ouverture de la page ne relit pas la source.
     Le bouton «Actualiser» relit toujours tout. */
  ttl: { api: 5*60*1000, pages: 3*3600*1000, limites: 3600*1000, fiche: 12*3600*1000 },
  delai: { api: 12000, relais: 12000, avanceRelaisPrefere: 2500 },
  matchsSaison: 84          // matchs par équipe (calendrier de ushl.ca)
};

/* Clés de stockage. Les matrices, la cache et l'instantané de la ligue valent
   pour toute la USHL ; les prolongations, les trios et les transferts locaux
   appartiennent à UN club et portent donc son code — un DG ne doit jamais
   hériter des unités spéciales ou des échanges d'un autre. */
const CLES_LS = {
  matrices: 'tml_matrices_v1',
  overrides: 'tml_attentes_joueurs_v1',
  relais: 'tml_proxy_prefere_v1',
  cache: 'tml_cache_v2',
  instantane: 'tml_instantane_ligue_v1',
  club: CLE_CLUB,
  resign: 'tml_resignatures_v1:' + CLUB_ACTIF,
  trios: 'tml_trios_v1:' + CLUB_ACTIF,
  transferts: 'tml_transferts_v1:' + CLUB_ACTIF
};
/* Ménage du stockage : ce que d'anciennes versions y ont laissé. */
(function nettoyerStockage(){
  try {
    // prolongations, trios et transferts d'avant le choix du club : ils étaient à TORONTO
    for (const base of ['tml_resignatures_v1','tml_trios_v1','tml_transferts_v1']){
      const v = localStorage.getItem(base);
      if (v === null) continue;
      if (localStorage.getItem(base + ':TORONTO') === null) localStorage.setItem(base + ':TORONTO', v);
      localStorage.removeItem(base);
    }
    // pages HTML brutes mises en cache (plus d'un mégaoctet) et repêchage Y22 terminé
    for (const cle of ['tml_cache_v1','tml_repechage_choix_v1','tml_repechage_liste_v1']) localStorage.removeItem(cle);
  } catch (e){ /* stockage refusé : rien à nettoyer */ }
})();

/* ------------------ DÉFINITION DES STATS ------------------ */
const STATS_DEF = {
  goals:     {nom:'Buts',        court:'B',    rythme:true },
  gwg:       {nom:'Buts gagnants', court:'GW', rythme:true },
  ppg:       {nom:'Buts en AN',  court:'PP',   rythme:true },
  assists:   {nom:'Passes',      court:'A',    rythme:true },
  pts:       {nom:'Points',      court:'PTS',  rythme:true },
  hits:      {nom:'Mises en échec', court:'MEÉ', rythme:true },
  shots:     {nom:'Tirs au but', court:'T',    rythme:true },
  shotpct:   {nom:'% de tirs (PCTG)', court:'%T', rythme:false, decimales:2 },
  pmrang:    {nom:'Rang +/- au club', court:'+/- rang', rythme:false, decimales:2 },
  hits20:    {nom:'MEÉ / 20 min', court:'MEÉ/20', rythme:false, decimales:2 },
  shots20:   {nom:'Tirs / 20 min', court:'T/20', rythme:false, decimales:2 },
  mg:        {nom:'Minutes / match', court:'MIN/M', rythme:false, decimales:1 },
  mp:        {nom:'Minutes jouées', court:'MIN', rythme:true },
  hs:        {nom:'HS (« head stand »)', court:'HS', rythme:true },
  qggp:      {nom:'DQ / match',  court:'DQ/M', rythme:false, decimales:2 },
  ming:      {nom:'Décisions / max permis', court:'DÉC/max', rythme:false, decimales:2 },
  psv:       {nom:'Psv (%A × 1000)', court:'Psv', rythme:false, decimales:0 },
  plusminus: {nom:'Différentiel',court:'+/-',  rythme:true, signe:true },
  w:         {nom:'Victoires',   court:'V',    rythme:true },
  avg:       {nom:'Moyenne (GAA)', court:'MOY', rythme:false, decimales:2, inverse:true },
  svpct:     {nom:'% d\'arrêts', court:'%A',   rythme:false, decimales:3 },
  qs:        {nom:'Départs de qualité', court:'DQ', rythme:true }
};

/* Statistiques évaluées par matrice de profil (règlements USHL, tableau 20). */
const STATS_PAR_MATRICE = {
  ELITE:    ['shotpct','gwg','ppg','pts','pmrang'],
  PLAYMAKER:['assists','pts'],
  POWERFWD: ['goals','ppg','hits','shots'],
  TWOWAY:   ['pts','pmrang'],
  SNIPER:   ['goals','gwg','ppg','shots20'],
  GRINDER:  ['hits20'],
  DEFFWD:   ['pmrang','mp'],
  DEPTHFWD: ['mp'],
  DELITEQB: ['ppg','shots','pts'],
  DELITESD: ['hits','pts'],
  DOFF:     ['shots20','pts','mg'],
  DDEF:     ['pmrang','hits20','mg'],
  DDEPTH:   ['mp'],
  STARTER:  ['hs','svpct','qggp','ming'],
  BACKUP:   ['mp','qggp','psv']
};
const NOMS_MATRICES = {
  ELITE:'Elite', PLAYMAKER:'Playmaker', POWERFWD:'Power Forward', TWOWAY:'Two-Way Forward',
  SNIPER:'Sniper', GRINDER:'Grinder', DEFFWD:'Defensive Forward', DEPTHFWD:'Depth Forward',
  DELITEQB:'DElite QB', DELITESD:'DElite Shutdown', DOFF:'DOffensive', DDEF:'DDefensive',
  DDEPTH:'DDepth Defense', STARTER:'Starter Goalie', BACKUP:'Backup Goalie'
};
