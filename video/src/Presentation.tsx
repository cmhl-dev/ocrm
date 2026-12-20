/**
 * Vidéo de présentation d'OCRM — motion design, format 16:9 (1920×1080).
 *
 * Sept scènes : ouverture, outils épars qui se rassemblent, tableau de bord,
 * défilé des modules, équipe en direct, atouts, final. Les écrans sont de
 * vraies captures (`scripts/captures-bureau.mjs`) ; tout le reste est dessiné
 * ici, en vectoriel.
 *
 * Parti pris : aucune coupe franche. Les scènes se
 * recouvrent de `FONDU_PRESENTATION` images et chacune gère sa sortie.
 */
import React from "react";
import {
  AbsoluteFill,
  Audio,
  Easing,
  Img,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { loadFont as chargerInter } from "@remotion/google-fonts/Inter";
import { loadFont as chargerOutfit } from "@remotion/google-fonts/Outfit";

import {
  FONDU_PRESENTATION as FONDU,
  MODULES,
  PAS_MODULE,
  PRESENTATION as P,
  TOTAL_PRESENTATION,
} from "./theme";

const { fontFamily: TITRE } = chargerOutfit("normal", {
  weights: ["500", "600", "700", "800"],
  subsets: ["latin"],
});
const { fontFamily: TEXTE } = chargerInter("normal", {
  weights: ["400", "500", "600", "700"],
  subsets: ["latin"],
});

/** Couleurs de l'application, converties depuis ses jetons oklch. */
const K = {
  nuit: "#0b0a16",
  nuit2: "#15122b",
  violet: "#6d3df5",
  bleu: "#5a82f7",
  craie: "#f6f5fb",
  brume: "#aaa6c4",
  encre: "#1b1830",
  gris: "#6c6984",
  bord: "#e8e6f2",
  papier: "#ffffff",
  voile: "#f4f3fa",
  vert: "#2f9e77",
  terre: "#b9792f",
  rouge: "#d6455d",
  azur: "#2f86c9",
  rose: "#c9488f",
} as const;

const DEGRADE = `linear-gradient(135deg, ${K.violet}, ${K.bleu})`;
const ARCS = ["M10 8Q16 12.5 22 8", "M7 15Q16 21 25 15", "M4 22Q16 30 28 22"];

/* ── Outils de rythme ────────────────────────────────────────────────────── */

const BORNE = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
/** Départ vif, arrivée longue : le mouvement « se pose ». */
const DOUX = Easing.bezier(0.16, 1, 0.3, 1);

const rampe = (frame: number, debut: number, duree: number, easing = DOUX) =>
  interpolate(frame, [debut, debut + duree], [0, 1], { ...BORNE, easing });

function useRessort(
  retard = 0,
  config: { damping?: number; mass?: number; stiffness?: number } = {},
) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - retard, fps, config: { damping: 200, mass: 0.7, ...config } });
}

/** Sortie de scène : 0 → 1 sur les dernières images (0 si la scène ne sort pas). */
function useSortie(duree: number, marge = FONDU) {
  const frame = useCurrentFrame();
  if (marge <= 0) return 0;
  return interpolate(frame, [duree - marge, duree], [0, 1], {
    ...BORNE,
    easing: Easing.in(Easing.cubic),
  });
}

/** Applique la sortie : léger recul et fondu, plutôt qu'une disparition sèche. */
const Plan: React.FC<{ sortie: number; children: React.ReactNode }> = ({ sortie, children }) => (
  <AbsoluteFill style={{ opacity: 1 - sortie, transform: `scale(${1 + sortie * 0.04})` }}>
    {children}
  </AbsoluteFill>
);

/* ── Éléments communs ────────────────────────────────────────────────────── */

/** Fond continu sous toutes les scènes : deux halos qui dérivent, une trame. */
const Fond: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / TOTAL_PRESENTATION;
  const a = 22 + Math.sin(frame / 90) * 10 + t * 30;
  const b = 78 - Math.cos(frame / 110) * 9 - t * 26;
  return (
    <AbsoluteFill style={{ backgroundColor: K.nuit }}>
      <AbsoluteFill
        style={{
          background: `radial-gradient(900px circle at ${a}% ${24 + Math.sin(frame / 70) * 8}%, rgba(109,61,245,0.42), transparent 62%),
                       radial-gradient(1000px circle at ${b}% ${80 + Math.cos(frame / 85) * 7}%, rgba(90,130,247,0.30), transparent 60%),
                       linear-gradient(160deg, ${K.nuit}, ${K.nuit2})`,
        }}
      />
      <AbsoluteFill
        style={{
          backgroundImage: "radial-gradient(rgba(255,255,255,0.07) 1.4px, transparent 1.4px)",
          backgroundSize: "44px 44px",
          backgroundPosition: `${-frame * 0.25}px ${-frame * 0.12}px`,
          maskImage: "radial-gradient(ellipse at center, black 30%, transparent 78%)",
        }}
      />
    </AbsoluteFill>
  );
};

