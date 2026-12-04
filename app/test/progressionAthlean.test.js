/* La progression des reps d'Athlean X (F-23) : un graphique par exercice,
   séance après séance — le tour 1 en courbe, le tour 2 quand il a été fait,
   et 0 veut dire « pas fait » (révision de Martin, 2026-12-04). */

import { describe, it, expect } from "vitest";
import { fait, tours, seancesDu, pointsDe, ecart, progressionAthlean, geometrie, records, recordPour } from "../src/lib/progressionAthlean.js";
import { entreeAthlean } from "../src/lib/journalAthlean.js";

describe("les deux tours d'une séance", () => {
  it("le premier passage est le tour 1, le second le tour 2", () => {
    expect(tours([14, 12])).toEqual({ tour1: 14, tour2: 12 });
    expect(tours([40])).toEqual({ tour1: 40, tour2: null });
  });
  it("0 veut dire pas fait, comme un vide", () => {
    expect(fait(0)).toBeNull();
    expect(fait(null)).toBeNull();
    expect(fait(7)).toBe(7);
    expect(tours([26, 0])).toEqual({ tour1: 26, tour2: null });
    expect(tours([null, 9])).toEqual({ tour1: null, tour2: 9 });
  });
  it("aucun tour fait, pas de point", () => {
    expect(tours([0])).toBeNull();
    expect(tours([null, 0])).toBeNull();
    expect(tours([])).toBeNull();
    expect(tours(undefined)).toBeNull();
  });
});

describe("les séances d'un workout", () => {
  it("ne garde que ce workout, dans l'ordre des dates puis de l'écriture", () => {
    const j = [
      entreeAthlean("2026-12-03", "A", "FAST", { "A-1.1": [3] }),
      entreeAthlean("2026-12-01", "A", "NORMAL", { "A-1.1": [1] }),
      entreeAthlean("2026-12-02", "B", "NORMAL", { "B-1.1": [9] }),
      entreeAthlean("2026-12-03", "A", "UN_TOUR", { "A-1.1": [4] }),
      { date: "2026-12-04", type: "autre", workoutId: "A" },
    ];
    expect(seancesDu(j, "A").map((e) => e.reps["A-1.1"][0])).toEqual([1, 3, 4]);
    expect(seancesDu(j, "B")).toHaveLength(1);
    expect(seancesDu(undefined, "A")).toEqual([]);
  });
});

describe("les points d'un exercice", () => {
  /* Le box squat alterné de Martin, export du 2026-12-04 : des tours 2
     notés 0 quand ils n'ont pas été faits. */
  const j = [
    entreeAthlean("2026-11-16", "A", "BUILD", { "A-1.1": [26, 20] }),
    entreeAthlean("2026-11-19", "A", "BUILD", { "A-1.1": [18, 0], "A-5.2": [30] }),
    entreeAthlean("2026-11-24", "A", "BUILD", { "A-1.1": [18, 18], "A-5.2": [0] }),
    entreeAthlean("2026-11-26", "A", "UN_TOUR", {}),
    entreeAthlean("2026-12-02", "A", "BUILD", { "A-1.1": [26, 0], "A-5.2": [28] }),
  ];
  const s = seancesDu(j, "A");
  it("le tour 1 à chaque séance, le tour 2 seulement s'il a été fait", () => {
    expect(pointsDe(s, "A-1.1").map((p) => [p.tour1, p.tour2])).toEqual([[26, 20], [18, null], [18, 18], [26, null]]);
  });
  it("un exercice fait à aucun tour ne donne pas de point, pas de zéro inventé", () => {
    expect(pointsDe(s, "A-5.2").map((p) => p.tour1)).toEqual([30, 28]);
  });
  it("l'écart compare les deux derniers tours 1", () => {
    expect(ecart(pointsDe(s, "A-1.1"))).toBe(8);
    expect(ecart(pointsDe(s, "A-5.2"))).toBe(-2);
    expect(ecart([{ tour1: 5, tour2: null }])).toBeNull();
    expect(ecart([{ tour1: 5, tour2: null }, { tour1: null, tour2: 4 }])).toBeNull();
  });
});

