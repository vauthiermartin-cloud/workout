import React, { useState, useEffect, useMemo } from "react";
import { C, DISPLAY, MONO } from "./lib/theme.js";
import { store, readJson, K_LOG, K_SET, K_BAK, K_RUN, K_ATHLEAN, K_ATHLEAN_RUN } from "./lib/store.js";
import { entreeAthlean, entreeValide, dernierWorkout, workoutPropose, fusionner, joursEntraines, repriseAthlean, completer } from "./lib/journalAthlean.js";
import { etapesAthlean, patternsAthlean, etirementSuggere, etirementSuivant, etapesEtirement, nomMode } from "./data/seancesAthlean.js";
import { deverrouiller } from "./lib/audio.js";
import { restaurer } from "./lib/athlean.js";
import { passagesDe, repsDeSaisie } from "./lib/repsAthlean.js";
import { ecraserait, entreeA, entreeDeLOnglet } from "./lib/journal.js";
import { doneWith, newBeat, newRun, position, record, resumableKind } from "./lib/chrono.js";
import { iso, fromIso, mondayOf, weekdayOf, daysBetween, shortFr, pad } from "./lib/dates.js";
import { beep } from "./lib/audio.js";
import { volumeOf, streakOf } from "./lib/volume.js";
import { volumeReel } from "./lib/perfs.js";
import { pickVariant } from "./lib/generator.js";
import { RESSENTIS, askRessenti, finisherStance, retourDe } from "./lib/ressenti.js";
import { aDocumenterDans, askQualite } from "./lib/qualite.js";
import { lignesDeRevue } from "./lib/revue.js";
import { DAYS, STRETCH_BY_DAY, FINISHER_BIAS } from "./data/days.js";
import { WORKOUTS, WORKOUT_BY_NAME } from "./data/workouts.js";
import { FINISHERS } from "./data/finishers.js";
import { STRETCHES } from "./data/stretches.js";
import { ECHAUFFEMENT, ECHAUFFEMENT_SEC } from "./data/echauffement.js";
import { TIMERS } from "./data/timers.js";
import { PATTERNS, patternsOfWorkout } from "./data/patterns.js";
import { LEVELS } from "./data/levels.js";
import { f } from "./data/items.js";
import { CORRECTIF } from "./data/correctif.js";
import { ZONES, ZONE_IDS } from "./data/douleurs.js";
import {
  ficheSubstituee, patternsPerdus, planSubstitue, substitutionsPour,
} from "./lib/substitution.js";
import { Coche } from "./components/Coche.jsx";
import { Zones, ZonesEffet } from "./components/Zones.jsx";
import { Qualite } from "./components/Qualite.jsx";
import { Rail } from "./components/Rail.jsx";
import { Timer } from "./components/Timer.jsx";
import { Perfs } from "./components/Perfs.jsx";
import { BilanEntete, BilanPatterns } from "./components/Bilan.jsx";
import { Revoir } from "./components/Revoir.jsx";
import { ChoixMode, EntreeAthlean, RepriseAthlean, EtirementsAthlean, SaisieReps, SuiteAthlean } from "./components/Mode.jsx";
import { ChronoAthlean } from "./components/ChronoAthlean.jsx";
import { ProgressionAthlean } from "./components/ProgressionAthlean.jsx";
import { records as recordsAthlean } from "./lib/progressionAthlean.js";
import { MODE_PAR_DEFAUT } from "./data/modes.js";