/** Texte qui se lève mot à mot depuis sa ligne. */
const Mots: React.FC<{
  texte: string;
  retard?: number;
  pas?: number;
  centre?: boolean;
  /** Mots (par leur rang) peints avec le dégradé de la marque. */
  accent?: number[];
  style?: React.CSSProperties;
}> = ({ texte, retard = 0, pas = 3, centre = false, accent = [], style }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        justifyContent: centre ? "center" : "flex-start",
        columnGap: "0.27em",
        ...style,
      }}
    >
      {texte.split(" ").map((mot, i) => {
        const p = spring({
          frame: frame - retard - i * pas,
          fps,
          config: { damping: 200, mass: 0.6 },
        });
        return (
          <span
            key={i}
            style={{ overflow: "hidden", padding: "0.08em 0 0.16em", margin: "-0.08em 0 -0.16em" }}
          >
            <span
              style={{
                display: "inline-block",
                transform: `translateY(${(1 - p) * 110}%)`,
                opacity: Math.min(1, p * 1.6),
                ...(accent.includes(i)
                  ? {
                      backgroundImage: "linear-gradient(120deg, #a78bfa, #7fa5ff)",
                      WebkitBackgroundClip: "text",
                      backgroundClip: "text",
                      color: "transparent",
                    }
                  : {}),
              }}
            >
              {mot}
            </span>
          </span>
        );
      })}
    </div>
  );
};

/** Le symbole dans sa tuile ; `trace` (0 → 1) dessine les trois arcs. */
const Tuile: React.FC<{ taille: number; trace?: number; style?: React.CSSProperties }> = ({
  taille,
  trace = 1,
  style,
}) => (
  <div
    style={{
      width: taille,
      height: taille,
      borderRadius: taille * 0.3,
      background: DEGRADE,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      boxShadow: `0 ${taille * 0.14}px ${taille * 0.5}px rgba(109,61,245,0.55)`,
      ...style,
    }}
  >
    <svg viewBox="0 0 32 32" width={taille * 0.56} height={taille * 0.56} fill="none">
      <g stroke="#fff" strokeWidth={2.6} strokeLinecap="round">
        {ARCS.map((d, i) => {
          const p = interpolate(trace, [i * 0.22, i * 0.22 + 0.56], [0, 1], BORNE);
          return <path key={d} d={d} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} />;
        })}
      </g>
    </svg>
  </div>
);

/** Icône au trait, sur une grille de 24. */
const Icone: React.FC<{ taille?: number; couleur?: string; children: React.ReactNode }> = ({
  taille = 28,
  couleur = "currentColor",
  children,
}) => (
  <svg
    width={taille}
    height={taille}
    viewBox="0 0 24 24"
    fill="none"
    stroke={couleur}
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {children}
  </svg>
);

const TRACES = {
  agenda: (
    <>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18" />
    </>
  ),
  notes: (
    <>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6M8 13h8M8 17h6" />
    </>
  ),
  tableur: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M3 9h18M3 15h18M9 3v18" />
    </>
  ),
  messagerie: <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />,
  banque: <path d="M3 22h18M6 18v-7M10 18v-7M14 18v-7M18 18v-7M12 2l8 5H4z" />,
  carnet: (
    <>
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
    </>
  ),
  robot: (
    <>
      <rect x="3" y="11" width="18" height="10" rx="2" />
      <circle cx="12" cy="5" r="2" />
      <path d="M12 7v4M8 16h.01M16 16h.01" />
    </>
  ),
  serveur: (
    <>
      <rect x="2" y="2" width="20" height="8" rx="2" />
      <rect x="2" y="14" width="20" height="8" rx="2" />
      <path d="M6 6h.01M6 18h.01" />
    </>
  ),
  donnees: (
    <>
      <ellipse cx="12" cy="5" rx="9" ry="3" />
      <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
      <path d="M3 12c0 1.66 4 3 9 3s9-1.34 9-3" />
    </>
  ),
  coche: <path d="M20 6 9 17l-5-5" />,
  plus: <path d="M12 5v14M5 12h14" />,
} as const;

/** Fenêtre d'application : barre de titre, puis une vraie capture qui défile. */
const Fenetre: React.FC<{
  fichier: string;
  titre: string;
  largeur: number;
  hauteur: number;
  /** Décalage vertical de la capture, en pixels affichés. */
  defilement: number;
}> = ({ fichier, titre, largeur, hauteur, defilement }) => (
  <div
    style={{
      width: largeur,
      borderRadius: 22,
      overflow: "hidden",
      backgroundColor: K.papier,
      boxShadow: "0 50px 120px rgba(4,2,20,0.65), 0 0 0 1px rgba(255,255,255,0.14)",
    }}
  >
    <div
      style={{
        height: 46,
        display: "flex",
        alignItems: "center",
        gap: 9,
        padding: "0 18px",
        backgroundColor: "#eceaf5",
        borderBottom: `1px solid ${K.bord}`,
      }}
    >
      {["#f26b6b", "#f2bd4b", "#5ecb7c"].map((c) => (
        <span key={c} style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: c }} />
      ))}
      <span
        style={{
          marginLeft: 14,
          padding: "5px 16px",
          borderRadius: 999,
          backgroundColor: "rgba(255,255,255,0.85)",
          fontFamily: TEXTE,
          fontSize: 15,
          fontWeight: 500,
          color: K.gris,
        }}
      >
        OCRM — {titre}
      </span>
    </div>
    <div style={{ height: hauteur, overflow: "hidden" }}>
      <Img
        src={staticFile(fichier)}
        style={{ width: largeur, display: "block", transform: `translateY(${-defilement}px)` }}
      />
    </div>
  </div>
);

/** Étiquette en pilule, sur fond sombre. */
const Pastille: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({
  children,
  style,
}) => (
  <span
    style={{
      display: "inline-flex",
      alignItems: "center",
      gap: 10,
      padding: "11px 20px",
      borderRadius: 999,
      backgroundColor: "rgba(255,255,255,0.09)",
      border: "1px solid rgba(255,255,255,0.16)",
      fontFamily: TEXTE,
      fontSize: 22,
      fontWeight: 600,
      color: K.craie,
      ...style,
    }}
  >
    {children}
  </span>
);

