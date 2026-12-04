import React from "react";
import { C, DISPLAY, MONO } from "../lib/theme.js";

/* La semaine à l'écran (F-25) : la rangée des sept jours et les barres des
   huit dernières semaines. Vert pour le Classique, rouge pour Athlean X —
   la couleur de chaque mode, comme le sélecteur. Partagé par SUIVI et
   l'accueil d'Athlean X ; sorti d'App pour être rendu en test. */

const fond = (j) => (j.classique && j.athlean ? `linear-gradient(90deg, ${C.lime} 50%, ${C.rouge} 50%)`
  : j.classique ? C.lime : j.athlean ? C.rouge : "transparent");

/* `aujourdhui` : le jour de la semaine (1 = lundi … 7 = dimanche), souligné
   tant qu'il est vide. */
export function RangeeSemaine({ jours, aujourdhui = null, marge = 32 }) {
  return (
    <div style={{ display:"flex", gap:5, marginBottom:marge }}>
      {jours.map((j) => {
        const fait = j.classique || j.athlean;
        const lui = j.key === aujourdhui;
        return (
          <div key={j.key} data-jour={j.key} data-mode={j.classique && j.athlean ? "deux" : j.classique ? "classique" : j.athlean ? "athlean" : "rien"}
            style={{ flex:1, height:38, display:"flex", alignItems:"center", justifyContent:"center",
              background:fond(j), border:`1px solid ${fait ? "transparent" : lui ? C.bone : C.line}`,
              color: fait ? C.ink : lui ? C.bone : C.ash, fontFamily:MONO, fontSize:11, fontWeight:700, borderRadius:2 }}>
            {j.lettre}
          </div>
        );
      })}
    </div>
  );
}

/* Les barres empilées : le Classique en bas, Athlean X au-dessus, le total
   en tête. Une semaine sans séance garde un trait. La semaine en cours se
   lit à son étiquette, en clair. */
export function BarresSemaines({ semaines }) {
  const max = Math.max(5, ...semaines.map((w) => w.classique + w.athlean));
  const h = (n) => (n / max) * 68;
  return (
    <React.Fragment>
      <div style={{ display:"flex", alignItems:"flex-end", gap:6, height:90, marginBottom:6 }}>
        {semaines.map((w, i) => {
          const n = w.classique + w.athlean;
          return (
            <div key={i} style={{ flex:1, height:"100%", display:"flex", flexDirection:"column", justifyContent:"flex-end", alignItems:"center" }}>
              <span style={{ fontFamily:MONO, fontSize:10, color: w.current ? C.bone : C.ash, marginBottom:4 }}>{n || ""}</span>
              {n === 0 ? (
                <div style={{ width:"100%", height:2, background:C.line, borderRadius:1 }} />
              ) : (
                <div style={{ width:"100%", display:"flex", flexDirection:"column", borderRadius:1, overflow:"hidden" }}>
                  {w.athlean > 0 && <div data-barre="athlean" style={{ height:Math.max(h(w.athlean), 3), background:C.rouge }} />}
                  {w.classique > 0 && <div data-barre="classique" style={{ height:Math.max(h(w.classique), 3), background:C.lime }} />}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div style={{ display:"flex", gap:6, marginBottom:10 }}>
        {semaines.map((w, i) => (
          <div key={i} style={{ flex:1, textAlign:"center", fontFamily:MONO, fontSize:8,
            color: w.current ? C.bone : C.ash, fontWeight: w.current ? 700 : 400 }}>{w.label}</div>
        ))}
      </div>
      <div style={{ display:"flex", gap:14, fontFamily:MONO, fontSize:9, letterSpacing:".08em", color:C.ash, marginBottom:32 }}>
        <span><span style={{ display:"inline-block", width:8, height:8, background:C.rouge, marginRight:5, borderRadius:1 }} />ATHLEAN X</span>
        <span><span style={{ display:"inline-block", width:8, height:8, background:C.lime, marginRight:5, borderRadius:1 }} />CLASSIQUE</span>
      </div>
    </React.Fragment>
  );
}

/* Un chiffre clé de SUIVI. */
export function Kpi({ valeur, libelle }) {
  return (
    <div>
      <div style={{ fontFamily:DISPLAY, fontSize:60, lineHeight:.85 }}>{valeur}</div>
      <div style={{ fontFamily:MONO, fontSize:10, letterSpacing:".12em", color:C.ash }}>{libelle}</div>
    </div>
  );
}
