/**
 * Règles de calcul partagées par les pages : calendrier, recherche, saisie.
 * Aucun serveur ici, les modules de `src/lib` sont chargés directement.
 */
import { describe, test } from "node:test";
import assert from "node:assert/strict";

process.env.TZ = "Europe/Paris";
const { finOccupee, formatHeures, heuresParJour, occupeLeJour, surPlusieursJours } =
  await import("../src/lib/agenda.ts");
const { chercheur } = await import("../src/lib/recherche.ts");
const { pourChacune } = await import("../src/lib/lots.ts");
const { champsModifies } = await import("../src/hooks/useFicheOuverte.ts");
const { lireDureeMinutes, lireNombre } = await import("../src/lib/saisie.ts");

const evt = (debut, fin, all_day = false) => ({
  starts_at: new Date(debut).toISOString(),
  ends_at: new Date(fin).toISOString(),
  all_day,
});
const jour = (j) => new Date(`${j}T12:00`);
const total = (e, depuis = "2026-12-01", jusqua = "2027-01-31") =>
  heuresParJour(e, jour(depuis), jour(jusqua), 35).reduce((n, j) => n + j.heures, 0);

describe("calendrier", () => {
  test("un rendez-vous qui finit à minuit n'occupe pas le lendemain", () => {
    const e = evt("2026-12-21T22:00", "2026-12-22T00:00");
    assert.equal(occupeLeJour(e, jour("2026-12-21")), true);
    assert.equal(occupeLeJour(e, jour("2026-12-22")), false);
    assert.equal(surPlusieursJours(e), false);
    assert.equal(total(e), 2);
  });

  test("« du 24 à 0 h au 25 à 0 h » ne couvre que le 24", () => {
    const e = evt("2026-12-24T00:00", "2026-12-25T00:00", true);
    assert.equal(finOccupee(e).getDate(), 24);
    assert.equal(occupeLeJour(e, jour("2026-12-25")), false);
  });

  test("un événement commencé la veille occupe la journée", () => {
    const salon = evt("2026-12-21T09:00", "2026-12-23T18:00");
    assert.equal(occupeLeJour(salon, jour("2026-12-22")), true);
    assert.equal(occupeLeJour(salon, jour("2026-12-24")), false);
  });

  test("charge : des journées de travail, pas des heures d'horloge", () => {
    // Lundi 9 h → mercredi 18 h : trois journées de 7 h, pas 57 h.
    assert.equal(total(evt("2026-12-21T09:00", "2026-12-23T18:00")), 21);
    // Du lundi au dimanche, journée entière : le week-end ne compte pas.
    assert.equal(total(evt("2026-12-21T00:00", "2026-12-27T23:59", true)), 35);
    // Un salon le samedi seulement est bien du travail.
    assert.equal(total(evt("2026-12-26T00:00", "2026-12-26T23:59", true)), 7);
    assert.equal(total(evt("2026-12-21T09:00", "2026-12-21T10:30")), 1.5);
    // Seule la partie comprise entre les bornes est comptée.
    assert.equal(
      total(evt("2026-12-21T00:00", "2026-12-25T23:59", true), "2026-12-24", "2026-12-31"),
      14,
    );
  });

  test("affichage des durées", () => {
    assert.equal(formatHeures(0), "0 h");
    assert.equal(formatHeures(20 / 60), "20 min");
    assert.equal(formatHeures(1.5), "1,5 h");
    assert.equal(formatHeures(12.4), "12 h");
  });
});

describe("recherche et saisie", () => {
  test("accents, ordre des mots et numéros de téléphone", () => {
    assert.ok(chercheur("reunion")(["Réunion d'équipe"]));
    assert.ok(chercheur("dupont devis")(["Envoyer le devis", "Léa Dupont"]));
    assert.ok(chercheur("carte a")(["Carte A"]));
    assert.ok(!chercheur("carte a")(["Carte B"]), "une lettre seule commence un mot");
    assert.ok(chercheur("0612")(["06 12 34 56 78"]));
    assert.ok(chercheur("06 12 34")(["+33 0612345678"]));
    assert.ok(!chercheur("martin")(["Léa Dupont", null, undefined]));
    assert.ok(chercheur("  ")(["n'importe quoi"]));
  });

  test("nombres et durées à la française", () => {
    assert.equal(lireNombre("1 250,50"), 1250.5);
    assert.equal(lireNombre("3 300 €"), 3300);
    assert.equal(lireNombre("abc"), null);
    assert.equal(lireDureeMinutes("1h30"), 90);
    assert.equal(lireDureeMinutes("1h75"), null);
  });

  test("seuls les champs changés sont envoyés", () => {
    const fiche = { title: "Devis", notes: null, tags: ["a"], minutes: 90, updated_at: "x" };
    assert.deepEqual(champsModifies({ ...fiche, notes: "" }, fiche), {}, "vide = absent");
    assert.deepEqual(
      champsModifies({ title: "Devis signé", notes: null, tags: ["a"], minutes: null }, fiche),
      { title: "Devis signé", minutes: null },
    );
  });

  test("actions groupées : un échec n'arrête pas les autres et se compte", async () => {
    const faites = [];
    await assert.rejects(
      pourChacune([1, 2, 3], async (n) => {
        if (n === 2) throw new Error("refusé");
        faites.push(n);
      }),
      /1 sur 3 en échec : refusé/,
    );
    assert.deepEqual(faites, [1, 3]);
  });
});
