/**
 * Génère la nappe musicale de la vidéo de présentation.
 *
 *   node scripts/musique.mjs   → écrit public/musique-presentation.wav
 *
 * Pourquoi synthétiser plutôt que prendre une piste existante : une vidéo
 * publiée publiquement avec une musique dont la licence est floue expose à un
 * retrait, voire à une réclamation. Ici, la piste est produite par ce fichier,
 * donc elle vous appartient, sans redevance ni attribution.
 *
 * La structure suit le montage : le morceau monte à chaque scène et culmine
 * sur le final. Modifier `PRESENTATION` dans src/theme.ts sans repasser ici
 * décalerait les deux — les repères sont donc recopiés en tête, avec la même
 * unité (images à 30 par seconde).
 */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ICI = dirname(fileURLToPath(import.meta.url));
const PUBLIC = resolve(ICI, "..", "public");

const FE = 44100; // fréquence d'échantillonnage
const FPS = 30;
const SORTIE = "musique-presentation.wav";
const IMAGES = 1560;
const DUREE = IMAGES / FPS; // 52 s

/**
 * Repères de scène, en secondes. Doivent suivre PRESENTATION de src/theme.ts :
 * l'arpège entre avec les écrans, le morceau culmine sur le final.
 */
const T = { accroche: 0, dispersion: 110 / FPS, ecrans: 290 / FPS, invitation: 1400 / FPS };

/* ── Harmonie ────────────────────────────────────────────────────────────── */

const note = (demiTons) => 440 * Math.pow(2, demiTons / 12);

/**
 * La minéur → Fa → Do → Sol, deux fois. Progression neutre et ouverte : elle
 * ne pousse ni à la mélancolie ni à l'euphorie, et supporte une voix par-dessus.
 */
const GRILLE = [
  [-24, -12, -5, 0], // La m
  [-28, -16, -9, -4], // Fa
  [-21, -9, -2, 3], // Do
  [-26, -14, -7, -2], // Sol
];
// Trois tours de grille : un accord dure un peu plus de quatre secondes.
const ACCORDS = Array.from({ length: 3 }, () => GRILLE).flat();

const PAR_ACCORD = DUREE / ACCORDS.length;

/** Enveloppe douce : ni attaque ni coupure franche sur une nappe. */
function enveloppe(t, duree, montee = 0.9, descente = 1.4) {
  const a = Math.min(1, t / montee);
  const r = Math.min(1, (duree - t) / descente);
  return Math.max(0, Math.min(a, r));
}

/** Le volume d'ensemble suit le montage : chaque scène monte d'un cran. */
function intensite(t) {
  let v = 0.34;
  if (t >= T.dispersion) v = 0.44;
  if (t >= T.ecrans) v = 0.58;
  if (t >= T.invitation) v = 0.74;
  // Ouverture en fondu, et sortie sur les deux dernières secondes.
  const ouverture = Math.min(1, t / 2.2);
  const fermeture = Math.min(1, (DUREE - t) / 2);
  return v * ouverture * Math.max(0, fermeture);
}

/* ── Synthèse ────────────────────────────────────────────────────────────── */

const n = Math.floor(DUREE * FE);
const gauche = new Float64Array(n);
const droite = new Float64Array(n);