const Surtitre: React.FC<{ children: React.ReactNode; retard?: number }> = ({
  children,
  retard = 0,
}) => {
  const p = useRessort(retard);
  return (
    <div
      style={{
        fontFamily: TEXTE,
        fontSize: 21,
        fontWeight: 700,
        letterSpacing: "0.16em",
        textTransform: "uppercase",
        color: "#a78bfa",
        opacity: p,
        transform: `translateY(${(1 - p) * 14}px)`,
      }}
    >
      {children}
    </div>
  );
};

const STYLE_TITRE: React.CSSProperties = {
  fontFamily: TITRE,
  fontWeight: 700,
  letterSpacing: "-0.035em",
  lineHeight: 1.04,
  color: K.craie,
};

const STYLE_PHRASE: React.CSSProperties = {
  fontFamily: TEXTE,
  fontWeight: 400,
  lineHeight: 1.4,
  color: K.brume,
};

/* ── 1. Ouverture ────────────────────────────────────────────────────────── */

const Ouverture: React.FC = () => {
  const frame = useCurrentFrame();
  const sortie = useSortie(P.ouverture.duration);
  const tuile = useRessort(6, { damping: 13, mass: 0.9 });
  const trace = rampe(frame, 16, 34, Easing.inOut(Easing.cubic));
  const onde = rampe(frame, 14, 50, Easing.out(Easing.cubic));
  const nom = useRessort(34);

  return (
    <Plan sortie={sortie}>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 34 }}>
          <div style={{ position: "relative" }}>
            <div
              style={{
                position: "absolute",
                inset: -40,
                borderRadius: "50%",
                border: "2px solid rgba(167,139,250,0.8)",
                opacity: (1 - onde) * 0.9,
                transform: `scale(${1 + onde * 1.5})`,
              }}
            />
            <Tuile
              taille={170}
              trace={trace}
              style={{ transform: `scale(${tuile}) rotate(${(1 - tuile) * -24}deg)` }}
            />
          </div>
          <div style={{ overflow: "hidden", padding: "0 6px" }}>
            <div
              style={{
                ...STYLE_TITRE,
                fontSize: 176,
                fontWeight: 800,
                letterSpacing: "-0.045em",
                transform: `translateX(${(1 - nom) * -260}px)`,
                opacity: nom,
              }}
            >
              OCRM
            </div>
          </div>
        </div>
        <Mots
          texte="Voyez clair dans votre activité."
          retard={54}
          pas={4}
          centre
          accent={[1]}
          style={{ ...STYLE_TITRE, fontSize: 62, fontWeight: 600, marginTop: 46 }}
        />
      </AbsoluteFill>
    </Plan>
  );
};

/* ── 2. Les outils épars se rassemblent ──────────────────────────────────── */

const EPARS = [
  { nom: "Agenda", trace: TRACES.agenda, x: -690, y: -70, angle: -9, teinte: K.violet },
  { nom: "Notes", trace: TRACES.notes, x: -330, y: 190, angle: 7, teinte: K.terre },
  { nom: "Tableur", trace: TRACES.tableur, x: -20, y: -20, angle: -4, teinte: K.vert },
  { nom: "Messagerie", trace: TRACES.messagerie, x: 330, y: 210, angle: -7, teinte: K.azur },
  { nom: "Banque", trace: TRACES.banque, x: 680, y: -50, angle: 8, teinte: K.rose },
  { nom: "Carnet", trace: TRACES.carnet, x: 40, y: 330, angle: 5, teinte: K.rouge },
] as const;

