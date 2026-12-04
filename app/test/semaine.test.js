/* La semaine de SUIVI et de l'accueil (F-25) : sept jours, Classique et
   Athlean X séparés, barres empilées, mode d'ouverture. */

import { describe, it, expect } from "vitest";
import { JOURS_SEMAINE, semaineEnCours, semainesPassees, modeAOuvrir } from "../src/lib/semaine.js";
import { entreeAthlean } from "../src/lib/journalAthlean.js";

/* Vendredi 2026-12-04 : la semaine va du lundi 30/11 au dimanche 06/12. */
const vendredi = new Date(2026, 11, 4);
const cl = (d) => ({ d, w: "EMOM 20" });

describe("la semaine en cours", () => {
  it("sept jours, lundi à dimanche, en lettres françaises", () => {
    expect(JOURS_SEMAINE.map((j) => j.lettre).join(" ")).toBe("L M M J V S D");
    expect(semaineEnCours([], [], vendredi).jours).toHaveLength(7);
  });
  it("chaque jour dit ce qui y a été fait, et un jour à deux séances compte pour un", () => {
    const log = [cl("2026-11-27"), cl("2026-12-02")];
    const ax = [entreeAthlean("2026-11-30", "A", "UN_TOUR"), entreeAthlean("2026-12-02", "A", "BUILD"),
      entreeAthlean("2026-12-03", "B", "BUILD"), entreeAthlean("2026-12-03", "B", "FAST")];
    const s = semaineEnCours(log, ax, vendredi);
    const etat = s.jours.map((j) => (j.classique && j.athlean ? "2" : j.classique ? "c" : j.athlean ? "a" : "-")).join("");
    expect(etat).toBe("a-2a---");
    expect(s.nbJours).toBe(3);
  });
  it("le week-end compte", () => {
    const s = semaineEnCours([], [entreeAthlean("2026-12-06", "A", "UN_TOUR")], new Date(2026, 11, 6));
    expect(s.jours[6].athlean).toBe(true);
    expect(s.nbJours).toBe(1);
  });
});

describe("les huit dernières semaines", () => {
  it("compte les séances de chaque mode, la semaine courante en dernier", () => {
    const log = [cl("2026-11-23"), cl("2026-11-24"), cl("2026-12-01")];
    const ax = [entreeAthlean("2026-11-30", "A", "UN_TOUR"), entreeAthlean("2026-12-03", "B", "BUILD"),
      entreeAthlean("2026-12-03", "B", "FAST"), entreeAthlean("2026-10-01", "A", "BUILD")];
    const w = semainesPassees(log, ax, vendredi);
    expect(w).toHaveLength(8);
    expect(w[7]).toEqual({ label: "30/11", classique: 1, athlean: 3, current: true });
    expect(w[6]).toEqual({ label: "23/11", classique: 2, athlean: 0, current: false });
    expect(w[0].label).toBe("12/10");
    expect(w.reduce((s, x) => s + x.athlean, 0)).toBe(3);
  });
});

describe("le mode d'ouverture", () => {
  it("celui de la dernière séance enregistrée", () => {
    expect(modeAOuvrir([cl("2026-12-01")], [entreeAthlean("2026-12-03", "B", "BUILD")])).toBe("athleanX");
    expect(modeAOuvrir([cl("2026-12-04")], [entreeAthlean("2026-12-03", "B", "BUILD")])).toBe("classique");
  });
  it("à date égale Athlean X, sans rien au journal le défaut", () => {
    expect(modeAOuvrir([cl("2026-12-03")], [entreeAthlean("2026-12-03", "B", "BUILD")])).toBe("athleanX");
    expect(modeAOuvrir([], [])).toBe("classique");
    expect(modeAOuvrir(undefined, undefined, "athleanX")).toBe("athleanX");
  });
});