for (let i = 0; i < n; i++) {
  const t = i / FE;
  const indice = Math.min(ACCORDS.length - 1, Math.floor(t / PAR_ACCORD));
  const dansAccord = t - indice * PAR_ACCORD;
  const accord = ACCORDS[indice];
  const env = enveloppe(dansAccord, PAR_ACCORD);

  let g = 0;
  let d = 0;

  // Nappe : chaque note doublée par un léger désaccord, ce qui l'épaissit et
  // la place dans l'espace stéréo.
  for (let k = 0; k < accord.length; k++) {
    const f = note(accord[k]);
    const poids = (1 / (k + 1.6)) * env;
    const battement = Math.sin(2 * Math.PI * (0.06 + k * 0.017) * t) * 0.5 + 0.5;
    g += Math.sin(2 * Math.PI * f * t) * poids * (0.72 + battement * 0.28);
    d += Math.sin(2 * Math.PI * f * 1.004 * t) * poids * (0.72 + (1 - battement) * 0.28);
    // Une seule harmonique impaire, discrète : assez pour que le timbre ne
    // soit pas une sinusoïde nue, pas assez pour devenir criard.
    g += Math.sin(2 * Math.PI * f * 3 * t) * poids * 0.035;
    d += Math.sin(2 * Math.PI * f * 3 * t) * poids * 0.035;
  }

  // Arpège, à partir du défilé des écrans : il apporte le mouvement qui
  // manquait, calé sur des croches à 100 pulsations par minute.
  if (t >= T.ecrans - 1) {
    const monte = Math.min(1, (t - (T.ecrans - 1)) / 2.5);
    const croche = 60 / 100 / 2;
    const pas = Math.floor(t / croche);
    const dansPas = (t / croche) % 1;
    const f = note(accord[pas % accord.length] + 12);
    // Pincement bref : attaque immédiate, extinction rapide.
    const pincement = Math.exp(-dansPas * 5.5);
    const a = Math.sin(2 * Math.PI * f * t) * pincement * 0.1 * monte * env;
    g += a * (pas % 2 === 0 ? 1 : 0.55);
    d += a * (pas % 2 === 0 ? 0.55 : 1);
  }

  // Pulsation grave sur le temps, très en retrait : elle donne l'assise.
  if (t >= T.dispersion) {
    const temps = 60 / 100;
    const dansTemps = (t / temps) % 1;
    const frappe = Math.exp(-dansTemps * 9);
    const sub = Math.sin(2 * Math.PI * note(-36) * t) * frappe * 0.16;
    g += sub;
    d += sub;
  }

  const vol = intensite(t);
  gauche[i] = g * vol;
  droite[i] = d * vol;
}

/* ── Normalisation et écriture ───────────────────────────────────────────── */

// Compression douce : ramène les crêtes sans écrêter, ce qui produirait une
// distorsion audible sur les basses.
let crete = 0;
for (let i = 0; i < n; i++) crete = Math.max(crete, Math.abs(gauche[i]), Math.abs(droite[i]));
const gain = crete > 0 ? 0.82 / crete : 1;

const octets = Buffer.alloc(44 + n * 4);
octets.write("RIFF", 0);
octets.writeUInt32LE(36 + n * 4, 4);
octets.write("WAVE", 8);
octets.write("fmt ", 12);
octets.writeUInt32LE(16, 16); // taille du bloc de format
octets.writeUInt16LE(1, 20); // PCM entier
octets.writeUInt16LE(2, 22); // stéréo
octets.writeUInt32LE(FE, 24);
octets.writeUInt32LE(FE * 4, 28); // octets par seconde
octets.writeUInt16LE(4, 32); // octets par trame
octets.writeUInt16LE(16, 34); // bits par échantillon
octets.write("data", 36);
octets.writeUInt32LE(n * 4, 40);

const versEntier = (v) => {
  // `tanh` arrondit les crêtes au lieu de les couper net.
  const x = Math.tanh(v * gain * 1.1);
  return Math.max(-32768, Math.min(32767, Math.round(x * 32767)));
};

for (let i = 0; i < n; i++) {
  octets.writeInt16LE(versEntier(gauche[i]), 44 + i * 4);
  octets.writeInt16LE(versEntier(droite[i]), 44 + i * 4 + 2);
}

await mkdir(PUBLIC, { recursive: true });
const chemin = resolve(PUBLIC, SORTIE);
await writeFile(chemin, octets);

console.log(
  `\n${SORTIE} écrit — ${DUREE.toFixed(1)} s, ${(octets.length / 1e6).toFixed(1)} Mo.\n` +
    "Cette piste est produite par ce script : aucune redevance, aucune attribution.\n",
);