const Dispersion: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const sortie = useSortie(P.dispersion.duration);
  /** 0 → 1 : les cartes convergent vers le centre. */
  const fusion = rampe(frame, 96, 34, Easing.inOut(Easing.cubic));
  const tuile = spring({ frame: frame - 122, fps, config: { damping: 12, mass: 0.8 } });
  const onde = rampe(frame, 124, 40, Easing.out(Easing.cubic));
  const avant = 1 - rampe(frame, 92, 14);
  const centreY = 110;

  return (
    <Plan sortie={sortie}>
      <AbsoluteFill>
        {/* Deux titres au même endroit : le second remplace le premier. */}
        <div style={{ position: "absolute", top: 118, width: "100%", opacity: avant }}>
          <Mots
            texte="Votre activité est éparpillée."
            retard={8}
            centre
            style={{ ...STYLE_TITRE, fontSize: 92 }}
          />
          <Mots
            texte="Six outils pour une seule journée de travail."
            retard={24}
            pas={2}
            centre
            style={{ ...STYLE_PHRASE, fontSize: 34, marginTop: 22 }}
          />
        </div>
        <Sequence from={124} layout="none">
          <div style={{ position: "absolute", top: 118, width: "100%" }}>
            <Mots
              texte="OCRM la rassemble."
              centre
              accent={[0]}
              style={{ ...STYLE_TITRE, fontSize: 92 }}
            />
            <Mots
              texte="Agenda, contacts, tâches, projets et finances au même endroit."
              retard={12}
              pas={2}
              centre
              style={{ ...STYLE_PHRASE, fontSize: 34, marginTop: 22 }}
            />
          </div>
        </Sequence>

        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
          {EPARS.map((c, i) => {
            const entree = spring({
              frame: frame - 10 - i * 5,
              fps,
              config: { damping: 14, mass: 0.8 },
            });
            const flotte = Math.sin(frame / 22 + i * 1.7) * 14 * (1 - fusion);
            const derive = Math.cos(frame / 31 + i) * 10 * (1 - fusion);
            return (
              <div
                key={c.nom}
                style={{
                  position: "absolute",
                  width: 290,
                  padding: "20px 22px",
                  borderRadius: 26,
                  backgroundColor: K.papier,
                  boxShadow: "0 26px 60px rgba(4,2,20,0.5)",
                  display: "flex",
                  alignItems: "center",
                  gap: 16,
                  opacity: entree * (1 - rampe(frame, 112, 16)),
                  transform: `translate(${c.x * (1 - fusion) + derive}px, ${
                    c.y * (1 - fusion) + centreY * fusion + centreY * (1 - fusion) + flotte
                  }px) rotate(${(c.angle + Math.sin(frame / 40 + i) * 2) * (1 - fusion)}deg) scale(${
                    entree * (1 - fusion * 0.72)
                  })`,
                }}
              >
                <span
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 17,
                    backgroundColor: `${c.teinte}1f`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  <Icone taille={30} couleur={c.teinte}>
                    {c.trace}
                  </Icone>
                </span>
                <div style={{ flex: 1 }}>
                  <div style={{ fontFamily: TITRE, fontSize: 27, fontWeight: 600, color: K.encre }}>
                    {c.nom}
                  </div>
                  <div
                    style={{
                      marginTop: 9,
                      height: 8,
                      width: "78%",
                      borderRadius: 4,
                      backgroundColor: K.bord,
                    }}
                  />
                </div>
              </div>
            );
          })}

          <div style={{ position: "absolute", transform: `translateY(${centreY}px)` }}>
            <div
              style={{
                position: "absolute",
                inset: -40,
                borderRadius: "50%",
                border: "3px solid rgba(167,139,250,0.85)",
                opacity: (1 - onde) * (frame >= 124 ? 1 : 0),
                transform: `scale(${1 + onde * 2.4})`,
              }}
            />
            <Tuile taille={210} style={{ transform: `scale(${tuile})` }} />
          </div>
        </AbsoluteFill>
      </AbsoluteFill>
    </Plan>
  );
};

/* ── 3. Tableau de bord ──────────────────────────────────────────────────── */

const REPERES = [
  { texte: "Prochain rendez-vous", x: -70, y: 96, retard: 62 },
  { texte: "Tâches du jour", x: 760, y: -26, retard: 76 },
  { texte: "Trésorerie du mois", x: 900, y: 610, retard: 122 },
] as const;

const Tableau: React.FC = () => {
  const frame = useCurrentFrame();
  const sortie = useSortie(P.tableau.duration);
  const fenetre = useRessort(10, { damping: 26, mass: 1 });
  // La capture descend une fois posée : la page a plus à montrer que l'écran.
  const defilement = rampe(frame, 84, 96, Easing.inOut(Easing.cubic)) * 400;

  return (
    <Plan sortie={sortie}>
      <AbsoluteFill>
        <div style={{ position: "absolute", left: 110, top: 300, width: 560 }}>
          <Surtitre retard={6}>Tableau de bord</Surtitre>
          <Mots
            texte="Votre journée en un écran."
            retard={12}
            pas={4}
            accent={[1]}
            style={{ ...STYLE_TITRE, fontSize: 88, marginTop: 22 }}
          />
          <Mots
            texte="Rendez-vous, tâches prioritaires et trésorerie : tout ce qui compte aujourd'hui, dès l'ouverture."
            retard={32}
            pas={1}
            style={{ ...STYLE_PHRASE, fontSize: 30, marginTop: 30 }}
          />
        </div>

        <div style={{ position: "absolute", left: 740, top: 150, perspective: 2400 }}>
          <div
            style={{
              opacity: Math.min(1, fenetre * 1.4),
              transform: `translateY(${(1 - fenetre) * 220}px) rotateY(${-22 + fenetre * 15 + frame * 0.012}deg) rotateX(${
                (1 - fenetre) * 16 + 3
              }deg) scale(${0.86 + fenetre * 0.14})`,
              transformOrigin: "left center",
            }}
          >
            <Fenetre
              fichier="app-bureau-tableau-de-bord.png"
              titre="Tableau de bord"
              largeur={1100}
              hauteur={690}
              defilement={defilement}
            />
            {REPERES.map((r) => (
              <Repere key={r.texte} {...r} />
            ))}
          </div>
        </div>
      </AbsoluteFill>
    </Plan>
  );
};

const Repere: React.FC<{ texte: string; x: number; y: number; retard: number }> = ({
  texte,
  x,
  y,
  retard,
}) => {
  const p = useRessort(retard, { damping: 13, mass: 0.7 });
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "13px 22px",
        borderRadius: 999,
        background: DEGRADE,
        boxShadow: "0 16px 36px rgba(60,30,160,0.55)",
        fontFamily: TEXTE,
        fontSize: 22,
        fontWeight: 700,
        color: "#fff",
        opacity: Math.min(1, p * 1.5),
        transform: `scale(${p}) translateZ(60px)`,
      }}
    >
      <span style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: "#fff" }} />
      {texte}
    </div>
  );
};

/* ── 4. Défilé des modules ───────────────────────────────────────────────── */

