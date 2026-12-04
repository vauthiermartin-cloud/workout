/* La mise à jour de l'app installée : vérifier au retour au premier plan,
   recharger quand la nouvelle version a pris la main — jamais au milieu
   d'une séance. */

import { describe, it, expect, beforeEach } from "vitest";
import { installerMiseAJour, signalerOccupe, peutRecharger, _reinitialiser } from "../src/lib/miseAJour.js";
import { K_RUN, K_ATHLEAN_RUN } from "../src/lib/store.js";

const cible = () => {
  const l = {};
  return { on: (t, f) => ((l[t] = l[t] || []).push(f)), emit: (t) => (l[t] || []).forEach((f) => f()) };
};
const stockage = (init = {}) => {
  const m = { ...init };
  return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = v; }, removeItem: (k) => { delete m[k]; } };
};

function monter({ controleur = true, storage = stockage() } = {}) {
  const sw = cible(), doc = cible();
  const reg = { updates: 0, update() { this.updates++; return Promise.resolve(); } };
  let recharges = 0;
  const swApi = { controller: controleur ? {} : null, addEventListener: sw.on, register: () => Promise.resolve(reg) };
  const docApi = { visibilityState: "visible", addEventListener: doc.on };
  const pret = installerMiseAJour({ sw: swApi, doc: docApi, storage, recharger: () => { recharges++; } });
  return { sw, doc, docApi, reg, storage, pret, recharges: () => recharges };
}

beforeEach(() => _reinitialiser());

describe("la mise à jour de l'app", () => {
  it("vérifie à chaque retour au premier plan", async () => {
    const m = monter();
    await m.pret;
    m.doc.emit("visibilitychange");
    m.doc.emit("visibilitychange");
    expect(m.reg.updates).toBe(2);
    m.docApi.visibilityState = "hidden";
    m.doc.emit("visibilitychange");
    expect(m.reg.updates).toBe(2);
  });

  it("recharge quand la nouvelle version prend la main, au repos", async () => {
    const m = monter();
    await m.pret;
    m.sw.emit("controllerchange");
    expect(m.recharges()).toBe(1);
  });

  it("ne recharge pas à la toute première installation", async () => {
    const m = monter({ controleur: false });
    await m.pret;
    m.sw.emit("controllerchange");
    expect(m.recharges()).toBe(0);
    m.sw.emit("controllerchange");
    expect(m.recharges()).toBe(1);
  });

  it("attend la fin de ce qui est en cours, puis recharge une seule fois", async () => {
    const m = monter();
    await m.pret;
    signalerOccupe(true);
    m.sw.emit("controllerchange");
    m.doc.emit("visibilitychange");
    expect(m.recharges()).toBe(0);
    signalerOccupe(false);
    expect(m.recharges()).toBe(1);
    signalerOccupe(false);
    m.doc.emit("visibilitychange");
    expect(m.recharges()).toBe(1);
  });

  it("une séance en attente de reprise bloque aussi, jusqu'au retour suivant", async () => {
    const storage = stockage({ [K_ATHLEAN_RUN]: "{}" });
    const m = monter({ storage });
    await m.pret;
    m.sw.emit("controllerchange");
    expect(m.recharges()).toBe(0);
    storage.removeItem(K_ATHLEAN_RUN);
    m.doc.emit("visibilitychange");
    expect(m.recharges()).toBe(1);
  });

  it("peutRecharger : ni occupé, ni séance Classique ou Athlean en cours", () => {
    expect(peutRecharger(stockage(), false)).toBe(true);
    expect(peutRecharger(stockage(), true)).toBe(false);
    expect(peutRecharger(stockage({ [K_RUN]: "{}" }), false)).toBe(false);
    expect(peutRecharger(stockage({ [K_ATHLEAN_RUN]: "{}" }), false)).toBe(false);
    expect(peutRecharger({ getItem: () => { throw new Error("bloqué"); } }, false)).toBe(false);
  });
});