describe("l'écran d'un workout", () => {
  it("suit les six blocs de la fiche, seize exercices, chacun avec ses points", () => {
    const p = progressionAthlean([entreeAthlean("2026-12-01", "B", "NORMAL", { "B-4.1": [8, 6] })], "B");
    expect(p.blocs).toHaveLength(6);
    expect(p.blocs.flatMap((b) => b.exercices)).toHaveLength(16);
    const chin = p.blocs[3].exercices.find((x) => x.sourceId === "B-4.1");
    expect(chin.points).toEqual([{ date: "2026-12-01", mode: "NORMAL", tour1: 8, tour2: 6 }]);
    expect(chin.dernier).toBe(8);
    expect(p.blocs[5].exercices[0].sourceId).toBe("B-6.1");
  });
  it("compte les séances et celles qui ont des reps, un 0 seul n'en est pas", () => {
    const j = [
      entreeAthlean("2026-12-01", "A", "NORMAL", {}),
      entreeAthlean("2026-12-03", "A", "FAST", { "A-1.1": [null], "A-6.1": [0] }),
      entreeAthlean("2026-12-04", "A", "FAST", { "A-1.1": [12] }),
    ];
    const p = progressionAthlean(j, "A");
    expect(p.seances).toBe(3);
    expect(p.avecReps).toBe(1);
  });
  it("un journal vide donne des blocs sans points, un workout inconnu rien", () => {
    const p = progressionAthlean([], "A");
    expect(p.seances).toBe(0);
    expect(p.blocs.every((b) => b.exercices.every((x) => x.points.length === 0 && x.dernier === null))).toBe(true);
    expect(progressionAthlean([], "C")).toBeNull();
  });
});

describe("la géométrie de la courbe", () => {
  const pt = (tour1, tour2 = null) => ({ tour1, tour2 });
  it("un point seul se pose au centre", () => {
    expect(geometrie([pt(10)], { largeur: 300, hauteur: 64 })).toMatchObject([{ x: 150, y1: 32, y2: null }]);
  });
  it("des valeurs égales se posent à mi-hauteur, à pas égaux", () => {
    const g = geometrie([pt(5), pt(5, 5), pt(5)], { largeur: 300, hauteur: 64, marge: 14 });
    expect(g.map((p) => p.y1)).toEqual([32, 32, 32]);
    expect(g.map((p) => p.x)).toEqual([14, 150, 286]);
  });
  it("l'échelle couvre les deux tours : le plus haut en haut, le plus bas en bas", () => {
    const g = geometrie([pt(20, 10), pt(15)], { largeur: 300, hauteur: 64, marge: 14 });
    expect(g.map((p) => [p.y1, p.y2])).toEqual([[14, 50], [32, null]]);
    expect(geometrie([])).toEqual([]);
  });
});

/* F-24 : le record affiché pendant l'exercice, un par tour. */
describe("les records du chrono", () => {
  /* Les V-ups genoux fléchis de Martin (B-5.2), export du 2026-12-04. */
  const j = [
    entreeAthlean("2026-11-13", "B", "BUILD", { "B-5.2": [25, 45] }),
    entreeAthlean("2026-11-20", "B", "BUILD", { "B-5.2": [30, 30], "B-6.1": [30] }),
    entreeAthlean("2026-12-03", "B", "BUILD", { "B-5.2": [40, 0], "B-6.1": [0] }),
    entreeAthlean("2026-12-04", "A", "UN_TOUR", { "A-1.1": [26] }),
  ];
  const r = records(j);
  it("un record par tour, le 0 n'en fait pas", () => {
    expect(r["B-5.2"]).toEqual({ tour1: 40, tour2: 45 });
    expect(r["B-6.1"]).toEqual({ tour1: 30, tour2: null });
    expect(r["A-1.1"]).toEqual({ tour1: 26, tour2: null });
    expect(records([])).toEqual({});
  });
  it("le tour 1 lit le record du tour 1, le tour 2 celui du tour 2", () => {
    expect(recordPour(r, { t: "exercice", sourceId: "B-5.2", phase: "round1" })).toBe(40);
    expect(recordPour(r, { t: "exercice", sourceId: "B-5.2", phase: "round2" })).toBe(45);
    expect(recordPour(r, { t: "exercice", sourceId: "B-6.1", phase: "finisher" })).toBe(30);
  });
  it("rien quand il n'y a pas de record à montrer", () => {
    expect(recordPour(r, { t: "exercice", sourceId: "B-6.1", phase: "round2" })).toBeNull();
    expect(recordPour(r, { t: "exercice", sourceId: "B-1.1", phase: "round1" })).toBeNull();
    expect(recordPour(r, { t: "transition" })).toBeNull();
    expect(recordPour(null, { t: "exercice", sourceId: "B-5.2", phase: "round1" })).toBeNull();
  });
});