const Module: React.FC<{ module: (typeof MODULES)[number]; rang: number }> = ({ module, rang }) => {
  const frame = useCurrentFrame();
  const duree = PAS_MODULE + FONDU;
  const sortie = useSortie(duree);
  const fenetre = useRessort(4, { damping: 24, mass: 0.9 });
  // La fenêtre alterne de côté : l'œil ne s'installe pas.
  const aDroite = rang % 2 === 0;
  const sens = aDroite ? 1 : -1;
  const defilement = rampe(frame, 30, 80, Easing.inOut(Easing.cubic)) * module.defilement;

  return (
    <AbsoluteFill style={{ opacity: 1 - sortie }}>
      <div
        style={{
          position: "absolute",
          left: aDroite ? 110 : 1250,
          top: 270,
          width: 560,
          transform: `translateX(${sortie * -sens * 60}px)`,
        }}
      >
        <div
          style={{
            fontFamily: TITRE,
            fontSize: 150,
            fontWeight: 800,
            lineHeight: 1,
            letterSpacing: "-0.05em",
            color: "rgba(255,255,255,0.07)",
            position: "absolute",
            top: -112,
            left: -8,
          }}
        >
          0{rang + 1}
        </div>
        <Surtitre retard={4}>{module.nom}</Surtitre>
        <Mots
          texte={module.titre}
          retard={8}
          pas={3}
          style={{ ...STYLE_TITRE, fontSize: 74, marginTop: 20 }}
        />
        <Mots
          texte={module.phrase}
          retard={22}
          pas={1}
          style={{ ...STYLE_PHRASE, fontSize: 29, marginTop: 26 }}
        />
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 34 }}>
          {module.puces.map((puce, i) => (
            <Puce key={puce} retard={40 + i * 7}>
              {puce}
            </Puce>
          ))}
        </div>
      </div>

      <div style={{ position: "absolute", left: aDroite ? 760 : 80, top: 178, perspective: 2400 }}>
        <div
          style={{
            opacity: Math.min(1, fenetre * 1.5),
            transform: `translateX(${(1 - fenetre) * sens * 200 + sortie * sens * 80}px) rotateY(${
              -sens * (7 + (1 - fenetre) * 18) + sens * frame * 0.014
            }deg) rotateX(3deg) scale(${0.92 + fenetre * 0.08 + frame * 0.00016})`,
            transformOrigin: aDroite ? "left center" : "right center",
          }}
        >
          <Fenetre
            fichier={module.fichier}
            titre={module.nom}
            largeur={1080}
            hauteur={650}
            defilement={defilement}
          />
        </div>
      </div>
    </AbsoluteFill>
  );
};

const Puce: React.FC<{ retard: number; children: React.ReactNode }> = ({ retard, children }) => {
  const p = useRessort(retard, { damping: 14, mass: 0.6 });
  return (
    <Pastille style={{ opacity: Math.min(1, p * 1.5), transform: `scale(${0.8 + p * 0.2})` }}>
      <Icone taille={20} couleur="#a78bfa">
        {TRACES.coche}
      </Icone>
      {children}
    </Pastille>
  );
};

const LARGEUR_ONGLET = 214;

const Modules: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const sortie = useSortie(P.modules.duration);
  const barre = useRessort(6);
  // Le curseur glisse d'un onglet au suivant, en ressort, à chaque module.
  const position = MODULES.reduce(
    (x, _m, i) =>
      i === 0
        ? x
        : x + spring({ frame: frame - i * PAS_MODULE, fps, config: { damping: 18, mass: 0.6 } }),
    0,
  );

  return (
    <Plan sortie={sortie}>
      {MODULES.map((module, i) => (
        <Sequence key={module.nom} from={i * PAS_MODULE} durationInFrames={PAS_MODULE + FONDU}>
          <Module module={module} rang={i} />
        </Sequence>
      ))}

      <div
        style={{
          position: "absolute",
          bottom: 62,
          left: "50%",
          width: LARGEUR_ONGLET * MODULES.length,
          marginLeft: (-LARGEUR_ONGLET * MODULES.length) / 2,
          padding: 7,
          boxSizing: "content-box",
          borderRadius: 999,
          backgroundColor: "rgba(255,255,255,0.07)",
          border: "1px solid rgba(255,255,255,0.12)",
          display: "flex",
          opacity: barre,
          transform: `translateX(-7px) translateY(${(1 - barre) * 40}px)`,
        }}
      >
        <div
          style={{
            position: "absolute",
            top: 7,
            left: 7,
            width: LARGEUR_ONGLET,
            height: 52,
            borderRadius: 999,
            background: DEGRADE,
            boxShadow: "0 10px 30px rgba(109,61,245,0.6)",
            transform: `translateX(${position * LARGEUR_ONGLET}px)`,
          }}
        />
        {MODULES.map((m, i) => (
          <div
            key={m.nom}
            style={{
              position: "relative",
              width: LARGEUR_ONGLET,
              height: 52,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontFamily: TEXTE,
              fontSize: 21,
              fontWeight: 600,
              color: Math.abs(position - i) < 0.5 ? "#fff" : K.brume,
            }}
          >
            {m.nom}
          </div>
        ))}
      </div>
    </Plan>
  );
};

/* ── 5. L'équipe, en direct ──────────────────────────────────────────────── */

const TACHES = [
  { titre: "Relancer la facture 2026-041", priorite: "Haute", teinte: K.rouge },
  { titre: "Préparer les planches", priorite: "Moyenne", teinte: K.terre },
  { titre: "Mettre à jour le portfolio", priorite: "Basse", teinte: K.gris },
] as const;

const NOUVELLE = "Envoyer le devis signé";