export default function App() {
  const today = new Date();
  const todayIso = iso(today);
  const dow = today.getDay();

  const [tab, setTab] = useState("seance");
  /* Pur aiguillage : passer sur Athlean X ne touche à aucun état de la
     séance classique, qui se retrouve telle quelle au retour. */
  const [mode, setMode] = useState(MODE_PAR_DEFAUT);
  const [dayKey, setDayKey] = useState(dow >= 1 && dow <= 5 ? dow : 1);
  const [variant, setVariant] = useState(null);
  const [seen, setSeen] = useState([]);
  const [runId, setRunId] = useState(0);
  const [log, setLog] = useState([]);
  /* Athlean X : son journal à part, et la séance qu'on prépare. Le workout
     choisi ne sert qu'à la première séance — ensuite il se déduit du
     journal. Le mode repart à vide après chaque séance. */
  const [athlean, setAthlean] = useState([]);
  const [axWorkout, setAxWorkout] = useState(null);
  /* F-22 : la séance se lance sans mode. Au bout du tour 1, l'écran de
     choix de la suite s'ouvre par-dessus le chrono. */
  const [axChoix, setAxChoix] = useState(false);
  const [axEtapes, setAxEtapes] = useState(null);
  const [axFaite, setAxFaite] = useState(null);
  /* La séance en cours — workout, mode, date et instant de départ —, que le
     chrono complète de son étape à chaque seconde dans `workout.athleanRun`.
     `axInitial` est le chrono retrouvé après un redémarrage, en pause. */
  const [axCourante, setAxCourante] = useState(null);
  const [axInitial, setAxInitial] = useState(null);
  const [axPending, setAxPending] = useState(null);
  /* Échauffement coché par défaut, comme en Classique. Les étirements se
     proposent une fois la séance enregistrée et ont leur propre chrono : ils
     ne touchent ni à la séance en cours ni à sa reprise. */
  const [axEchauffement, setAxEchauffement] = useState(true);
  const [axEtirement, setAxEtirement] = useState(null);
  const [axEtirementEtapes, setAxEtirementEtapes] = useState(null);
  /* Le récap des reps (F-15), ouvert à la fin du chrono : les passages de la
     séance jouée et ce qu'on y tape. */
  const [axSaisie, setAxSaisie] = useState(null);
  const [level, setLevel] = useState(1);
  const [saveState, setSaveState] = useState("idle");
  const [askScore, setAskScore] = useState(false);
  const [scoreInput, setScoreInput] = useState("");
  const [finisher, setFinisher] = useState(null);
  const [stretch, setStretch] = useState(null);
  const [setupOpen, setSetupOpen] = useState(false);
  const [warmup, setWarmup] = useState(true);
  const [correctif, setCorrectif] = useState(true);
  /* Les deux couches de zones sensibles. La chronique est un réglage : elle
     survit au rechargement et vaut pour toutes les séances. Celle du jour ne
     vaut que pour la séance qu'on s'apprête à lancer, et repart à vide comme
     l'échauffement. Elles s'ajoutent, aucune n'écrase l'autre.

     Aucune zone chronique par défaut, pubalgie comprise. Déclarer une
     condition à la place de quelqu'un, c'est verrouiller son catalogue sans
     qu'il l'ait demandé — et une zone chronique se voit « TOUJOURS » dans le
     sélecteur du jour, donc elle ne se décoche pas d'un matin. Le besoin se
     coche quand il se présente. */
  const [chroniques, setChroniques] = useState([]);
  const [malDuJour, setMalDuJour] = useState([]);
  const [run, setRun] = useState(null);
  const [pending, setPending] = useState(null);
  const [endOpen, setEndOpen] = useState(false);
  const [revoirOpen, setRevoirOpen] = useState(false);
  const [confirmFermer, setConfirmFermer] = useState(false);
  const [perfsOpen, setPerfsOpen] = useState(false);
  const [endStage, setEndStage] = useState("workout");
  const [aborted, setAborted] = useState(false);
  const [propose, setPropose] = useState(null);
  const [recap, setRecap] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const [importMsg, setImportMsg] = useState("");
  const [lastBackup, setLastBackup] = useState(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    let entries = [];
    try { const v = store.get(K_LOG); if (v) { entries = JSON.parse(v); setLog(entries); } } catch {}
    const ax = readJson(K_ATHLEAN);
    if (Array.isArray(ax)) setAthlean(ax.filter(entreeValide));
    /* Une séance Athlean X laissée en cours se retrouve, comme une séance
       Classique. Illisible ou au bout, l'enregistrement est jeté. */
    const axRec = readJson(K_ATHLEAN_RUN);
    const axKind = repriseAthlean(axRec);
    if (axKind) setAxPending({ kind: axKind, rec: axRec });
    else if (axRec) store.del(K_ATHLEAN_RUN);
    try {
      const v = store.get(K_SET);
      if (v) {
        const s = JSON.parse(v);
        if (s.level) setLevel(s.level);
        if (Array.isArray(s.chroniques)) setChroniques(s.chroniques.filter((z) => ZONE_IDS.includes(z)));
      }
    } catch {}
    setLastBackup(store.get(K_BAK));
    /* Une séance interrompue se retrouve au démarrage. Trop vieille, elle n'est
       plus reprenable mais reste enregistrable. */
    const rec = readJson(K_RUN);
    const kind = resumableKind(rec);
    if (kind) { setPending({ kind, rec }); return; }
    if (rec) store.del(K_RUN);
    /* Le finisher et les étirements du jour reviennent en état, pour que l'écran
       de fin n'en propose pas un second. La séance elle-même n'a plus à être
       restaurée ici : la fiche la relit du journal à chaque rendu, ce qui la
       fait survivre non seulement au redémarrage mais aussi à un passage sur un
       autre onglet de jour. Le mode n'est pas restauré — c'est un réglage de
       l'app, pas une propriété de la séance. */
    const e = entries.find((x) => x.d === todayIso);
    if (!e) return;
    setFinisher(e.fin ? { name: e.fin } : null);
    setStretch(e.str ? { name: e.str } : null);
  }, []);

  const saveLog = (next) => { setLog(next); return store.set(K_LOG, JSON.stringify(next)); };
  const saveAthlean = (next) => { setAthlean(next); return store.set(K_ATHLEAN, JSON.stringify(next)); };
  /* Un seul objet de réglages : l'écrire par morceaux avait déjà effacé le
     niveau le jour où une seconde clé est arrivée. */
  const saveSettings = (patch) => {
    const o = { level, chroniques, ...patch };
    store.set(K_SET, JSON.stringify(o));
    return o;
  };
  const saveLevel = (l) => { setLevel(l); saveSettings({ level: l }); };
  const toggleChronique = (z) => {
    const next = chroniques.includes(z) ? chroniques.filter((x) => x !== z) : [...chroniques, z];
    setChroniques(next);
    saveSettings({ chroniques: next });
  };
  const toggleMalDuJour = (z) =>
    setMalDuJour(malDuJour.includes(z) ? malDuJour.filter((x) => x !== z) : [...malDuJour, z]);

  /* ---- calculs ---- */
  const entryToday = log.find((e) => e.d === todayIso);
  /* Une séance Athlean X compte comme une séance Classique dans tous les
     compteurs — série, semaine, mois, 28 jours et donc niveau suggéré. Le
     message de la fiche du jour, lui, parle du journal Classique seul : une
     séance Athlean X ne fait pas croire que le thème du jour a été joué. */
  const joursFaits = joursEntraines(log, athlean);
  /* F-24 : les records par tour, pour le chrono Athlean X. Relus du journal
     à chaque rendu : la séance en cours n'y est écrite qu'à sa fin. */
  const axRecords = useMemo(() => recordsAthlean(athlean), [athlean]);
  const last28 = joursFaits.filter((e) => daysBetween(fromIso(e.d), today) < 28).length;
  const suggested = LEVELS.slice().reverse().find((l) => last28 >= l.need).id;
  const monthCount = joursFaits.filter((e) => {
    const d = fromIso(e.d);
    return d.getMonth() === today.getMonth() && d.getFullYear() === today.getFullYear();
  }).length;

  const wkStart = mondayOf(today);
  const weekDone = {};
  joursFaits.forEach((e) => { const d = fromIso(e.d); if (d >= wkStart) weekDone[weekdayOf(d)] = true; });
  const weekCount = Object.keys(weekDone).length;
  const classiqueFait = {};
  log.forEach((e) => { const d = fromIso(e.d); if (d >= wkStart) classiqueFait[weekdayOf(d)] = true; });

  /* La date derrière l'onglet sélectionné, puis la ligne qui s'y trouve.
     ==================================================================

     La ligne est cherchée par **date** et non par thème. Les deux divergent dès
     qu'on joue le thème d'un autre jour, et ça arrive : un lundi peut porter la
     séance du mercredi. L'onglet L doit alors montrer ce qui a été fait lundi —
     c'est déjà ce que dit le point sous l'onglet, qui se calcule sur la date. Le
     journal est un agenda, pas une grille de thèmes.

     Le choix de la ligne, week-end compris, est dans `entreeDeLOnglet` — pur et
     testé, parce que dimanche vaut 0 en JavaScript et qu'on s'y trompe. */
  const dowToday = weekdayOf(today);
  const entreeDuJour = entreeDeLOnglet(log, today, dayKey);

  /* Ce que la semaine a déjà couvert, reconstruit depuis le journal. Chaque
     ligne se relit avec **ses** zones : une séance faite sans squat n'en a pas
     fait, même si le genou va mieux aujourd'hui. */
  const weekPatterns = new Set();
  log.forEach((e) => {
    const d = fromIso(e.d);
    const w = WORKOUT_BY_NAME[e.w];
    if (d >= wkStart && w) {
      patternsOfWorkout(ficheSubstituee(w, substitutionsPour(e.mal || []))).forEach((p) => weekPatterns.add(p));
    }
  });
  /* Athlean X couvre les schémas de ses exercices, et le générateur en tient
     compte (Martin, 2026-10-26). Pas de zones sensibles : le programme est
     fixe, rien n'y est substitué. */
  athlean.forEach((e) => {
    if (fromIso(e.date) >= wkStart) patternsAthlean(e.workoutId, e.mode).forEach((p) => weekPatterns.add(p));
  });

  const weeks = [];
  for (let i = 7; i >= 0; i--) {
    const s = new Date(wkStart); s.setDate(s.getDate() - i * 7);
    const e = new Date(s); e.setDate(e.getDate() + 7);
    weeks.push({
      label: `${pad(s.getDate())}/${pad(s.getMonth() + 1)}`,
      n: joursFaits.filter((x) => { const d = fromIso(x.d); return d >= s && d < e; }).length,
      current: i === 0,
    });
  }
  const maxWeek = Math.max(5, ...weeks.map((w) => w.n));
  const tests = log.filter((e) => e.s !== null && e.s !== undefined).sort((a, b) => (a.d < b.d ? 1 : -1));
  const backupStale = log.length > 0 && (!lastBackup || daysBetween(fromIso(lastBackup), today) > 30);

  /* ---- séance ---- */
  const day = DAYS.find((d) => d.key === dayKey);
  const pool = WORKOUTS[dayKey];
  /* Une journée déjà faite montre la séance qu'elle a portée, reprise par son
     nom et non par son rang dans la réserve du jour : le thème joué n'est pas
     toujours celui de l'onglet, et un rang n'aurait rien trouvé. C'est aussi ce
     qui répare la perte du bilan au retour d'un autre onglet — la fiche ne
     dépend plus d'un tirage en mémoire, elle relit le journal. */
  const wodEnregistre = entreeDuJour ? WORKOUT_BY_NAME[entreeDuJour.w] || null : null;

  /* Les zones qui valent pour ce qu'on regarde. Une séance déjà enregistrée
     relit **les siennes**, pas celles d'aujourd'hui : une journée jouée avec
     les genoux en vrac ne doit pas se relire en squats sous prétexte que le
     genou va mieux. Le journal porte donc les zones appliquées, et la
     relecture les reprend telles quelles. */
  const zonesDuJour = [...new Set([...chroniques, ...malDuJour])].filter((z) => ZONE_IDS.includes(z));
  const zones = entreeDuJour && entreeDuJour.mal ? entreeDuJour.mal : zonesDuJour;
  const subs = substitutionsPour(zones);
  /* Les schémas moteurs qu'aucune séance ne peut plus couvrir. Les compter
     comme couverts n'est pas un mensonge : c'est ce qui empêche la grille
     d'afficher une case que rien ne peut cocher, et le générateur de courir
     après une séance qui n'existe plus. L'écran les nomme à part. */
  const perdus = patternsPerdus(WORKOUTS, zones, patternsOfWorkout);

  const wodBrut = wodEnregistre || (variant === null ? null : pool[variant]);
  const wod = ficheSubstituee(wodBrut, subs);
  const accent = wod && wod.test ? C.ember : C.lime;
  /* La séance du jour sélectionné est faite. La fiche n'a plus alors à décrire
     ce qui est derrière, ni à proposer de le rejouer : elle n'offre que la porte
     du bilan. */
  const faitEtEnregistre = !!wodEnregistre;

  /* La séance jouée ne peut pas s'enregistrer : la date du jour porte déjà une
     autre séance. Tout ce qui se lit sur « la ligne du jour » doit alors se
     taire, sinon l'écran de fin afficherait les chiffres, le ressenti et la
     relecture de la séance du matin sous le nom de celle qu'on vient de faire. */
  const nonEnregistree = !!wod && ecraserait(log, todayIso, wod.name);
  const ligneDuJour = nonEnregistree ? null : entryToday;

  const generate = () => {
    /* Le tirage vise ce qui manque, mais pas l'inatteignable : sans les
       schémas perdus dans la mire, toutes les séances du jour se valent et
       le choix redevient un tirage franc. */
    const vise = new Set([...weekPatterns, ...perdus]);
    const next = pickVariant(pool.map((w) => ficheSubstituee(w, subs)), vise, seen, variant);
    setVariant(next.index);
    setSeen(next.seen);
    setRunId((x) => x + 1); setSaveState("idle"); setAskScore(false); setScoreInput("");
    setFinisher(null); setStretch(null); setPropose(null); setEndOpen(false); setAborted(false);
    setPerfsOpen(false); setConfirmFermer(false); setRevoirOpen(false);
  };

  /* Le bilan du jour se réaffiche depuis la fiche. Une donnée déjà stockée ne
     doit pas devenir inaccessible parce qu'un tap a fermé l'écran.

     Ce n'est pas l'écran de fin qui se rouvre, mais sa relecture : l'écran de
     fin propose un finisher, des étirements, il demande le ressenti — des
     décisions qui n'ont plus lieu d'être une fois la journée jouée. */
  const revoirBilan = () => setRevoirOpen(true);

  /* Le tirage penche vers les abdos les jours déjà chargés en burpees,
     mais garde une chance de sortir l'autre famille pour ne pas devenir prévisible. */
  const drawFinisher = () => {
    const biased = FINISHER_BIAS[dayKey];
    const other = biased === "cardio" ? "abdos" : "cardio";
    const fam = Math.random() < 0.7 ? biased : other;
    const list = FINISHERS[fam];
    let pick = list[Math.floor(Math.random() * list.length)];
    if (propose && list.length > 1 && pick.name === propose.name) {
      pick = list[(list.indexOf(pick) + 1) % list.length];
    }
    setPropose({ ...pick, fam, kind: "finisher" });
  };

  const drawStretch = () => {
    if (!propose || propose.kind !== "stretch") {
      const base = STRETCHES.find((s) => s.id === STRETCH_BY_DAY[dayKey]) || STRETCHES[0];
      setPropose({ ...base, kind: "stretch" });
      return;
    }
    const i = STRETCHES.findIndex((s) => s.id === propose.id);
    setPropose({ ...STRETCHES[(i + 1) % STRETCHES.length], kind: "stretch" });
  };

  const persistRun = (rec) => store.set(K_RUN, JSON.stringify(rec));

  /* Un segment de chrono s'ouvre comme un enregistrement persisté : verrouiller
     l'écran ou tuer l'app ne fait plus perdre la séance. */
  const launch = (plan, segment, extra) => {
    const r = newRun({
      plan, segment, d: todayIso, day: dayKey, w: wod.name, lvl: level, stage: endStage,
      fin: finisher ? finisher.name : null, str: stretch ? stretch.name : null,
      ...extra,
    });
    persistRun(record(r, newBeat(r.startedAt)));
    setRun(r);
    beep(660, 120);
  };

  /* Le plan ne contient que l'échauffement, le correctif et la séance.
     Le finisher et les étirements se décident à la fin, sur l'écran de bilan.

     Le correctif vient après l'échauffement : à froid l'isométrie n'a pas de
     sens, et placée après la séance ce serait celle qu'on passe. */
  const startTimer = () => {
    const p = [];
    if (warmup) p.push({ t:"down", sec:ECHAUFFEMENT_SEC, warm:true, label:"Échauffement", sub:"À ton rythme", list:ECHAUFFEMENT });
    if (correctif) p.push(...CORRECTIF);
    const w = TIMERS[wod.name];
    if (w) p.push(...planSubstitue(w, subs)); else p.push({ t:"up", cap:1500, label:wod.name, sub:"Chrono libre" });
    launch(p, "workout");
    setSetupOpen(false);
  };

  /* Une correction ciblée sur une ligne déjà écrite. Elle ne recalcule rien et
     ne touche pas à l'état d'enregistrement : taper une note n'est pas
     enregistrer une séance, et faire clignoter « ENREGISTRÉE » à chaque
     caractère dirait le contraire. */
  const patchEntry = (d, patch) => {
    const avant = log.find((e) => e.d === d);
    if (!avant) return;
    saveLog([...log.filter((e) => e.d !== d), { ...avant, ...patch }]);
  };

  const writeEntry = (entry) => {
    const ok = saveLog([...log.filter((e) => e.d !== entry.d), entry]);
    setSaveState(ok ? "done" : "error");
  };

  const logSession = (opts) => {
    const o = opts || {};
    const avant = log.find((e) => e.d === todayIso);
    /* Une autre séance est déjà enregistrée à cette date : on n'écrit pas.
       Écrire remplacerait, et le journal ne sait pas encore porter plusieurs
       séances par jour. Voir `lib/journal.js` pour le détail des dégâts. */
    if (ecraserait(log, todayIso, wod.name)) { setSaveState("occupe"); return; }
    /* La ligne s'écrit à la date du jour, et la fiche se lit par date : jouer le
       thème d'un autre jour laissait donc l'onglet du thème sans ligne, et la
       séance qu'on venait de finir réaffichait ses consignes et son bouton de
       lancement. La sélection rejoint la date écrite. Le thème, lui, ne change
       pas : c'est le nom de la séance qui le porte, pas l'onglet. */
    if (dowToday <= 5 && dayKey !== dowToday) setDayKey(dowToday);
    writeEntry({
      d: todayIso, day: dayKey, w: wod.name, lvl: level,
      /* Les zones appliquées partent sur la ligne, comme le mode. Sans elles,
         la relecture rejouerait la séance avec les zones d'aujourd'hui et
         montrerait des exercices que personne n'a faits. Reportées d'une
         écriture à l'autre pour la même raison que le finisher. */
      ...(zonesDuJour.length || (avant && avant.mal) ? { mal: zonesDuJour.length ? zonesDuJour : avant.mal } : {}),
      /* Reportées comme le finisher : la ligne se réécrit à chaque étape de la
         fin de séance, et une note de qualité donnée avant le ressenti ne doit
         pas disparaître au tap suivant. */
      ...(avant && avant.qualite ? { qualite: avant.qualite } : {}),
      ...(avant && avant.note ? { note: avant.note } : {}),
      fin: ("fin" in o ? o.fin : finisher ? finisher.name : (avant && avant.fin) || null),
      str: ("str" in o ? o.str : stretch ? stretch.name : (avant && avant.str) || null),
      s: "s" in o ? o.s
        : scoreInput !== "" ? Number(scoreInput)
        : avant && avant.s != null ? avant.s
        : null,
      /* Le ressenti vit sur la ligne de séance, à côté du mode : « trop facile
         en HUMAN » et « trop facile en BEAST » ne disent pas la même chose.
         Reporté d'une écriture à l'autre comme le finisher, sinon enchaîner un
         finisher effacerait la réponse donnée juste avant. */
      ressenti: "ressenti" in o ? o.ressenti : (avant && avant.ressenti) || null,
      /* Ce qui a réellement été fait, quand la séance a été relue. Reporté
         comme le reste : enchaîner un finisher ne doit pas effacer une
         relecture faite juste avant. `valide` dit que la ligne a été relue, pas
         qu'elle existe — elle existe depuis la fin du chrono. */
      perfs: "perfs" in o ? o.perfs : (avant && avant.perfs) || null,
      valide: "valide" in o ? o.valide : !!(avant && avant.valide),
      /* Une séance arrêtée en route ne reçoit pas la question du ressenti. Tant
         que le bilan n'était affiché qu'une fois, l'état de l'écran suffisait à
         le savoir ; maintenant qu'il se réaffiche, la ligne doit s'en souvenir. */
      arrete: "arrete" in o ? o.arrete : !!(avant && avant.arrete),
      /* Le temps de chrono fait sur la séance, en secondes, échauffement et
         finisher exclus. Nul quand la séance a été cochée à la main sans
         chrono : il n'y a alors rien de mesuré à montrer. */
      dur: "dur" in o ? o.dur : (avant && avant.dur) ?? null,
    });
  };

  /* Fin d'un segment de chrono */
  const segmentDone = (how) => {
    const seg = run.segment;
    store.del(K_RUN);
    setRun(null);
    setAborted(!!(how && how.aborted));
    if (seg === "finisher") { setEndStage("finisher"); logSession({}); }
    else if (seg === "stretch") { setEndStage(endStage === "workout" ? "workout" : "finisher"); logSession({}); }
    /* La séance s'écrit ici, à la fin du chrono, et pas plus tard. Le vendredi
       attendait auparavant le score pour être enregistré : une séance quittée
       avant de le saisir disparaissait. Le score reste simplement vide jusqu'à
       la relecture des perfs. */
    else {
      setEndStage("workout");
      logSession({
        arrete: !!(how && how.aborted),
        dur: how && how.done != null ? Math.round(how.done) : null,
      });
    }
    setPropose(null);
    setConfirmFermer(false);
    setEndOpen(true);
  };

  const lancerFinisher = () => {
    const fz = TIMERS[propose.name] || [{ t:"up", cap:600, label:propose.name, sub:"Chrono libre" }];
    setFinisher(propose);
    launch([{ t:"rest", sec:90, label:"Transition", sub:"Tu souffles avant le finisher" }, ...fz],
      "finisher", { fin: propose.name });
    setEndOpen(false);
  };

  /* Un tap écrit la réponse sur la ligne de séance, sans validation. L'app
     répond par une phrase, et seule « trop dur » agit sur l'écran en retirant
     le finisher : c'est la seule réponse dont ignorer la conséquence tout de
     suite serait une faute. */
  const answerRessenti = (v) => {
    logSession({ ressenti: v });
    if (finisherStance(v) === "aucun" && propose && propose.kind === "finisher") setPropose(null);
  };

  /* La validation corrige la ligne du jour et la marque relue. Elle ne la crée
     pas : elle existe depuis la fin du chrono.

     Elle ramène au bilan plutôt qu'aux stats. Enchaîner sur les stats fermait
     l'écran de fin, donc emportait l'offre de finisher avec lui — et le bouton
     de validation, qui est le plus visible des trois, aurait fait perdre le
     finisher à qui le tape en premier. */
  const validerPerfs = (o) => {
    logSession({ ...o, valide: true });
    setPerfsOpen(false);
  };

  /* Quitter la saisie garde les chiffres tapés, sans dire que la ligne a été
     relue. `null` quand rien n'a bougé : il n'y a alors rien à écrire. */
  const quitterPerfs = (o) => {
    if (o) logSession(o);
    setPerfsOpen(false);
  };

  /* Les deux mêmes gestes depuis la relecture, qui se referme au lieu de revenir
     à un bilan de fin qu'elle a remplacé.

     Ils n'écrivent pas par `logSession` : celui-ci écrit à la date du jour, avec
     la séance et le mode courants. Relire lundi un mercredi aurait donc corrigé
     mercredi — et fait passer le mode d'aujourd'hui pour celui de lundi. La
     ligne relue est ici corrigée **à sa date**, par simple fusion : elle existe
     déjà, il n'y a aucune valeur par défaut à appliquer. */
  const corrigerLigne = (o, relue) => {
    if (o || relue) writeEntry({ ...entreeDuJour, ...o, ...(relue ? { valide: true } : {}) });
    setRevoirOpen(false);
  };
  const validerRevoir = (o) => corrigerLigne(o, true);
  const quitterRevoir = (o) => corrigerLigne(o, false);

  /* Effacer la séance d'un jour.
     ==========================

     Elle sert d'abord à montrer l'app à quelqu'un — générer, lancer, finir,
     puis retirer la séance de démonstration — mais aussi à une séance loguée
     par erreur ou lancée pour voir. C'est la fonction qui manquait.

     La ligne s'efface **à sa date**, comme elle se corrige : la relecture
     s'ouvre sur n'importe quel jour de la semaine, et supprimer depuis lundi
     ne doit pas effacer mercredi.

     Rien de dérivé n'est à mettre à jour : la série, le contrat de la semaine
     et la couverture des schémas moteurs se recalculent du journal à chaque
     rendu. L'effacement est un `filter`, et tout suit. */
  const supprimerLigne = () => {
    const cible = entreeDuJour.d;
    const ok = saveLog(log.filter((e) => e.d !== cible));
    setSaveState(ok ? "done" : "error");
    /* Une séance en cours à cette date n'a plus de ligne où aboutir. La laisser
       ferait proposer la reprise de ce qu'on vient d'effacer. */
    const rec = readJson(K_RUN);
    if (rec && rec.d === cible) store.del(K_RUN);
    if (pending && pending.rec.d === cible) setPending(null);
    /* Le jour redevient vierge, exactement comme en changeant d'onglet : sans
       ça la fiche garderait le tirage de la séance qu'on vient d'effacer. */
    setVariant(null); setSeen([]); setFinisher(null); setStretch(null);
    setPropose(null); setEndOpen(false); setAborted(false);
    setRevoirOpen(false);
  };

  const lancerStretch = () => {
    setStretch(propose);
    launch([{ t:"down", sec:300, label:"Étirements", sub:propose.name,
      list: propose.blocks.map((b) => f(`${b.items[0].txt} — ${b.tag.toLowerCase()}`)) }],
      "stretch", { str: propose.name });
    setEndOpen(false);
  };

  /* ---- séance interrompue retrouvée au démarrage ---- */
  const dropPending = () => { store.del(K_RUN); setPending(null); };

  const resumePending = () => {
    const rec = pending.rec;
    const i = (WORKOUTS[rec.day] || []).findIndex((w) => w.name === rec.w);
    if (i < 0) { dropPending(); return; }
    setTab("seance");
    /* La séance retrouvée est une séance classique : le bandeau s'affiche
       aussi sous Athlean X, et le bilan qui suit le chrono doit retomber sur
       sa fiche, pas sur l'autre mode. */
    setMode("classique");
    setDayKey(rec.day);
    setVariant(i);
    setSeen([i]);
    if (rec.lvl) setLevel(rec.lvl);
    setEndStage(rec.stage || "workout");
    setFinisher(rec.fin ? { name: rec.fin } : null);
    setStretch(rec.str ? { name: rec.str } : null);
    setEndOpen(false);
    setSaveState("idle");
    /* On rouvre en pause, à la position retrouvée : le chrono ne repart pas
       tout seul au fond d'une poche. */
    setRun({ ...rec, paused: true, suspended: false });
    setPending(null);
  };

  /* Enregistrer une séance retrouvée n'écrase pas ce qui existe déjà à sa date.
     Une ligne neuve remettait le score, les perfs, le ressenti et la relecture à
     zéro : le vendredi, un chrono de finisher resté ouvert effaçait le score du
     test saisi juste avant. Les valeurs par défaut ne servent donc qu'à une date
     encore vide. */
  const savePending = () => {
    const rec = pending.rec;
    const avant = log.find((e) => e.d === rec.d);
    writeEntry({
      s: null, ressenti: null, perfs: null, valide: false,
      ...avant,
      d: rec.d, day: rec.day, w: rec.w, lvl: rec.lvl || (avant && avant.lvl) || 1,
      fin: rec.fin || (avant && avant.fin) || null,
      str: rec.str || (avant && avant.str) || null,
      /* Écrit après la reprise des champs, et pas comme valeur par défaut : les
         lignes antérieures à ce champ n'en portent pas la clé, et le défaut
         aurait fait passer une séance terminée pour une séance arrêtée. */
      arrete: avant ? !!avant.arrete : true,
      /* L'enregistrement retrouvé porte le temps déjà fait, jusqu'à son dernier
         battement observé. C'est la seule mesure honnête disponible pour une
         séance dont personne n'a vu la fin. */
      dur: (avant && avant.dur) ?? (rec.segment === "workout" ? Math.round(doneWith(rec, rec.at || 0)) : null),
    });
    dropPending();
  };

  const finish = () => {
    if (wod.test && !askScore) { setAskScore(true); return; }
    logSession({});
    setAskScore(false);
  };

  /* ---- Athlean X ---- */
  /* Une séance n'entre au journal que finie : fermée en route, elle ne
     compte pas et l'alternance ne bouge pas. C'est la fin qui écrit, et
     l'écriture qui fait avancer l'alternance — le prochain workout se
     relit du journal. Les reps viennent après, par le récap. */
  const fermerAthlean = () => {
    store.del(K_ATHLEAN_RUN);
    setAxChoix(false);
    setAxEtapes(null);
    setAxInitial(null);
    setAxCourante(null);
  };
  /* La séance s'écrit à sa date de départ, comme une séance Classique
     reprise : finie après minuit, elle reste celle de la veille. */
  const enregistrerAthlean = ({ d, workoutId, mode }) => {
    const e = entreeAthlean(d, workoutId, mode);
    saveAthlean([...athlean, e]);
    setAxFaite(e);
  };
  /* La fin du chrono écrit la séance tout de suite, reps vides, puis ouvre
     le récap. La spec mettait le récap avant l'écriture ; dans cet ordre,
     une app tuée sur le récap perdait la séance. Ici, elle ne perd que les
     reps pas encore validés. */
  const finirAthlean = (c = axCourante) => {
    /* Le bout du tour 1 : la suite n'est pas encore choisie. */
    if (c.mode === null) { setAxChoix(true); return; }
    enregistrerAthlean(c);
    setAxSaisie({ passages: passagesDe(c.workoutId, c.mode), valeurs: [] });
    fermerAthlean();
    setAxWorkout(null);
    try { window.scrollTo(0, 0); } catch {}
  };
  /* Le choix de la suite. S'arrêter enregistre la séance d'un tour ; toute
     autre suite rend au chrono la séance entière, qu'il prolonge. Le son se
     déverrouille dans le geste, comme à DÉMARRER. */
  const choisirSuite = (mode) => {
    const c = { ...axCourante, mode };
    setAxChoix(false);
    if (mode === "UN_TOUR") { finirAthlean(c); return; }
    deverrouiller();
    setAxCourante(c);
    setAxEtapes(etapesAthlean(c.workoutId, mode, { echauffement: c.echauffement }));
  };
  const validerReps = () => {
    const { entrees, maj } = completer(athlean, axFaite, { reps: repsDeSaisie(axSaisie.passages, axSaisie.valeurs) });
    saveAthlean(entrees);
    setAxFaite(maj);
    setAxSaisie(null);
    try { window.scrollTo(0, 0); } catch {}
  };
  const lancerAthlean = () => {
    const c = { workoutId: workoutPropose(athlean) || axWorkout, mode: null, d: todayIso,
      startedAt: Date.now(), echauffement: axEchauffement };
    setAxFaite(null);
    setAxEtirement(null);
    setAxCourante(c);
    setAxInitial(null);
    setAxEtapes(etapesAthlean(c.workoutId, c.mode, { echauffement: c.echauffement }));
  };
  const sauverAthlean = (snap) => {
    if (axCourante) store.set(K_ATHLEAN_RUN, JSON.stringify({ ...axCourante, ...snap }));
  };
  /* Reprise : le chrono revient en pause sur l'étape et le temps restant
     retenus. C'est REPRENDRE, dans le chrono, qui relance et rouvre le son. */
  const reprendreAthlean = () => {
    const { rec } = axPending;
    const etapes = etapesAthlean(rec.workoutId, rec.mode, { echauffement: !!rec.echauffement });
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    setAxCourante({ workoutId: rec.workoutId, mode: rec.mode, d: rec.d, startedAt: rec.startedAt, echauffement: !!rec.echauffement });
    setAxInitial(restaurer(etapes, rec, now));
    setAxEtapes(etapes);
    setAxPending(null);
    setAxFaite(null);
    setMode("athleanX");
    setTab("seance");
  };
  /* Laissée pendant le tour 1, elle s'enregistre comme une séance d'un tour. */
  const enregistrerPendingAthlean = () => {
    enregistrerAthlean({ ...axPending.rec, mode: axPending.rec.mode || "UN_TOUR" });
    store.del(K_ATHLEAN_RUN);
    setAxPending(null);
  };
  const abandonnerPendingAthlean = () => { store.del(K_ATHLEAN_RUN); setAxPending(null); };
  /* Les étirements faits s'inscrivent sur la séance qu'on vient de finir.
     Fermés en route, ils ne s'inscrivent pas. */
  const finirEtirement = () => {
    const { entrees, maj } = completer(athlean, axFaite, { str: axEtirement.name });
    saveAthlean(entrees);
    setAxFaite(maj);
    setAxEtirement(null);
    setAxEtirementEtapes(null);
  };

  /* ---- sauvegarde ---- */
  const download = () => {
    const data = JSON.stringify({ v: 1, exported: todayIso, level, log, athlean }, null, 0);
    const blob = new Blob([data], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `workout-${todayIso}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    store.set(K_BAK, todayIso); setLastBackup(todayIso);
  };

  const buildRecap = () => {
    const recent = log.filter((e) => daysBetween(fromIso(e.d), today) < 35).sort((a, b) => (a.d < b.d ? 1 : -1));
    const recentAx = athlean.filter((e) => daysBetween(fromIso(e.date), today) < 35);
    const txt = [
      `RÉCAP ENTRAÎNEMENT — ${shortFr(todayIso)}`,
      `Niveau : ${LEVELS.find((l) => l.id === level).name} (${level}/3)`,
      `Séances sur 28 jours : ${last28} · ce mois : ${monthCount}`,
      `Semaines (ancienne → récente) : ${weeks.map((w) => w.n).join(", ")}`,
      tests.length ? `Tests : ${tests.slice(0, 8).map((t) => `${shortFr(t.d)} = ${t.s}`).join(" | ")}` : "Tests : aucun",
      `Couverture de la semaine : ${weekPatterns.size}/${PATTERNS.length - perdus.length} — ${PATTERNS.filter((p) => weekPatterns.has(p.id)).map((p) => p.label.toLowerCase()).join(", ") || "rien"}`,
      perdus.length ? `Hors d'atteinte (zones sensibles) : ${perdus.join(", ")}` : null,
      `Finishers : ${log.filter((e) => e.fin).length} · stretching : ${log.filter((e) => e.str).length} (sur ${log.length} séances classiques)`,
      /* Le récap est la seule vue d'ensemble du ressenti tant que l'onglet de
         suivi n'a pas été repensé. Sans ça, la donnée existerait sans jamais
         être lisible. */
      `Ressentis : ${RESSENTIS.map((r) => `${r.label.toLowerCase()} ${log.filter((e) => e.ressenti === r.id).length}`).join(" · ")}`
        + ` · sans réponse ${log.filter((e) => !e.ressenti).length}`,
      ...lignesDeRevue(log),
      "", "DÉTAIL 35 JOURS",
      /* Les séances Athlean X s'intercalent par date ; à date égale, la
         Classique d'abord. */
      ...[
        ...recent.map((e) => ({ d: e.d, txt: `${shortFr(e.d)} ${DAYS.find((d) => d.key === e.day).short} · ${e.w} · N${e.lvl}`
          + (e.s != null ? ` · score ${e.s}` : "")
          + (e.ressenti ? ` · ${RESSENTIS.find((r) => r.id === e.ressenti).label.toLowerCase()}` : "")
          + (e.fin ? ` · finisher : ${e.fin}` : "")
          + (e.str ? ` · stretch : ${e.str}` : "")
          + (e.mal && e.mal.length ? ` · zones : ${e.mal.join(", ")}` : "")
          + (e.qualite === "garder" ? " · gardée" : e.qualite === "probleme" ? " · signalée" : "") })),
        ...recentAx.map((e) => ({ d: e.date, txt: `${shortFr(e.date)} · Athlean X workout ${e.workoutId} · ${nomMode(e.mode)}`
          + (e.str ? ` · stretch : ${e.str}` : "") })),
      ].sort((x, y) => (x.d < y.d ? 1 : x.d > y.d ? -1 : 0)).map((l) => l.txt),
    ].filter((l) => l !== null).join("\n");
    try { navigator.clipboard.writeText(txt); } catch {}
    setRecap(txt);
  };

  const doImport = () => {
    try {
      const parsed = JSON.parse(importText);
      const incoming = Array.isArray(parsed) ? parsed : parsed.log;
      if (!Array.isArray(incoming)) throw new Error("format");
      const byDate = {};
      [...log, ...incoming].forEach((e) => { if (e && e.d) byDate[e.d] = e; });
      const merged = Object.values(byDate).sort((a, b) => (a.d < b.d ? -1 : 1));
      saveLog(merged);
      if (parsed.level) saveLevel(parsed.level);
      /* Une sauvegarde d'avant Athlean X n'a pas la clé : rien à fusionner. */
      const ax = Array.isArray(parsed.athlean) ? fusionner(athlean, parsed.athlean) : athlean;
      if (ax !== athlean) saveAthlean(ax);
      setImportMsg(`${merged.length} séances au total après fusion`
        + (ax.length ? `, et ${ax.length} séance${ax.length > 1 ? "s" : ""} Athlean X.` : "."));
      setImportText("");
    } catch {
      setImportMsg("Ce texte n'est pas une sauvegarde valide. Colle le contenu d'un fichier workout-….json.");
    }
  };

  /* --------------------------- rendu --------------------------- */
  const Tab = ({ id, label }) => (
    <button onClick={() => setTab(id)} style={{ flex:1, padding:"10px 0", fontFamily:MONO, fontSize:11,
      fontWeight:700, letterSpacing:".12em", background: tab === id ? C.bone : "transparent",
      color: tab === id ? C.ink : C.ash, border:`1px solid ${tab === id ? C.bone : C.line}`, borderRadius:2 }}>{label}</button>
  );
  const Label = ({ children, color }) => (
    <div style={{ fontFamily:MONO, fontSize:10, letterSpacing:".14em", color: color || C.ash, marginBottom:8 }}>{children}</div>
  );

  return (
    <div style={{ display:"flex", justifyContent:"center", minHeight:"100vh" }}>
      <div style={{ width:"100%", maxWidth:460, padding:"max(24px, env(safe-area-inset-top)) 20px 150px" }}>

        <div style={{ display:"flex", justifyContent:"space-between", fontFamily:MONO, fontSize:10,
          letterSpacing:".14em", color:C.ash, marginBottom:16 }}>
          <span>{today.toLocaleDateString("fr-FR", { weekday:"long", day:"numeric", month:"long" }).toUpperCase()}</span>
          <span style={{ color: level > 1 ? C.lime : C.ash }}>N{level} · {LEVELS.find((l) => l.id === level).name}</span>
        </div>

        <div style={{ display:"flex", gap:6, marginBottom:28 }}>
          <Tab id="seance" label="SÉANCE" /><Tab id="suivi" label="SUIVI" />
        </div>

        {pending && !run && (() => {
          const rec = pending.rec;
          const pos = position(rec, rec.at || 0);
          const reprise = pending.kind === "resume";
          /* Même mur que `logSession`, par un autre chemin : `savePending`
             écrit `w`, `day` et `lvl` sans condition à la date de
             l'enregistrement, et écraserait la séance déjà notée ce jour-là.
             Reprendre reste sans danger — la reprise n'écrit rien, et c'est
             `logSession` qui tranchera à la fin. C'est **enregistrer** qui
             disparaît, en laissant l'abandon. */
          const occupe = !reprise && ecraserait(log, rec.d, rec.w);
          return (
            <div style={{ padding:16, marginBottom:24, border:`1px solid ${C.lime}`, borderRadius:3 }}>
              <div style={{ fontFamily:MONO, fontSize:10, letterSpacing:".14em", color:C.lime, marginBottom:8 }}>
                {reprise ? "SÉANCE EN COURS" : "SÉANCE NON TERMINÉE"}
              </div>
              <div style={{ fontFamily:DISPLAY, fontSize:26, lineHeight:1 }}>{rec.w}</div>
              <p style={{ fontSize:12.5, color:C.ash, lineHeight:1.5, margin:"8px 0 14px" }}>
                {reprise
                  ? `${!pos ? "Le chrono était lancé." : pos.warm ? "Tu étais dans l'échauffement."
                      : `Tu étais à la minute ${pos.minute} sur ${pos.total}.`} Elle reprendra en pause, là où tu l'as laissée.`
                  : occupe
                    ? `Laissée en cours le ${shortFr(rec.d)}, mais ce jour-là porte déjà ${entreeA(log, rec.d).w}. Une journée ne peut tenir qu'une séance pour le moment : celle-ci ne peut pas s'enregistrer sans effacer l'autre.`
                    : `Laissée en cours le ${shortFr(rec.d)}. Trop ancienne pour être reprise : tu peux l'enregistrer telle quelle ou l'abandonner.`}
              </p>
              <div style={{ display:"flex", gap:8 }}>
                {!occupe && (
                <button onClick={reprise ? resumePending : savePending}
                  style={{ flex:1, padding:"13px 0", background:C.lime, color:C.ink,
                    fontFamily:MONO, fontSize:10, fontWeight:700, letterSpacing:".1em", borderRadius:2 }}>
                  {reprise ? "REPRENDRE" : "ENREGISTRER"}
                </button>
                )}
                <button onClick={dropPending}
                  style={{ flex:1, padding:"13px 0", border:`1px solid ${C.line}`, color:C.ash,
                    fontFamily:MONO, fontSize:10, fontWeight:700, letterSpacing:".1em", borderRadius:2 }}>
                  ABANDONNER
                </button>
              </div>
            </div>
          );
        })()}

        {axPending && !axEtapes && (
          <RepriseAthlean pending={axPending} onReprendre={reprendreAthlean}
            onEnregistrer={enregistrerPendingAthlean} onAbandonner={abandonnerPendingAthlean} />
        )}

        {backupStale && tab === "suivi" && (
          <div style={{ padding:12, marginBottom:20, border:`1px solid ${C.ember}`, borderRadius:2,
            fontSize:12.5, lineHeight:1.5, color:C.bone }}>
            Aucune sauvegarde depuis plus de 30 jours. Télécharge le fichier plus bas.
          </div>
        )}

        {tab === "seance" && mode === "athleanX" ? (
          <div className="univers-athlean">
            <ChoixMode mode={mode} onChoix={setMode} />
            {axSaisie && axFaite ? (
              <SaisieReps seance={axFaite} valeurs={axSaisie.valeurs}
                onChange={(i, v) => setAxSaisie((cur) => { const valeurs = [...cur.valeurs]; valeurs[i] = v; return { ...cur, valeurs }; })}
                onValider={validerReps} />
            ) : (
            <EntreeAthlean propose={workoutPropose(athlean)} dernier={dernierWorkout(athlean)}
              workout={axWorkout} onWorkout={setAxWorkout}
              enregistree={axFaite}
              enCours={!!axPending} onLancer={lancerAthlean}
              echauffement={axEchauffement} onEchauffement={() => setAxEchauffement(!axEchauffement)}>
              {axFaite && (
                <EtirementsAthlean faits={axFaite.str} propose={axEtirement}
                  onProposer={() => setAxEtirement(etirementSuggere())}
                  onAutre={() => setAxEtirement(etirementSuivant(axEtirement))}
                  onLancer={() => setAxEtirementEtapes(etapesEtirement(axEtirement))} />
              )}
            </EntreeAthlean>
            )}
            {axEtapes && (
              <ChronoAthlean etapes={axEtapes} initial={axInitial} onSauver={sauverAthlean} records={axRecords}
                onFermer={fermerAthlean} onFin={() => finirAthlean()} />
            )}
            {axEtapes && axChoix && axCourante && (
              <SuiteAthlean workoutId={axCourante.workoutId} onChoix={choisirSuite} />
            )}
            {axEtirementEtapes && (
              <ChronoAthlean etapes={axEtirementEtapes} onFermer={() => setAxEtirementEtapes(null)} onFin={finirEtirement} />
            )}
          </div>
        ) : tab === "seance" ? (
          <React.Fragment>
            <ChoixMode mode={mode} onChoix={setMode} />
            <div style={{ display:"flex", gap:6, marginBottom:28 }}>
              {DAYS.map((d) => {
                const on = d.key === dayKey, done = weekDone[d.key];
                return (
                  <button key={d.key} onClick={() => { setDayKey(d.key); setVariant(null); setSeen([]); setSaveState("idle"); setFinisher(null); setStretch(null); setPropose(null); setEndOpen(false); setAborted(false); }}
                    style={{ flex:1, padding:"8px 0", position:"relative", fontFamily:MONO, fontSize:11, fontWeight:700,
                      background: on ? C.bone : "transparent", color: on ? C.ink : (done ? C.bone : C.ash),
                      border:`1px solid ${on ? C.bone : C.line}`, borderRadius:2 }}>
                    {d.short}
                    {done && <span style={{ position:"absolute", bottom:3, left:"50%", transform:"translateX(-50%)",
                      width:12, height:2, background: on ? C.ink : C.lime }} />}
                  </button>
                );
              })}
            </div>

            <div style={{ fontFamily:DISPLAY, fontSize:46, lineHeight:.92 }}>{day.long}</div>
            <div style={{ fontFamily:MONO, fontSize:11, letterSpacing:".1em", color:accent, margin:"4px 0 24px" }}>
              {day.theme.toUpperCase()}
            </div>

            {!faitEtEnregistre && (
              <div style={{ borderLeft:`2px solid ${C.line}`, paddingLeft:12, marginBottom:24,
                fontSize:12.5, color:C.ash, lineHeight:1.5 }}>
                <span style={{ color:C.bone }}>Avant.</span> Squats latéraux, élévations latérales de jambe,
                isométries kiné, puis 30 s de deep squat.
              </div>
            )}

            {faitEtEnregistre ? (
              /* La séance est derrière : plus de consignes, plus de chrono à
                 lancer. Relire les consignes d'un travail déjà fait n'aide
                 personne, et le bouton de lancement laissait croire qu'on
                 pouvait rejouer sa journée. Une seule porte, celle du bilan —
                 les consignes s'y retrouvent, du côté relecture. */
              <div style={{ borderTop:`1px solid ${C.line}`, paddingTop:18 }}>
                <div style={{ fontFamily:MONO, fontSize:10, letterSpacing:".12em", color:C.lime }}>
                  ✓ SÉANCE ENREGISTRÉE
                </div>
                <div style={{ fontFamily:DISPLAY, fontSize:30, lineHeight:1, margin:"8px 0 0" }}>
                  {wod.name}
                </div>
                <p style={{ fontSize:12.5, color:C.ash, lineHeight:1.5, margin:"8px 0 0" }}>
                  {entreeDuJour.valide
                    ? "Tes chiffres sont relus."
                    : "Tes chiffres n'ont pas encore été relus."}
                </p>
                <button onClick={revoirBilan} style={{ width:"100%", padding:"16px 0", marginTop:16,
                  background: entreeDuJour.valide ? "transparent" : C.bone,
                  border:`1px solid ${entreeDuJour.valide ? C.line : C.bone}`,
                  color: entreeDuJour.valide ? C.bone : C.ink,
                  fontFamily:DISPLAY, fontSize:18, letterSpacing:".04em", borderRadius:2 }}>
                  REVOIR MON BILAN
                </button>
                {saveState === "error" && (
                  <div style={{ marginTop:14, fontSize:12.5, color:C.ember }}>
                    Enregistrement impossible sur cet appareil. Vérifie que le navigateur
                    n'est pas en navigation privée.
                  </div>
                )}
              </div>
            ) : wod ? (
              <div key={runId}>
                <div style={{ display:"flex", alignItems:"baseline", justifyContent:"space-between",
                  borderTop:`1px solid ${C.line}`, paddingTop:18, marginBottom:4 }}>
                  <span style={{ fontFamily:DISPLAY, fontSize:30, lineHeight:1 }}>{wod.name}</span>
                  <span style={{ fontFamily:MONO, fontSize:12, fontWeight:700, color:accent }}>{wod.dur}</span>
                </div>
                <p style={{ fontSize:13, color:C.ash, lineHeight:1.5, margin:"0 0 16px" }}>{wod.meta}</p>

                <div style={{ display:"flex", flexWrap:"wrap", gap:5, marginBottom:22 }}>
                  {patternsOfWorkout(wod).map((p) => {
                    const neuf = !weekPatterns.has(p);
                    return (
                      <span key={p} style={{ fontFamily:MONO, fontSize:9, letterSpacing:".1em",
                        padding:"4px 7px", borderRadius:2,
                        background: neuf ? C.lime : "transparent",
                        color: neuf ? C.ink : C.ash,
                        border: `1px solid ${neuf ? C.lime : C.line}` }}>
                        {PATTERNS.find((x) => x.id === p).label}
                      </span>
                    );
                  })}
                </div>

                <Rail blocks={wod.blocks} accent={accent} level={level} reduced={reduced} />

                <div style={{ background:C.steel, borderRadius:3, padding:16, fontSize:13.5, lineHeight:1.55, marginTop:8 }}>
                  <span style={{ fontFamily:MONO, fontSize:10, letterSpacing:".14em", color:accent }}>OBJECTIF</span>
                  <div style={{ marginTop:6 }}>{wod.goal}</div>
                </div>

                {askScore && (
                  <div style={{ marginTop:12, padding:16, background:C.steel, borderRadius:3, border:`1px solid ${C.ember}` }}>
                    <div style={{ fontFamily:MONO, fontSize:10, letterSpacing:".12em", color:C.ash }}>{wod.testLabel.toUpperCase()}</div>
                    <input type="number" inputMode="numeric" autoFocus value={scoreInput}
                      onChange={(e) => setScoreInput(e.target.value)} placeholder="—"
                      style={{ width:"100%", marginTop:8, padding:"8px 0", background:"transparent", color:C.bone,
                        fontFamily:DISPLAY, fontSize:34, border:"none", borderBottom:`1px solid ${C.line}`, outline:"none" }} />
                  </div>
                )}
                {saveState === "error" && <div style={{ marginTop:14, fontSize:12.5, color:C.ember }}>Enregistrement impossible sur cet appareil. Vérifie que le navigateur n'est pas en navigation privée.</div>}
                {/* Cocher « séance faite » depuis l'onglet d'un autre jour se
                    heurte au même mur que la fin du chrono, et doit le dire
                    ici plutôt que de ne rien faire. */}
                {nonEnregistree && <div style={{ marginTop:14, fontSize:12.5, color:C.ember }}>Aujourd'hui porte déjà {entryToday.w}, et une journée ne peut en tenir qu'une pour le moment. Efface-la depuis son bilan pour enregistrer celle-ci à la place.</div>}

                <p style={{ marginTop:16, fontSize:12, color:C.ash, lineHeight:1.5 }}>
                  Barre trop dure ? Fais des négatives : tu montes en sautant, tu descends en 5 s.
                  Trois répétitions propres valent mieux que cinq lancées. Les chin-ups passent souvent
                  mieux que les pull-ups, garde-les pour les jours fatigués.
                </p>

              </div>
            ) : (
              <div style={{ border:`1px dashed ${C.line}`, borderRadius:3, minHeight:200, display:"flex",
                alignItems:"center", justifyContent:"center", textAlign:"center", padding:"0 24px",
                color:C.ash, fontSize:13.5, lineHeight:1.6, whiteSpace:"pre-line" }}>
                {classiqueFait[dayKey] ? "Séance déjà enregistrée ce jour-là.\nTu peux quand même en tirer une." : `${pool.length} séances possibles pour ce jour.\nAppuie pour en tirer une.`}
              </div>
            )}
          </React.Fragment>
        ) : (
          <React.Fragment>
            <div style={{ display:"flex", gap:24, alignItems:"flex-end", marginBottom:32 }}>
              <div>
                <div style={{ fontFamily:DISPLAY, fontSize:60, lineHeight:.85 }}>{monthCount}</div>
                <div style={{ fontFamily:MONO, fontSize:10, letterSpacing:".12em", color:C.ash }}>CE MOIS</div>
              </div>
              <div>
                <div style={{ fontFamily:DISPLAY, fontSize:60, lineHeight:.85 }}>{last28}</div>
                <div style={{ fontFamily:MONO, fontSize:10, letterSpacing:".12em", color:C.ash }}>SUR 28 JOURS</div>
              </div>
            </div>

            <Label>CETTE SEMAINE · {weekCount}/5</Label>
            <div style={{ display:"flex", gap:6, marginBottom:32 }}>
              {DAYS.map((d) => (
                <div key={d.key} style={{ flex:1, height:42, display:"flex", alignItems:"center", justifyContent:"center",
                  background: weekDone[d.key] ? C.lime : "transparent", border:`1px solid ${weekDone[d.key] ? C.lime : C.line}`,
                  color: weekDone[d.key] ? C.ink : C.ash, fontFamily:MONO, fontSize:11, fontWeight:700, borderRadius:2 }}>
                  {d.short}
                </div>
              ))}
            </div>

            {/* Un schéma devenu inatteignable — le squat quand le genou est
                déclaré — n'est ni couvert ni manquant. Le compter dans les
                manquants ferait une case que rien ne peut cocher, et le
                compter dans les couverts ferait dire à la semaine qu'elle a
                squatté. Il sort donc du compte, et il est nommé. */}
            {(() => {
              const dispo = PATTERNS.filter((p) => !perdus.includes(p.id));
              const faits = dispo.filter((p) => weekPatterns.has(p.id));
              const manquants = dispo.filter((p) => !weekPatterns.has(p.id));
              return (
                <React.Fragment>
                  <Label>COUVERTURE DE LA SEMAINE · {faits.length}/{dispo.length}</Label>
                  <div style={{ display:"flex", flexWrap:"wrap", gap:5, marginBottom:10 }}>
                    {PATTERNS.map((p) => {
                      const hors = perdus.includes(p.id);
                      const on = !hors && weekPatterns.has(p.id);
                      return (
                        <span key={p.id} style={{ fontFamily:MONO, fontSize:9, letterSpacing:".1em",
                          padding:"6px 8px", borderRadius:2,
                          background: on ? C.lime : "transparent", color: on ? C.ink : C.ash,
                          border:`1px solid ${on ? C.lime : C.line}`,
                          textDecoration: hors ? "line-through" : "none", opacity: hors ? .5 : 1 }}>
                          {p.label}
                        </span>
                      );
                    })}
                  </div>
                  <p style={{ fontSize:12.5, color:C.ash, lineHeight:1.5, margin:"0 0 32px" }}>
                    {manquants.length === 0
                      ? "Semaine complète. Tous les schémas moteurs atteignables ont été travaillés."
                      : faits.length === 0
                      ? "Rien d'enregistré cette semaine. Le générateur partira de zéro."
                      : `Il manque ${manquants.map((p) => p.label.toLowerCase()).join(", ")}. Le générateur privilégie les séances qui les couvrent.`}
                    {perdus.length > 0 && ` ${perdus.length > 1 ? "Les schémas" : "Le schéma"} ${perdus.join(", ")} ${perdus.length > 1 ? "sortent" : "sort"} du compte : tes zones sensibles les rendent inatteignables.`}
                  </p>
                </React.Fragment>
              );
            })()}

            <Label>8 DERNIÈRES SEMAINES</Label>
            <div style={{ display:"flex", alignItems:"flex-end", gap:6, height:90, marginBottom:6 }}>
              {weeks.map((w, i) => (
                <div key={i} style={{ flex:1, height:"100%", display:"flex", flexDirection:"column", justifyContent:"flex-end", alignItems:"center" }}>
                  <span style={{ fontFamily:MONO, fontSize:10, color:C.ash, marginBottom:4 }}>{w.n || ""}</span>
                  <div style={{ width:"100%", height: Math.max((w.n / maxWeek) * 68, w.n ? 4 : 2),
                    background: w.n === 0 ? C.line : (w.current ? C.lime : C.bone), borderRadius:1 }} />
                </div>
              ))}
            </div>
            <div style={{ display:"flex", gap:6, marginBottom:32 }}>
              {weeks.map((w, i) => <div key={i} style={{ flex:1, textAlign:"center", fontFamily:MONO, fontSize:8, color:C.ash }}>{w.label}</div>)}
            </div>

            {/* La progression d'Athlean X (F-23), seulement quand il y a des
                séances Athlean X à montrer. */}
            {athlean.length > 0 && <ProgressionAthlean entrees={athlean} />}

            <Label>NIVEAU</Label>
            <div style={{ display:"flex", gap:6, marginBottom:8 }}>
              {LEVELS.map((l) => {
                const on = l.id === level, unlocked = last28 >= l.need;
                return (
                  <button key={l.id} onClick={() => saveLevel(l.id)}
                    style={{ flex:1, padding:"12px 4px", background: on ? C.lime : "transparent",
                      color: on ? C.ink : (unlocked ? C.bone : C.ash), border:`1px solid ${on ? C.lime : C.line}`,
                      borderRadius:2, fontFamily:MONO, fontSize:10, fontWeight:700, letterSpacing:".06em" }}>
                    {l.name}
                    <div style={{ fontSize:8, fontWeight:400, marginTop:3, opacity:.75 }}>{l.desc}</div>
                  </button>
                );
              })}
            </div>
            <p style={{ fontSize:12.5, color:C.ash, lineHeight:1.5, margin:"0 0 32px" }}>
              {suggested > level
                ? `${last28} séances sur 28 jours : le niveau ${LEVELS.find((l) => l.id === suggested).name} est atteignable. À toi de décider.`
                : suggested < level
                ? `${last28} séances sur 28 jours. Tu es au-dessus du niveau que l'assiduité justifie — garde-le si les séances passent bien.`
                : `${last28} séances sur 28 jours. Niveau cohérent avec ton assiduité.`}
            </p>

            <Label>ZONES SENSIBLES</Label>
            <Zones actives={chroniques} onToggle={toggleChronique} />
            <p style={{ fontSize:12.5, color:C.ash, lineHeight:1.5, margin:"10px 0 32px" }}>
              Une zone cochée ici vaut pour toutes les séances : les exercices qui la sollicitent
              sont remplacés, à volume égal. Pour une douleur passagère, ne coche rien ici — la
              question est reposée avant chaque chrono.
            </p>

            <Label color={C.ember}>TESTS DU VENDREDI</Label>
            {tests.length === 0 ? (
              <p style={{ fontSize:12.5, color:C.ash, margin:"0 0 32px" }}>Aucun test enregistré. Le premier vendredi donnera ta référence.</p>
            ) : (
              <div style={{ marginBottom:32 }}>
                {tests.slice(0, 10).map((t, i) => {
                  const prev = tests[i + 1], delta = prev ? t.s - prev.s : null;
                  return (
                    <div key={t.d} style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline",
                      padding:"10px 0", borderBottom:`1px solid ${C.line}` }}>
                      <span style={{ fontFamily:MONO, fontSize:11, color:C.ash }}>{shortFr(t.d)} · {t.w}</span>
                      <span>
                        <span style={{ fontFamily:DISPLAY, fontSize:22 }}>{t.s}</span>
                        {delta !== null && <span style={{ fontFamily:MONO, fontSize:11, marginLeft:8,
                          color: delta > 0 ? C.lime : (delta < 0 ? C.ember : C.ash) }}>{delta > 0 ? `+${delta}` : delta}</span>}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Ce que la revue attend de toi, avant de proposer de l'exporter.
                Une séance signalée sans un mot se relit mal dans trois
                semaines : le récap la redemande, et cet écran aussi. */}
            {(aDocumenterDans(log).length > 0 || log.some((e) => e.qualite === "garder")) && (
              <React.Fragment>
                <Label color={aDocumenterDans(log).length ? C.ember : undefined}>REVUE DES SÉANCES</Label>
                <p style={{ fontSize:12.5, color:C.ash, lineHeight:1.5, margin:"0 0 32px" }}>
                  {aDocumenterDans(log).length > 0 && (
                    <React.Fragment>
                      <span style={{ color:C.ember }}>
                        {aDocumenterDans(log).length === 1
                          ? "Une séance signalée n'a pas de note"
                          : `${aDocumenterDans(log).length} séances signalées n'ont pas de note`}
                        {" "}({aDocumenterDans(log).map((e) => `${shortFr(e.d)} ${e.w}`).join(", ")}).
                      </span>
                      {" Ouvre son bilan pour dire ce qui clochait. "}
                    </React.Fragment>
                  )}
                  {log.filter((e) => e.qualite === "garder").length > 0 && (
                    `${log.filter((e) => e.qualite === "garder").length} séance${log.filter((e) => e.qualite === "garder").length > 1 ? "s gardées" : " gardée"} : le récap en donne le contenu complet.`
                  )}
                </p>
              </React.Fragment>
            )}

            <Label>SAUVEGARDE</Label>
            <button onClick={download} style={{ width:"100%", padding:"14px 0", marginBottom:8, background:C.bone,
              color:C.ink, fontFamily:MONO, fontSize:11, fontWeight:700, letterSpacing:".1em", borderRadius:2 }}>
              TÉLÉCHARGER LE FICHIER
            </button>
            <div style={{ display:"flex", gap:8, marginBottom:10 }}>
              <button onClick={buildRecap} style={{ flex:1, padding:"12px 0", border:`1px solid ${C.line}`,
                color:C.bone, fontFamily:MONO, fontSize:10, fontWeight:700, letterSpacing:".08em", borderRadius:2 }}>
                COPIER LE RÉCAP
              </button>
              <button onClick={() => { setImportOpen(!importOpen); setImportMsg(""); }}
                style={{ flex:1, padding:"12px 0", border:`1px solid ${C.line}`, color:C.bone,
                  fontFamily:MONO, fontSize:10, fontWeight:700, letterSpacing:".08em", borderRadius:2 }}>
                RESTAURER
              </button>
            </div>
            <p style={{ fontSize:11.5, color:C.ash, lineHeight:1.5, margin:"0 0 12px" }}>
              {lastBackup ? `Dernière sauvegarde : ${shortFr(lastBackup)}.` : "Aucune sauvegarde encore téléchargée."} Le
              fichier .json est ta seule copie hors du téléphone. Le récap est une version texte à coller dans une conversation.
            </p>

            {recap && (
              <textarea readOnly value={recap} onFocus={(e) => e.target.select()}
                style={{ width:"100%", height:150, padding:12, marginBottom:12, background:C.steel, color:C.ash,
                  fontFamily:MONO, fontSize:10, lineHeight:1.6, border:`1px solid ${C.line}`, borderRadius:2 }} />
            )}

            {importOpen && (
              <div style={{ marginBottom:20 }}>
                <textarea value={importText} onChange={(e) => setImportText(e.target.value)}
                  placeholder="Colle ici le contenu d'un fichier workout-….json"
                  style={{ width:"100%", height:110, padding:12, background:C.steel, color:C.bone,
                    fontFamily:MONO, fontSize:10, lineHeight:1.6, border:`1px solid ${C.line}`, borderRadius:2 }} />
                <button onClick={doImport} style={{ width:"100%", padding:"12px 0", marginTop:8, background:C.lime,
                  color:C.ink, fontFamily:MONO, fontSize:10, fontWeight:700, letterSpacing:".1em", borderRadius:2 }}>
                  FUSIONNER AVEC L'HISTORIQUE
                </button>
                <p style={{ fontSize:11.5, color: importMsg.startsWith("Ce texte") ? C.ember : C.ash, lineHeight:1.5, marginTop:8 }}>
                  {importMsg || "La fusion garde une séance par date, rien n'est écrasé au hasard."}
                </p>
              </div>
            )}

            <div style={{ marginTop:24 }}>
              {confirmReset ? (
                <div style={{ display:"flex", gap:8 }}>
                  <button onClick={() => { saveLog([]); setConfirmReset(false); }}
                    style={{ flex:1, padding:"12px 0", background:C.ember, color:C.ink, fontFamily:MONO, fontSize:10, fontWeight:700, borderRadius:2 }}>
                    EFFACER {log.length} SÉANCES
                  </button>
                  <button onClick={() => setConfirmReset(false)}
                    style={{ flex:1, padding:"12px 0", border:`1px solid ${C.line}`, color:C.ash, fontFamily:MONO, fontSize:10, borderRadius:2 }}>
                    ANNULER
                  </button>
                </div>
              ) : (
                <button onClick={() => setConfirmReset(true)} style={{ fontFamily:MONO, fontSize:10, color:C.line, letterSpacing:".1em" }}>
                  EFFACER L'HISTORIQUE
                </button>
              )}
            </div>
          </React.Fragment>
        )}
      </div>

      {/* Aucune action au bas de la fiche quand la séance du jour est faite :
          « lancer le chrono » et « autre séance » proposaient de rejouer une
          journée déjà jouée. Rien non plus sous Athlean X, qui a son propre
          bouton : celui-ci tirait une séance Classique en arrière-plan. */}
      {tab === "seance" && mode !== "athleanX" && !faitEtEnregistre && (
        <div style={{ position:"fixed", bottom:0, left:0, right:0, display:"flex", justifyContent:"center",
          padding:"16px 20px calc(20px + env(safe-area-inset-bottom))",
          background:`linear-gradient(to top, ${C.ink} 62%, rgba(11,11,12,0))` }}>
          <div style={{ width:"100%", maxWidth:460 }}>
            {wod && (
              <button onClick={() => setSetupOpen(true)} style={{ width:"100%", padding:"14px 0", marginBottom:8,
                background:C.steel, border:`1px solid ${accent}`, color:accent,
                fontFamily:DISPLAY, fontSize:16, letterSpacing:".06em", borderRadius:2 }}>
                ▶ LANCER LE CHRONO
              </button>
            )}
            <div style={{ display:"flex", gap:8 }}>
              <button onClick={generate} style={{ flex: wod ? "0 0 42%" : 1, padding:"16px 0",
                background: wod ? "transparent" : accent, border: wod ? `1px solid ${C.line}` : "none",
                color: wod ? C.bone : C.ink, fontFamily:DISPLAY, fontSize: wod ? 15 : 20, letterSpacing:".04em", borderRadius:2 }}>
                {wod ? `AUTRE SÉANCE${pool.length > 1 ? ` (${seen.length}/${pool.length})` : ""}` : "GÉNÉRER LA SÉANCE"}
              </button>
              {wod && (
                <button onClick={finish} disabled={saveState === "done"}
                  style={{ flex:1, padding:"16px 0", background: saveState === "done" ? C.steel : accent,
                    color: saveState === "done" ? C.ash : C.ink, fontFamily:DISPLAY, fontSize:17, letterSpacing:".04em", borderRadius:2 }}>
                  {saveState === "done" ? "ENREGISTRÉE" : askScore ? "VALIDER LE SCORE" : "SÉANCE FAITE"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Réglages avant lancement */}
      {setupOpen && wod && (
        <div style={{ position:"fixed", inset:0, zIndex:40, background:"rgba(11,11,12,.94)", display:"flex",
          alignItems:"flex-end", justifyContent:"center" }} onClick={() => setSetupOpen(false)}>
          <div onClick={(e) => e.stopPropagation()} style={{ width:"100%", maxWidth:460, background:C.steel,
            borderTop:`1px solid ${C.line}`, borderRadius:"3px 3px 0 0",
            padding:"24px 20px calc(24px + env(safe-area-inset-bottom))" }}>
            <div style={{ fontFamily:MONO, fontSize:10, letterSpacing:".14em", color:C.ash, marginBottom:14 }}>
              AVANT DE LANCER
            </div>

            <Coche on={warmup} onToggle={() => setWarmup(!warmup)} titre="Échauffement"
              detail="5 min au début. Tu peux le passer à tout moment." />
            <Coche on={correctif} onToggle={() => setCorrectif(!correctif)} titre="Pubalgie"
              detail="5 min avant la séance : 4 × 45 s de flexion de hanche, puis 2 × 1 min de dead bug." />

            <div style={{ margin:"18px 0 4px" }}>
              <div style={{ fontFamily:MONO, fontSize:10, letterSpacing:".14em", color:C.ash, marginBottom:10 }}>
                TU AS MAL QUELQUE PART ?
              </div>
              <Zones actives={malDuJour} verrouillees={chroniques} onToggle={toggleMalDuJour} />
              <ZonesEffet zones={zonesDuJour} subs={subs} perdus={perdus} />
            </div>

            <p style={{ fontSize:12, color:C.ash, lineHeight:1.5, margin:"16px 0 18px" }}>
              Le chrono suit {wod.name}. Trois bips avant chaque bascule. À la fin, il te proposera
              un finisher et des étirements. Garde le téléphone déverrouillé, le son activé.
            </p>

            <button onClick={startTimer} style={{ width:"100%", padding:"16px 0", background:accent, color:C.ink,
              fontFamily:DISPLAY, fontSize:19, letterSpacing:".04em", borderRadius:2 }}>
              DÉMARRER
            </button>
          </div>
        </div>
      )}

      {run && (
        <Timer key={`${run.segment}-${run.startedAt}`} initial={run} level={level}
          onPersist={persistRun} onDone={segmentDone} />
      )}

      {/* ---- Écran de fin ---- */}
      {endOpen && wod && (() => {
        const vol = volumeOf(wod.name, level);
        const volFin = finisher ? volumeOf(finisher.name, level) : null;
        const streak = streakOf(joursFaits, today);
        const pats = patternsOfWorkout(wod);
        const manque = PATTERNS.filter((p) => !weekPatterns.has(p.id) && !perdus.includes(p.id));
        const ressenti = (ligneDuJour && ligneDuJour.ressenti) || null;
        const stance = finisherStance(ressenti);
        /* Une fois la séance relue, le total montre ce qui a été fait. Avant, il
           ne peut montrer que ce qui était prescrit — et sur un format à tours
           ouverts, seulement le contenu d'un tour. */
        const reel = ligneDuJour && ligneDuJour.valide
          ? volumeReel(wod.name, level, ligneDuJour.perfs, ligneDuJour.s) : null;
        const fait = reel && reel.complet;
        const valide = !!(ligneDuJour && ligneDuJour.valide);
        const besoinScore = wod.test && !(ligneDuJour && ligneDuJour.s != null);

        return (
          <>
          <div style={{ position:"fixed", inset:0, zIndex:45, background:C.ink, overflowY:"auto",
            padding:"max(28px, env(safe-area-inset-top)) 20px calc(28px + env(safe-area-inset-bottom))" }}>
            <div style={{ maxWidth:460, margin:"0 auto" }}>

              <BilanEntete stage={endStage} wod={wod} finisher={finisher} stretch={stretch}
                vol={vol} volFin={volFin} reel={reel} fait={fait}
                streak={streak} weekCount={weekCount} />

              {/* Le refus d'écriture se dit, et se dit ici : c'est l'écran où on
                  croit sa séance enregistrée. Muet, il laissait croire que le
                  travail était compté. */}
              {nonEnregistree && (
                <div style={{ marginBottom:28, padding:"15px 16px 16px", borderRadius:3,
                  background:C.steel, border:`1px solid ${C.ember}` }}>
                  <div style={{ fontFamily:MONO, fontSize:9.5, letterSpacing:".16em",
                    color:C.ember, marginBottom:6 }}>
                    SÉANCE NON ENREGISTRÉE
                  </div>
                  <p style={{ fontSize:13, color:C.ash, lineHeight:1.5, margin:0 }}>
                    Aujourd'hui porte déjà <b style={{ color:C.bone }}>{entryToday.w}</b>, et une
                    journée ne peut en tenir qu'une pour le moment. Celle-ci n'a rien écrit :
                    tes chiffres du matin sont intacts. Pour la garder à la place, efface
                    d'abord la séance du jour depuis son bilan.
                  </p>
                </div>
              )}

              {/* Le ressenti. Après les chiffres, il arrive à un moment de recul
                  naturel. Et il reste loin du chemin du pouce vers les boutons
                  d'action, pour éviter le tap réflexe sur « juste ». Aucune
                  réponse présélectionnée, aucune obligation de répondre : une
                  séance sans réponse est simplement une séance sans signal. */}
              {!nonEnregistree && askRessenti({ stage: endStage, aborted }) && (
                /* Tant qu'elle est sans réponse, la question est la seule chose
                   de l'écran qui attende quelque chose : elle le dit avec le
                   liseré d'accent et l'oeil s'y pose. Répondre l'éteint, et le
                   bloc redevient un élément de bilan parmi les autres. */
                <div style={{ marginBottom:28, padding:"15px 16px 16px", borderRadius:3,
                  background:C.steel, border:`1px solid ${ressenti ? C.line : C.lime}` }}>
                  <div style={{ fontFamily:MONO, fontSize:9.5, letterSpacing:".16em",
                    color: ressenti ? C.ash : C.lime, marginBottom:6 }}>
                    RESSENTI DU JOUR
                  </div>
                  <div style={{ fontFamily:DISPLAY, fontSize:26, lineHeight:1, marginBottom:14 }}>
                    C'ÉTAIT COMMENT ?
                  </div>
                  <div style={{ display:"flex", gap:6 }}>
                    {RESSENTIS.map((r) => {
                      const on = ressenti === r.id;
                      return (
                        <button key={r.id} onClick={() => answerRessenti(r.id)}
                          style={{ flex:1, padding:"15px 0", borderRadius:2,
                            background: on ? C.lime : "transparent",
                            border:`1px solid ${on ? C.lime : C.line}`,
                            color: on ? C.ink : C.bone,
                            fontFamily:MONO, fontSize:9.5, fontWeight:700, letterSpacing:".07em" }}>
                          {r.label}
                        </button>
                      );
                    })}
                  </div>
                  {ressenti && (
                    <p style={{ fontSize:14, color:C.bone, lineHeight:1.45, margin:"13px 0 0" }}>
                      {retourDe(ressenti)}
                    </p>
                  )}
                </div>
              )}

              {/* La qualité vient après le ressenti, jamais en même temps :
                  deux rangées de trois boutons côte à côte se répondraient
                  l'une pour l'autre. Tant que le ressenti attend, celle-ci se
                  tait ; une fois répondu, la séance peut être jugée. */}
              {!nonEnregistree && ligneDuJour && askQualite({ stage: endStage })
                && (ressenti || !askRessenti({ stage: endStage, aborted })) && (
                <div style={{ marginBottom:28, padding:"15px 16px 16px", borderRadius:3,
                  background:C.steel, border:`1px solid ${ligneDuJour.qualite ? C.line : C.lime}` }}>
                  <Qualite valeur={ligneDuJour.qualite} note={ligneDuJour.note}
                    onChoix={(v) => patchEntry(todayIso, { qualite: v })}
                    onNote={(t) => patchEntry(todayIso, { note: t })} />
                </div>
              )}

              <BilanPatterns pats={pats} manque={manque} />

              {/* Proposition */}
              {propose && (
                <div style={{ borderTop:`1px solid ${C.line}`, paddingTop:20, marginBottom:20 }}>
                  <div style={{ fontFamily:MONO, fontSize:10, letterSpacing:".14em",
                    color: propose.kind === "finisher" ? C.lime : C.ash, marginBottom:6 }}>
                    {propose.kind === "finisher"
                      ? `FINISHER · ${propose.fam === "cardio" ? "CARDIO" : "ABDOS"}`
                      : "ÉTIREMENTS"}
                  </div>
                  <div style={{ display:"flex", alignItems:"baseline", justifyContent:"space-between", marginBottom:4 }}>
                    <span style={{ fontFamily:DISPLAY, fontSize:26, lineHeight:1 }}>{propose.name}</span>
                    <span style={{ fontFamily:MONO, fontSize:12, fontWeight:700,
                      color: propose.kind === "finisher" ? C.lime : C.ash }}>
                      {propose.kind === "finisher" ? propose.dur : "5 min"}
                    </span>
                  </div>
                  <p style={{ fontSize:13, color:C.ash, lineHeight:1.5, margin:"0 0 18px" }}>{propose.meta}</p>
                  <Rail blocks={propose.blocks} accent={propose.kind === "finisher" ? C.lime : C.ash}
                    level={propose.kind === "finisher" ? level : 1} reduced={reduced} />
                  <div style={{ display:"flex", gap:8, marginTop:4 }}>
                    <button onClick={propose.kind === "finisher" ? lancerFinisher : lancerStretch}
                      style={{ flex:1, padding:"15px 0", background: propose.kind === "finisher" ? C.lime : C.bone,
                        color:C.ink, fontFamily:DISPLAY, fontSize:16, letterSpacing:".04em", borderRadius:2 }}>
                      ▶ LANCER
                    </button>
                    <button onClick={propose.kind === "finisher" ? drawFinisher : drawStretch}
                      style={{ flex:"0 0 38%", padding:"15px 0", border:`1px solid ${C.line}`, color:C.bone,
                        fontFamily:DISPLAY, fontSize:14, letterSpacing:".04em", borderRadius:2 }}>
                      EN TIRER UN AUTRE
                    </button>
                  </div>
                  {/* Sans cette sortie, tirer une proposition enfermait l'écran :
                      plus d'étirements, plus de stats, plus de fermeture. Et
                      répondre « trop facile » devenait un geste risqué. */}
                  <button onClick={() => setPropose(null)} style={{ width:"100%", padding:"12px 0",
                    marginTop:6, fontFamily:MONO, fontSize:10, letterSpacing:".12em", color:C.ash }}>
                    {propose.kind === "finisher" ? "SANS FINISHER" : "SANS ÉTIREMENTS"}
                  </button>
                </div>
              )}

              {/* Actions */}
              {!propose && (
                <div style={{ borderTop:`1px solid ${C.line}`, paddingTop:20 }}>
                  {/* « Trop dur » retire le finisher au lieu de le proposer plus
                      doucement : insister auprès de quelqu'un qui vient de dire
                      que c'était trop dur est le meilleur moyen de le faire
                      arrêter. Les étirements deviennent alors l'action
                      principale, il reste quelque chose à faire. */}
                  {endStage === "workout" && !finisher && stance !== "aucun" && (
                    <>
                      <p style={{ fontSize:13.5, lineHeight:1.5, margin:"0 0 14px" }}>
                        Encore du jus ? Un finisher de 10 minutes maximum.
                      </p>
                      <button onClick={drawFinisher} style={{ width:"100%", padding:"16px 0", marginBottom:8,
                        background:C.lime, color:C.ink, fontFamily:DISPLAY, fontSize:18,
                        letterSpacing:".04em", borderRadius:2 }}>
                        AJOUTER UN FINISHER
                      </button>
                    </>
                  )}
                  {!stretch && (
                    <button onClick={drawStretch} style={{ width:"100%", padding:"15px 0", marginBottom:8,
                      background: stance === "aucun" && valide ? C.bone : "transparent",
                      border:`1px solid ${C.bone}`, color: stance === "aucun" && valide ? C.ink : C.bone,
                      fontFamily:DISPLAY, fontSize:16, letterSpacing:".04em", borderRadius:2 }}>
                      ÉTIREMENTS · 5 MIN
                    </button>
                  )}

                  {/* Le libellé annonce ce qu'on va voir. « Valider la séance »
                      sonnait administratif et cachait que l'écran suivant est
                      celui de ses propres chiffres, corrigeables — donc, le
                      vendredi, celui du score du test.

                      Relire ne crée pas la ligne du jour : elle est écrite
                      depuis la fin du chrono. Tant que ce passage reste à
                      faire, c'est lui qui porte le plein, les autres actions
                      passent en contour. */}
                  {valide ? (
                    <>
                      <div style={{ padding:"15px 0", marginBottom:2, textAlign:"center",
                        borderRadius:2, border:`1px solid ${C.line}`, fontFamily:MONO,
                        fontSize:10, letterSpacing:".14em", color:C.lime }}>
                        ✓ SÉANCE VALIDÉE
                      </div>
                      <button onClick={() => setPerfsOpen(true)} style={{ width:"100%",
                        padding:"11px 0", marginBottom:8, fontFamily:MONO, fontSize:10,
                        letterSpacing:".12em", color:C.ash }}>
                        REVOIR MES CHIFFRES
                      </button>
                    </>
                  ) : (
                    <>
                      <button onClick={() => setPerfsOpen(true)} style={{ width:"100%",
                        padding:"16px 0", marginBottom: besoinScore ? 7 : 8,
                        background: besoinScore ? C.ember : C.bone, color:C.ink,
                        fontFamily:DISPLAY, fontSize:18, letterSpacing:".04em", borderRadius:2 }}>
                        MES CHIFFRES DU JOUR
                      </button>
                      {besoinScore && (
                        <p style={{ fontSize:12, color:C.ash, lineHeight:1.45, margin:"0 0 12px" }}>
                          {wod.testLabel} : c'est là que le chiffre se saisit.
                        </p>
                      )}
                    </>
                  )}

                  {/* « Voir mes stats » a disparu d'ici. L'historique cumulé
                      était en concurrence avec le bilan du jour alors qu'il
                      vient après : un tap dessus fermait l'écran le plus
                      important du parcours, sans retour possible. L'onglet
                      SUIVI reste à un tap, une fois le bilan refermé.

                      Et fermer avant d'avoir vu ses chiffres demande une
                      confirmation : c'est le seul geste de cet écran dont la
                      conséquence n'était pas devinable. Une sortie subsiste
                      quand même — un écran de fin sans issue a déjà été un
                      piège une fois. */}
                  {confirmFermer ? (
                    <div style={{ padding:"14px 16px 16px", border:`1px solid ${C.ember}`, borderRadius:3 }}>
                      <p style={{ fontSize:13.5, lineHeight:1.5, margin:"0 0 14px" }}>
                        Tu n'as pas encore vu tes chiffres du jour. La séance est enregistrée,
                        et tu pourras y revenir depuis sa fiche.
                      </p>
                      <button onClick={() => { setConfirmFermer(false); setPerfsOpen(true); }}
                        style={{ width:"100%", padding:"15px 0", background:C.bone, color:C.ink,
                          fontFamily:DISPLAY, fontSize:17, letterSpacing:".04em", borderRadius:2 }}>
                        VOIR MES CHIFFRES
                      </button>
                      <button onClick={() => { setConfirmFermer(false); setEndOpen(false); }}
                        style={{ width:"100%", padding:"12px 0", marginTop:4, fontFamily:MONO,
                          fontSize:10, letterSpacing:".12em", color:C.ash }}>
                        FERMER QUAND MÊME
                      </button>
                    </div>
                  ) : (
                    <button onClick={() => (valide ? setEndOpen(false) : setConfirmFermer(true))}
                      style={{ width:"100%", padding: valide ? "15px 0" : "12px 0",
                        background:"transparent", border: valide ? `1px solid ${C.line}` : "none",
                        color: valide ? C.bone : C.ash, borderRadius:2,
                        fontFamily: valide ? DISPLAY : MONO, fontSize: valide ? 16 : 10,
                        letterSpacing: valide ? ".04em" : ".12em" }}>
                      FERMER
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {perfsOpen && (
            <Perfs name={wod.name} level={level} entry={ligneDuJour} subs={subs}
              accent={wod.test ? C.ember : C.lime}
              onValider={validerPerfs} onRetour={quitterPerfs} />
          )}
          </>
        );
      })()}

      {/* ---- Relecture d'une séance faite ---- */}
      {revoirOpen && faitEtEnregistre && (() => {
        /* Tout se lit sur la ligne relue, et non sur l'état de l'écran : le
           mode, le finisher et les étirements sont ceux du jour relu, qui n'est
           pas forcément aujourd'hui. Afficher le mode courant aurait recalculé
           les volumes de lundi au mode de mercredi. */
        const lvl = entreeDuJour.lvl || level;
        const fin = entreeDuJour.fin ? { name: entreeDuJour.fin } : null;
        return (
          <Revoir wod={wod} finisher={fin} subs={subs}
            stretch={entreeDuJour.str ? { name: entreeDuJour.str } : null} level={lvl}
            entry={entreeDuJour} accent={accent}
            vol={volumeOf(wod.name, lvl)}
            volFin={fin ? volumeOf(fin.name, lvl) : null}
            streak={streakOf(joursFaits, today)} weekCount={weekCount}
            pats={patternsOfWorkout(wod)}
            manque={PATTERNS.filter((p) => !weekPatterns.has(p.id) && !perdus.includes(p.id))}
            reduced={reduced}
            onValider={validerRevoir} onRetour={quitterRevoir}
            onQualite={(patch) => patchEntry(entreeDuJour.d, patch)}
            onSupprimer={supprimerLigne} />
        );
      })()}
    </div>
  );
}
