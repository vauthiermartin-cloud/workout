import React, { useState } from "react";
import { C, DISPLAY, MONO } from "../lib/theme.js";
import { shortFr } from "../lib/dates.js";
import { progressionAthlean, geometrie } from "../lib/progressionAthlean.js";
import { dernierWorkout } from "../lib/journalAthlean.js";

/* La progression des reps d'Athlean X (F-23), dans l'onglet SUIVI.
   ================================================================

   Une section rouge au milieu d'un onglet vert : SUIVI reste l'univers du
   Classique, seule cette section prend la couleur d'Athlean X (Martin,
   2026-12-04). Un sélecteur A / B, puis les seize exercices du workout
   rangés par bloc comme la fiche, chacun avec sa courbe — tours
   additionnés. On fait défiler.

   Un point plein est une séance où l'exercice a eu deux passages notés, un
   point creux une séance à un seul : selon la suite choisie après le
   tour 1, la somme double ou non, et la courbe ne doit pas faire passer un
   fast track pour une régression.

   Tracé à la main, en SVG, comme le reste de l'app. Sorti d'App pour être
   rendu en test. */

const L = 300, H = 64;

export function CourbeReps({ points }) {
  const g = geometrie(points, { largeur: L, hauteur: H });
  const etiquettes = g.length <= 8;
  return (
    <div>
      <svg viewBox={`0 0 ${L} ${H}`} width="100%" role="img"
        aria-label={`Reps par séance : ${points.map((p) => p.total).join(", ")}`}
        style={{ display:"block", overflow:"visible" }}>
        <line x1="0" y1={H - 0.5} x2={L} y2={H - 0.5} stroke={C.line} strokeWidth="1" />
        {g.length > 1 && (
          <polyline points={g.map((p) => `${p.x},${p.y}`).join(" ")} fill="none"
            stroke={C.rouge} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        )}
        {g.map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r="4" data-passages={p.passages}
              fill={p.passages > 1 ? C.rouge : C.ink} stroke={C.rouge} strokeWidth="2" />
            {(etiquettes || i === g.length - 1) && (
              <text x={p.x} y={p.y - 9} textAnchor="middle" fill={C.bone}
                style={{ fontFamily:MONO, fontSize:11 }}>{p.total}</text>
            )}
          </g>
        ))}
      </svg>
      <div style={{ display:"flex", justifyContent: points.length > 1 ? "space-between" : "center",
        fontFamily:MONO, fontSize:9, letterSpacing:".08em", color:C.ash, marginTop:5 }}>
        <span>{shortFr(points[0].date)}</span>
        {points.length > 1 && <span>{shortFr(points[points.length - 1].date)}</span>}
      </div>
    </div>
  );
}

function Exercice({ x }) {
  const dernier = x.points[x.points.length - 1];
  return (
    <div style={{ padding:"12px 0 14px", borderBottom:`1px solid ${C.line}` }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline", gap:12, marginBottom: dernier ? 10 : 0 }}>
        <div style={{ minWidth:0 }}>
          <div style={{ fontFamily:DISPLAY, fontSize:19, lineHeight:1.2 }}>{x.nom}</div>
          <div style={{ fontFamily:MONO, fontSize:9.5, letterSpacing:".05em", color:C.ash, marginTop:2 }}>{x.sourceId}</div>
        </div>
        {dernier ? (
          <div style={{ textAlign:"right", whiteSpace:"nowrap" }}>
            <span style={{ fontFamily:DISPLAY, fontSize:26 }}>{dernier.total}</span>
            {x.ecart !== null && (
              <span style={{ fontFamily:MONO, fontSize:11, marginLeft:8, color: x.ecart > 0 ? C.rouge : C.ash }}>
                {x.ecart > 0 ? `+${x.ecart}` : x.ecart === 0 ? "=" : `−${-x.ecart}`}
              </span>
            )}
          </div>
        ) : (
          <span style={{ fontFamily:MONO, fontSize:10, color:C.ash, whiteSpace:"nowrap" }}>PAS ENCORE NOTÉ</span>
        )}
      </div>
      {dernier && <CourbeReps points={x.points} />}
    </div>
  );
}

export function ProgressionAthlean({ entrees, initial = null }) {
  const [workout, setWorkout] = useState(initial || dernierWorkout(entrees || []) || "A");
  const p = progressionAthlean(entrees, workout);
  const bouton = (on) => ({ flex:1, padding:"12px 0", borderRadius:2, fontFamily:DISPLAY, fontSize:19,
    background: on ? C.rouge : "transparent", color: on ? C.ink : C.bone, border:`1px solid ${on ? C.rouge : C.line}` });
  return (
    <div className="univers-athlean" style={{ marginBottom:32 }}>
      <div style={{ fontFamily:MONO, fontSize:10, letterSpacing:".14em", color:C.rouge, marginBottom:8 }}>ATHLEAN X · TES REPS</div>
      <div style={{ display:"flex", gap:6, marginBottom:10 }}>
        {["A", "B"].map((w) => (
          <button key={w} onClick={() => setWorkout(w)} aria-pressed={workout === w} style={bouton(workout === w)}>
            WORKOUT {w}
          </button>
        ))}
      </div>
      <p style={{ fontSize:12.5, color:C.ash, lineHeight:1.5, margin:"0 0 6px" }}>
        {p.seances === 0
          ? `Aucune séance du workout ${workout} pour l'instant.`
          : p.avecReps === 0
          ? `${p.seances} séance${p.seances > 1 ? "s" : ""} du workout ${workout}, aucune avec des reps notés. Le récap de fin de séance les remplit.`
          : `${p.seances} séance${p.seances > 1 ? "s" : ""} du workout ${workout}, ${p.avecReps} avec des reps. Un point par séance, tours additionnés.`}
      </p>
      {p.avecReps > 0 && (
        <React.Fragment>
          <div style={{ display:"flex", gap:14, fontFamily:MONO, fontSize:9, letterSpacing:".08em", color:C.ash, marginBottom:14 }}>
            <span><span style={{ display:"inline-block", width:8, height:8, borderRadius:"50%", background:C.rouge, marginRight:5 }} />DEUX PASSAGES</span>
            <span><span style={{ display:"inline-block", width:6, height:6, borderRadius:"50%", border:`2px solid ${C.rouge}`, marginRight:5 }} />UN PASSAGE</span>
          </div>
          {p.blocs.map((b) => (
            <div key={b.numero} style={{ marginTop:14 }}>
              <div style={{ fontFamily:MONO, fontSize:10, fontWeight:700, letterSpacing:".14em", color:C.ash }}>
                {b.numero} · {b.titre.fr.toUpperCase()}
              </div>
              {b.exercices.map((x) => <Exercice key={x.sourceId} x={x} />)}
            </div>
          ))}
        </React.Fragment>
      )}
    </div>
  );
}