/** Images clés de la scène : création chez Alice, arrivée chez Bruno, coche. */
const T_CLIC = 62;
const T_CREE = 70;
const T_RECU = 84;
const T_COCHE = 138;
const T_COCHE_RECU = 150;

const Ligne: React.FC<{
  titre: string;
  priorite: string;
  teinte: string;
  faite?: number;
  eclat?: number;
  badge?: number;
}> = ({ titre, priorite, teinte, faite = 0, eclat = 0, badge = 0 }) => (
  <div
    style={{
      display: "flex",
      alignItems: "center",
      gap: 16,
      height: 76,
      padding: "0 20px",
      borderRadius: 20,
      backgroundColor: K.papier,
      boxShadow: `0 6px 18px rgba(27,24,48,0.07), 0 0 0 ${eclat * 4}px rgba(109,61,245,${eclat * 0.45})`,
    }}
  >
    <span
      style={{
        width: 28,
        height: 28,
        borderRadius: 14,
        border: `2.5px solid ${faite > 0.5 ? K.vert : "#c9c6da"}`,
        backgroundColor: faite > 0.5 ? K.vert : "transparent",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
        transform: `scale(${1 + Math.sin(faite * Math.PI) * 0.35})`,
      }}
    >
      {faite > 0.5 && (
        <Icone taille={17} couleur="#fff">
          {TRACES.coche}
        </Icone>
      )}
    </span>
    <span
      style={{
        flex: 1,
        fontFamily: TEXTE,
        fontSize: 23,
        fontWeight: 600,
        color: K.encre,
        opacity: 1 - faite * 0.5,
        textDecoration: faite > 0.5 ? "line-through" : "none",
        whiteSpace: "nowrap",
        overflow: "hidden",
      }}
    >
      {titre}
    </span>
    {badge > 0 && (
      <span
        style={{
          padding: "5px 12px",
          borderRadius: 999,
          background: DEGRADE,
          fontFamily: TEXTE,
          fontSize: 16,
          fontWeight: 700,
          color: "#fff",
          opacity: badge,
          transform: `scale(${0.6 + badge * 0.4})`,
        }}
      >
        à l'instant
      </span>
    )}
    <span
      style={{
        padding: "5px 13px",
        borderRadius: 999,
        backgroundColor: `${teinte}1c`,
        fontFamily: TEXTE,
        fontSize: 17,
        fontWeight: 700,
        color: teinte,
      }}
    >
      {priorite}
    </span>
  </div>
);

