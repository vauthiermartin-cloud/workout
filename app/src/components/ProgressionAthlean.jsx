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
   rangés par bloc comme la fiche, chacun avec sa courbe. On fait défiler.

   La courbe est le tour 1 : points pleins, reliés et chiffrés. Le tour 2,
   quand il a été fait, est un anneau sans ligne, plus large que le point :
   à égalité avec le tour 1 il l'entoure au lieu de disparaître dessous — la lecture
   d'endurance, en second (révision de Martin, voir
   `progressionAthlean.js`).

   Tracé à la main, en SVG, comme le reste de l'app. Sorti d'App pour être
   rendu en test. */

const L = 300, H = 64;

export function CourbeReps({ points }) {
  const g = geometrie(points, { largeur: L, hauteur: H });
  const t1 = g.filter((p) => p.y1 !== null);
  const etiquettes = t1.length <= 10;
  return (
    <div>
      <svg viewBox={`0 0 ${L} ${H}`} width="100%" role="img"
        aria-label={`Tour 1 par séance : ${t1.map((p) => p.tour1).join(", ")}`}
        style={{ display:"block", overflow:"visible" }}>
        <line x1="0" y1={H - 0.5} x2={L} y2={H - 0.5} stroke={C.line} strokeWidth="1" />
        {t1.length > 1 && (
          <polyline points={t1.map((p) => `${p.x},${p.y1}`).join(" ")} fill="none"
            stroke={C.rouge} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        )}
        {g.filter((p) => p.y2 !== null).map((p, i) => (
          <circle key={`t2-${i}`} cx={p.x} cy={p.y2} r="6.5" data-tour="2"
            fill="none" stroke={C.rouge} strokeWidth="1.5" opacity=".75" />
        ))}
        {t1.map((p, i) => (
          <g key={`t1-${i}`}>
            <circle cx={p.x} cy={p.y1} r="4" data-tour="1" fill={C.rouge} />
            {(etiquettes || i === t1.length - 1) && (
              <text x={p.x} y={p.y1 - 9} textAnchor="middle" fill={C.bone}
                style={{ fontFamily:MONO, fontSize:11 }}>{p.tour1}</text>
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
  const note = x.points.length > 0;
  return (
    <div style={{ padding:"12px 0 14px", borderBottom:`1px solid ${C.line}` }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline", gap:12, marginBottom: note ? 10 : 0 }}>
        <div style={{ minWidth:0 }}>
          <div style={{ fontFamily:DISPLAY, fontSize:19, lineHeight:1.2 }}>{x.nom}</div>
          <div style={{ fontFamily:MONO, fontSize:9.5, letterSpacing:".05em", color:C.ash, marginTop:2 }}>{x.sourceId}</div>
        </div>
        {note ? (
          <div style={{ textAlign:"right", whiteSpace:"nowrap" }}>
            {x.dernier !== null && <span style={{ fontFamily:DISPLAY, fontSize:26 }}>{x.dernier}</span>}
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
      {note && <CourbeReps points={x.points} />}
    </div>
  );
}

export function ProgressionAthlean({ entrees, initial = null }) {
  const [workout, setWorkout] = useState(initial || dernierWorkout(entrees || []) || "A");
  const p = progressionAthlean(entrees, workout);
  const bouton = (on) => ({ flex:1, padding:"12px 0", borderRadius:2, fontFamily:DISPLAY, fontSize:19,
    background: on ? C.rouge : "transparent", color: on ? C.ink : C.bone, border:`1px solid ${on ? C.rouge : C.line}` });
  const s = p.seances > 1 ? "s" : "";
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
          ? `${p.seances} séance${s} du workout ${workout}, aucune avec des reps notés. Le récap de fin de séance les remplit.`
          : `${p.seances} séance${s} du workout ${workout}, ${p.avecReps} avec des reps. La courbe suit le tour 1, frais et le même à chaque séance ; le tour 2 s'ajoute quand tu l'as fait.`}
      </p>
      {p.avecReps > 0 && (
        <React.Fragment>
          <div style={{ display:"flex", gap:14, fontFamily:MONO, fontSize:9, letterSpacing:".08em", color:C.ash, marginBottom:14 }}>
            <span><span style={{ display:"inline-block", width:8, height:8, borderRadius:"50%", background:C.rouge, marginRight:5 }} />TOUR 1</span>
            <span><span style={{ display:"inline-block", width:9, height:9, borderRadius:"50%", border:`1.5px solid ${C.rouge}`, opacity:.75, marginRight:5 }} />TOUR 2</span>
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
