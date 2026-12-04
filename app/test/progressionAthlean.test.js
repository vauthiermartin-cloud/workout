/* La progression des reps d'Athlean X (F-23) : un graphique par exercice,
   tours additionnés, séance après séance. */

import { describe, it, expect } from "vitest";
import { totalPassages, seancesDu, pointsDe, ecart, progressionAthlean, geometrie } from "../src/lib/progressionAthlean.js";
import { entreeAthlean } from "../src/lib/journalAthlean.js";

describe("les tours additionnés", () => {
  it("additionne les passages notés et ignore les vides", () => {
    expect(totalPassages([14, 12])).toEqual({ total: 26, passages: 2 });
    expect(totalPassages([14, null])).toEqual({ total: 14, passages: 1 });
    expect(totalPassages([null, 9])).toEqual({ total: 9, passages: 1 });
  });
  it("un zéro est une mesure, une liste vide ou absente n'en est pas une", () => {
    expect(totalPassages([0])).toEqual({ total: 0, passages: 1 });
    expect(totalPassages([null, null])).toBeNull();
    expect(totalPassages([])).toBeNull();
    expect(totalPassages(undefined)).toBeNull();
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
  const j = [
    entreeAthlean("2026-11-20", "A", "BUILD", { "A-1.1": [14, 12] }),
    entreeAthlean("2026-11-24", "A", "UN_TOUR", {}),
    entreeAthlean("2026-11-26", "A", "FAST", { "A-1.1": [15, null], "A-2.1": [10, 9] }),
    entreeAthlean("2026-12-01", "A", null, { "A-1.1": [null, null] }),
  ];
  it("une séance sans reps pour l'exercice ne donne pas de point, pas de zéro inventé", () => {
    const pts = pointsDe(seancesDu(j, "A"), "A-1.1");
    expect(pts).toEqual([
      { date: "2026-11-20", mode: "BUILD", total: 26, passages: 2 },
      { date: "2026-11-26", mode: "FAST", total: 15, passages: 1 },
    ]);
  });
  it("l'écart compare le dernier point au précédent", () => {
    expect(ecart(pointsDe(seancesDu(j, "A"), "A-1.1"))).toBe(-11);
    expect(ecart(pointsDe(seancesDu(j, "A"), "A-2.1"))).toBeNull();
    expect(ecart([])).toBeNull();
  });
});

describe("l'écran d'un workout", () => {
  it("suit les six blocs de la fiche, seize exercices, chacun avec ses points", () => {
    const p = progressionAthlean([entreeAthlean("2026-12-01", "B", "NORMAL", { "B-4.1": [8, 6] })], "B");
    expect(p.blocs).toHaveLength(6);
    expect(p.blocs.flatMap((b) => b.exercices)).toHaveLength(16);
    const chin = p.blocs[3].exercices.find((x) => x.sourceId === "B-4.1");
    expect(chin.points).toEqual([{ date: "2026-12-01", mode: "NORMAL", total: 14, passages: 2 }]);
    expect(p.blocs[5].exercices[0].sourceId).toBe("B-6.1");
  });
  it("compte les séances et celles qui ont des reps", () => {
    const j = [
      entreeAthlean("2026-12-01", "A", "NORMAL", {}),
      entreeAthlean("2026-12-03", "A", "FAST", { "A-1.1": [null] }),
      entreeAthlean("2026-12-04", "A", "FAST", { "A-1.1": [12] }),
    ];
    const p = progressionAthlean(j, "A");
    expect(p.seances).toBe(3);
    expect(p.avecReps).toBe(1);
  });
  it("un journal vide donne des blocs sans points, un workout inconnu rien", () => {
    const p = progressionAthlean([], "A");
    expect(p.seances).toBe(0);
    expect(p.blocs.every((b) => b.exercices.every((x) => x.points.length === 0))).toBe(true);
    expect(progressionAthlean([], "C")).toBeNull();
  });
});

describe("la géométrie de la courbe", () => {
  const pt = (total) => ({ total, passages: 1 });
  it("un point seul se pose au centre", () => {
    expect(geometrie([pt(10)], { largeur: 300, hauteur: 64 })).toMatchObject([{ x: 150, y: 32 }]);
  });
  it("des totaux égaux se posent à mi-hauteur, à pas égaux", () => {
    const g = geometrie([pt(5), pt(5), pt(5)], { largeur: 300, hauteur: 64, marge: 14 });
    expect(g.map((p) => p.y)).toEqual([32, 32, 32]);
    expect(g.map((p) => p.x)).toEqual([14, 150, 286]);
  });
  it("le plus haut total en haut, le plus bas en bas, dans les marges", () => {
    const g = geometrie([pt(10), pt(20), pt(15)], { largeur: 300, hauteur: 64, marge: 14 });
    expect(g.map((p) => p.y)).toEqual([50, 14, 32]);
    expect(geometrie([])).toEqual([]);
  });
});