const Poste: React.FC<{
  prenom: string;
  initiales: string;
  teinte: string;
  /** Image où la nouvelle tâche apparaît sur ce poste. */
  arrivee: number;
  /** Image où elle est cochée sur ce poste. */
  coche: number;
  /** Ce poste reçoit la tâche (éclat et badge) au lieu de la créer. */
  recoit: boolean;
  bouton?: number;
}> = ({ prenom, initiales, teinte, arrivee, coche, recoit, bouton = 0 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({ frame: frame - arrivee, fps, config: { damping: 15, mass: 0.7 } });
  const faite = rampe(frame, coche, 10, Easing.out(Easing.cubic));
  const eclat = recoit
    ? interpolate(frame, [arrivee, arrivee + 8, arrivee + 44], [0, 1, 0], BORNE)
    : 0;
  const badge = recoit
    ? interpolate(
        frame,
        [arrivee + 4, arrivee + 12, arrivee + 60, arrivee + 72],
        [0, 1, 1, 0],
        BORNE,
      )
    : 0;

  return (
    <div
      style={{
        width: 660,
        borderRadius: 30,
        padding: 26,
        backgroundColor: K.voile,
        boxShadow: "0 40px 100px rgba(4,2,20,0.6), 0 0 0 1px rgba(255,255,255,0.14)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 22 }}>
        <span
          style={{
            width: 50,
            height: 50,
            borderRadius: 25,
            backgroundColor: teinte,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontFamily: TITRE,
            fontSize: 21,
            fontWeight: 700,
            color: "#fff",
          }}
        >
          {initiales}
        </span>
        <div style={{ flex: 1 }}>
          <div style={{ fontFamily: TITRE, fontSize: 26, fontWeight: 700, color: K.encre }}>
            {prenom}
          </div>
          <div style={{ fontFamily: TEXTE, fontSize: 17, color: K.gris }}>
            Équipe Studio · Tâches
          </div>
        </div>
        <span
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            padding: "10px 18px",
            borderRadius: 999,
            background: DEGRADE,
            fontFamily: TEXTE,
            fontSize: 18,
            fontWeight: 700,
            color: "#fff",
            opacity: recoit ? 0.35 : 1,
            transform: `scale(${1 - Math.sin(bouton * Math.PI) * 0.1})`,
          }}
        >
          <Icone taille={18} couleur="#fff">
            {TRACES.plus}
          </Icone>
          Nouvelle tâche
        </span>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {/* La hauteur s'ouvre avec la carte : les autres lignes glissent vers le bas. */}
        <div style={{ height: p * 76, marginBottom: (p - 1) * 12, opacity: Math.min(1, p * 1.4) }}>
          <div style={{ transform: `scale(${p})`, transformOrigin: "top center" }}>
            <Ligne
              titre={NOUVELLE}
              priorite="Haute"
              teinte={K.rouge}
              faite={faite}
              eclat={eclat}
              badge={badge}
            />
          </div>
        </div>
        {TACHES.map((t) => (
          <Ligne key={t.titre} {...t} />
        ))}
      </div>
    </div>
  );
};

const Direct: React.FC = () => {
  const frame = useCurrentFrame();
  const sortie = useSortie(P.direct.duration);
  const gauche = useRessort(14, { damping: 22 });
  const droite = useRessort(22, { damping: 22 });
  const bouton = rampe(frame, T_CLIC, 10, Easing.linear);

  /** Un signal file d'un poste à l'autre : aller pour la création, retour pour la coche. */
  const aller = rampe(frame, T_CREE + 2, T_RECU - T_CREE - 2, Easing.inOut(Easing.quad));
  const retour = rampe(frame, T_COCHE + 2, T_COCHE_RECU - T_COCHE - 2, Easing.inOut(Easing.quad));
  const signal = (p: number, inverse: boolean) => {
    const visible = p > 0 && p < 1;
    const x = inverse ? 1 - p : p;
    return (
      <span
        style={{
          position: "absolute",
          top: -9,
          left: `calc(${x * 100}% - 11px)`,
          width: 22,
          height: 22,
          borderRadius: 11,
          background: "#fff",
          boxShadow: "0 0 26px 8px rgba(167,139,250,0.95)",
          opacity: visible ? 1 : 0,
        }}
      />
    );
  };

  // Le curseur d'Alice vient cliquer « Nouvelle tâche », puis se retire.
  const curseur = rampe(frame, 34, 26, Easing.inOut(Easing.cubic));
  const retrait = rampe(frame, 74, 30, Easing.inOut(Easing.cubic));
  const roles = ["Propriétaire", "Membre", "Lecteur"];

  return (
    <Plan sortie={sortie}>
      <AbsoluteFill>
        <div style={{ position: "absolute", top: 100, width: "100%" }}>
          <Mots
            texte="En équipe, en temps réel."
            retard={4}
            pas={4}
            centre
            accent={[3, 4]}
            style={{ ...STYLE_TITRE, fontSize: 88 }}
          />
          <Mots
            texte="Chaque changement apparaît chez vos collègues, sans recharger."
            retard={20}
            pas={1}
            centre
            style={{ ...STYLE_PHRASE, fontSize: 31, marginTop: 20 }}
          />
        </div>

        <div
          style={{
            position: "absolute",
            top: 356,
            left: 190,
            opacity: gauche,
            transform: `translateX(${(1 - gauche) * -120}px)`,
          }}
        >
          <Poste
            prenom="Alice"
            initiales="AL"
            teinte={K.violet}
            arrivee={T_CREE}
            coche={T_COCHE_RECU}
            recoit={false}
            bouton={bouton}
          />
          <svg
            width={34}
            height={34}
            viewBox="0 0 24 24"
            style={{
              position: "absolute",
              left: 330 + curseur * 215 - retrait * 150,
              top: 250 - curseur * 208 + retrait * 220,
              opacity: Math.min(1, curseur * 3) * (1 - rampe(frame, 96, 12)),
              filter: "drop-shadow(0 4px 6px rgba(0,0,0,0.35))",
            }}
          >
            <path
              d="M4 2l16 9-7 2-3 7z"
              fill={K.encre}
              stroke="#fff"
              strokeWidth={1.6}
              strokeLinejoin="round"
            />
          </svg>
        </div>

        <div
          style={{
            position: "absolute",
            top: 356,
            left: 1070,
            opacity: droite,
            transform: `translateX(${(1 - droite) * 120}px)`,
          }}
        >
          <Poste
            prenom="Bruno"
            initiales="BR"
            teinte={K.azur}
            arrivee={T_RECU}
            coche={T_COCHE}
            recoit
          />
        </div>

        {/* Le lien entre les deux postes, et le signal qui le parcourt. */}
        <div
          style={{
            position: "absolute",
            top: 554,
            left: 860,
            width: 200,
            height: 4,
            borderRadius: 2,
            background:
              "linear-gradient(90deg, rgba(167,139,250,0.15), rgba(167,139,250,0.7), rgba(167,139,250,0.15))",
            opacity: droite,
          }}
        >
          {signal(aller, false)}
          {signal(retour, true)}
        </div>

        <div
          style={{
            position: "absolute",
            bottom: 92,
            width: "100%",
            display: "flex",
            justifyContent: "center",
            gap: 14,
          }}
        >
          {roles.map((r, i) => (
            <RolePastille key={r} retard={168 + i * 7}>
              {r}
            </RolePastille>
          ))}
        </div>
      </AbsoluteFill>
    </Plan>
  );
};

const RolePastille: React.FC<{ retard: number; children: React.ReactNode }> = ({
  retard,
  children,
}) => {
  const p = useRessort(retard, { damping: 14, mass: 0.6 });
  return (
    <Pastille style={{ opacity: Math.min(1, p * 1.5), transform: `translateY(${(1 - p) * 24}px)` }}>
      {children}
    </Pastille>
  );
};

/* ── 6. Atouts ───────────────────────────────────────────────────────────── */

const ATOUTS = [
  {
    trace: TRACES.robot,
    titre: "Ouvert aux agents IA",
    texte: "Votre assistant consulte et met à jour le CRM à votre place.",
  },
  {
    trace: TRACES.serveur,
    titre: "Auto-hébergeable",
    texte: "Sur votre machine, un serveur ou avec Docker.",
  },
  {
    trace: TRACES.donnees,
    titre: "Vos données, chez vous",
    texte: "Un seul fichier à sauvegarder, un export complet en un clic.",
  },
] as const;

const Atouts: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const sortie = useSortie(P.atouts.duration);

  return (
    <Plan sortie={sortie}>
      <AbsoluteFill>
        <div style={{ position: "absolute", top: 218, width: "100%" }}>
          <Mots
            texte="Simple à adopter. Fait pour durer."
            retard={4}
            pas={4}
            centre
            accent={[3, 4, 5]}
            style={{ ...STYLE_TITRE, fontSize: 88 }}
          />
        </div>
        <div
          style={{
            position: "absolute",
            top: 470,
            width: "100%",
            display: "flex",
            justifyContent: "center",
            gap: 36,
          }}
        >
          {ATOUTS.map((a, i) => {
            const p = spring({
              frame: frame - 26 - i * 9,
              fps,
              config: { damping: 15, mass: 0.8 },
            });
            return (
              <div
                key={a.titre}
                style={{
                  width: 500,
                  padding: "40px 38px 44px",
                  borderRadius: 34,
                  backgroundColor: "rgba(255,255,255,0.07)",
                  border: "1px solid rgba(255,255,255,0.15)",
                  opacity: Math.min(1, p * 1.4),
                  transform: `translateY(${(1 - p) * 90}px) scale(${0.92 + p * 0.08})`,
                }}
              >
                <span
                  style={{
                    width: 84,
                    height: 84,
                    borderRadius: 26,
                    background: DEGRADE,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    boxShadow: "0 16px 40px rgba(109,61,245,0.5)",
                  }}
                >
                  <Icone taille={42} couleur="#fff">
                    {a.trace}
                  </Icone>
                </span>
                <div style={{ ...STYLE_TITRE, fontSize: 42, marginTop: 30 }}>{a.titre}</div>
                <div style={{ ...STYLE_PHRASE, fontSize: 27, marginTop: 14 }}>{a.texte}</div>
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
    </Plan>
  );
};

/* ── 7. Final ────────────────────────────────────────────────────────────── */

const Final: React.FC = () => {
  const frame = useCurrentFrame();
  const tuile = useRessort(6, { damping: 13, mass: 0.9 });
  const trace = rampe(frame, 12, 30, Easing.inOut(Easing.cubic));
  const nom = useRessort(22);
  const appel = useRessort(74, { damping: 14, mass: 0.7 });
  const halo = 0.5 + Math.sin(frame / 14) * 0.5;

  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
        <Tuile taille={136} trace={trace} style={{ transform: `scale(${tuile})` }} />
        <div
          style={{
            ...STYLE_TITRE,
            fontSize: 140,
            fontWeight: 800,
            letterSpacing: "-0.045em",
            opacity: nom,
            transform: `translateX(${(1 - nom) * -60}px)`,
          }}
        >
          OCRM
        </div>
      </div>
      <Mots
        texte="Voyez clair dans votre activité."
        retard={36}
        pas={4}
        centre
        accent={[1]}
        style={{ ...STYLE_TITRE, fontSize: 68, fontWeight: 600, marginTop: 44 }}
      />
      <Mots
        texte="Agenda · Contacts · Tâches · Projets · Finances"
        retard={54}
        pas={2}
        centre
        style={{ ...STYLE_PHRASE, fontSize: 30, marginTop: 24 }}
      />
      <div
        style={{
          marginTop: 58,
          padding: "22px 46px",
          borderRadius: 999,
          background: DEGRADE,
          boxShadow: `0 20px ${50 + halo * 30}px rgba(109,61,245,${0.5 + halo * 0.25})`,
          fontFamily: TITRE,
          fontSize: 36,
          fontWeight: 700,
          color: "#fff",
          opacity: Math.min(1, appel * 1.4),
          transform: `scale(${0.7 + appel * 0.3})`,
        }}
      >
        Essayez la démo, sans compte
      </div>
    </AbsoluteFill>
  );
};

/* ── Montage ─────────────────────────────────────────────────────────────── */

/** Le logo en coin, pendant les scènes qui montrent le produit. */
const Signature: React.FC = () => {
  const frame = useCurrentFrame();
  const visible = rampe(frame, P.tableau.from + 10, 20) * (1 - rampe(frame, P.final.from - 10, 20));
  return (
    <div
      style={{
        position: "absolute",
        top: 54,
        left: 64,
        display: "flex",
        alignItems: "center",
        gap: 13,
        opacity: visible * 0.92,
      }}
    >
      <Tuile taille={46} style={{ boxShadow: "none" }} />
      <span style={{ ...STYLE_TITRE, fontSize: 30, fontWeight: 800 }}>OCRM</span>
    </div>
  );
};

export const Presentation: React.FC<{ musique?: boolean }> = ({ musique = true }) => {
  const frame = useCurrentFrame();
  const volume = interpolate(
    frame,
    [0, 30, TOTAL_PRESENTATION - 45, TOTAL_PRESENTATION],
    [0, 0.9, 0.9, 0],
    BORNE,
  );
  const scenes: [keyof typeof P, React.FC][] = [
    ["ouverture", Ouverture],
    ["dispersion", Dispersion],
    ["tableau", Tableau],
    ["modules", Modules],
    ["direct", Direct],
    ["atouts", Atouts],
    ["final", Final],
  ];

  return (
    <AbsoluteFill>
      <Fond />
      {scenes.map(([nom, Scene]) => (
        <Sequence key={nom} from={P[nom].from} durationInFrames={P[nom].duration}>
          <Scene />
        </Sequence>
      ))}
      <Signature />
      {musique ? <Audio src={staticFile("musique-presentation.wav")} volume={volume} /> : null}
    </AbsoluteFill>
  );
};
