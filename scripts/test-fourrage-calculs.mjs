#!/usr/bin/env node
/**
 * Tests des calculs purs du fourrage (récolte vs achat de bottes).
 * Usage: node scripts/test-fourrage-calculs.mjs
 *
 * Autonome : importe directement src/lib/fourrage-calculs.ts (type stripping Node).
 */

import { fileURLToPath } from "node:url";
import path from "node:path";

const CALCULS = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "src",
  "lib",
  "fourrage-calculs.ts"
);

const {
  origineActivite,
  estAchat,
  estRecolte,
  filtrerRecoltes,
  filtrerAchats,
  totalTonnes,
  totalBottes,
  recoltesDeType,
  stockFoin,
  surfaceRecolteeParType,
  rendementMoyen,
  rendementParParcelle,
  donneesMensuellesRecoltes,
  poidsMoyensFoin,
  stockFoinRestant,
  derniereUniteCheptel,
  totalDistribueCheptel,
  totalDistribuePeriode,
} = await import(CALCULS);

// ─── Infrastructure de test ──────────────────────────────────────────────────

let passed = 0, failed = 0;

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failed++;
    console.log(`  ✗ ${name}`);
    console.log(`      ${err.message}`);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg || "assertion échouée");
}

function assertClose(actual, expected, msg, eps = 1e-9) {
  if (Math.abs(actual - expected) > eps) {
    throw new Error(`${msg || "valeur"} : attendu ${expected}, obtenu ${actual}`);
  }
}

// ─── Jeu de données ──────────────────────────────────────────────────────────

const PARTIELS = [
  { id: "p1", nom: "Grand pré", surface: 2 },
  { id: "p2", nom: "Bas du village", surface: 4 },
  { id: "p3", nom: "Sans surface", surface: 0 },
];

// Ancienne donnée sans champ `origine` → doit être traitée comme une récolte
const RECOLTE_LEGACY = {
  typeActivite: "foin",
  dateActivite: "2026-06-15",
  parcelIds: ["p1"],
  nombreBottes: 100,
  poidsTonne: 1.65,
};

const RECOLTE_EXPLICITE = {
  typeActivite: "foin",
  dateActivite: "2026-07-02",
  origine: "recolte",
  parcelIds: ["p2"],
  nombreBottes: 200,
  poidsTonne: 3.3,
};

const REGAIN = {
  typeActivite: "regain",
  dateActivite: "2026-09-10",
  origine: "recolte",
  parcelIds: ["p1"],
  nombreBottes: 50,
  poidsTonne: 0.825,
};

// Les 6 bottes achetées (cas réel à corriger en base)
const ACHAT = {
  typeActivite: "foin",
  dateActivite: "2026-07-20",
  origine: "achat",
  nombreBottes: 6,
  poidsTonne: 0.099,
  fournisseur: "GAEC voisin",
  prixTotal: 120,
};

// Achat mal saisi avec une parcelle résiduelle : ne doit rien polluer
const ACHAT_AVEC_PARCELLE = {
  typeActivite: "foin",
  dateActivite: "2026-08-01",
  origine: "achat",
  parcelIds: ["p1"],
  nombreBottes: 10,
  poidsTonne: 0.165,
};

const ACHAT_PAILLE = {
  typeActivite: "paille",
  dateActivite: "2026-08-12",
  origine: "achat",
  nombreBottes: 4,
  formatBotte: "grande",
  poidsTonne: 1.2,
};

const TOUTES = [RECOLTE_LEGACY, RECOLTE_EXPLICITE, REGAIN, ACHAT, ACHAT_AVEC_PARCELLE];

const MOIS = ["Jan", "Fév", "Mar", "Avr", "Mai", "Jun", "Jul", "Aoû", "Sep", "Oct", "Nov", "Déc"];

// ─── Origine ─────────────────────────────────────────────────────────────────

console.log("\n── Origine (compat ancienne données) ──");

test("une activité sans origine est une récolte", () => {
  assert(origineActivite(RECOLTE_LEGACY) === "recolte");
  assert(estRecolte(RECOLTE_LEGACY));
  assert(!estAchat(RECOLTE_LEGACY));
});

test("origine null ou inconnue retombe sur récolte", () => {
  assert(origineActivite({ ...RECOLTE_LEGACY, origine: null }) === "recolte");
  assert(origineActivite({ ...RECOLTE_LEGACY, origine: "" }) === "recolte");
  assert(origineActivite({ ...RECOLTE_LEGACY, origine: "bidon" }) === "recolte");
});

test("origine achat est reconnue", () => {
  assert(origineActivite(ACHAT) === "achat");
  assert(estAchat(ACHAT));
  assert(!estRecolte(ACHAT));
});

test("filtrerRecoltes / filtrerAchats partitionnent la liste", () => {
  assert(filtrerRecoltes(TOUTES).length === 3, "3 récoltes attendues");
  assert(filtrerAchats(TOUTES).length === 2, "2 achats attendus");
  assert(filtrerRecoltes(TOUTES).length + filtrerAchats(TOUTES).length === TOUTES.length);
});

// ─── Stock foin ──────────────────────────────────────────────────────────────

console.log("\n── Stock foin (objectif) ──");

test("le stock foin additionne récoltes et achats", () => {
  const s = stockFoin(TOUTES);
  assertClose(s.recolteT, 1.65 + 3.3, "récolté");
  assertClose(s.acheteT, 0.099 + 0.165, "acheté");
  assertClose(s.totalT, 1.65 + 3.3 + 0.099 + 0.165, "total");
  assert(s.bottesRecoltees === 300, "bottes récoltées");
  assert(s.bottesAchetees === 16, "bottes achetées");
});

test("le regain n'entre pas dans le stock foin", () => {
  const s = stockFoin([REGAIN]);
  assertClose(s.totalT, 0, "total");
});

test("un achat de paille reste séparé du stock foin", () => {
  const s = stockFoin([ACHAT, ACHAT_PAILLE]);
  assertClose(s.acheteT, ACHAT.poidsTonne, "foin acheté");
  assert(s.bottesAchetees === ACHAT.nombreBottes, "seules les bottes de foin sont comptées");
  assert(estAchat(ACHAT_PAILLE), "la paille reste bien reconnue comme achat");
});

test("le stock foin peut être filtré par année", () => {
  const anciens = [{ ...RECOLTE_LEGACY, dateActivite: "2025-06-15" }, ACHAT];
  const s = stockFoin(anciens, 2026);
  assertClose(s.recolteT, 0, "récolté 2026");
  assertClose(s.acheteT, 0.099, "acheté 2026");
});

test("les 6 bottes achetées comptent dans le stock mais pas dans le récolté", () => {
  const s = stockFoin([ACHAT]);
  assertClose(s.totalT, 0.099, "total");
  assertClose(s.recolteT, 0, "récolté");
  assert(s.bottesAchetees === 6);
});

// ─── Rendements ──────────────────────────────────────────────────────────────

console.log("\n── Rendements (achats exclus) ──");

test("recoltesDeType exclut les achats du même type", () => {
  const foins = recoltesDeType(TOUTES, "foin");
  assert(foins.length === 2, `2 récoltes de foin attendues, obtenu ${foins.length}`);
  assert(foins.every((a) => !estAchat(a)));
});

test("totalFoinT / totalRegainT ignorent les achats", () => {
  assertClose(totalTonnes(recoltesDeType(TOUTES, "foin")), 4.95, "foin récolté");
  assertClose(totalTonnes(recoltesDeType(TOUTES, "regain")), 0.825, "regain récolté");
});

test("la surface récoltée ignore la parcelle d'un achat mal saisi", () => {
  // p1 (2 ha) via RECOLTE_LEGACY, p2 (4 ha) via RECOLTE_EXPLICITE ; ACHAT_AVEC_PARCELLE n'ajoute rien
  assertClose(surfaceRecolteeParType(PARTIELS, TOUTES, "foin"), 6, "surface foin");
  assertClose(surfaceRecolteeParType(PARTIELS, [ACHAT_AVEC_PARCELLE], "foin"), 0, "surface achat seul");
});

test("le rendement moyen est calculé sur les seules récoltes", () => {
  assertClose(rendementMoyen(PARTIELS, TOUTES, "foin"), 4.95 / 6, "rdt foin");
  assert(rendementMoyen(PARTIELS, [ACHAT, ACHAT_AVEC_PARCELLE], "foin") === null, "rdt achat seul = null");
});

test("un achat n'apparaît jamais dans le rendement par parcelle", () => {
  const rdt = rendementParParcelle(PARTIELS, TOUTES);
  const p1 = rdt.find((r) => r.parcelle.id === "p1");
  assertClose(p1.foinT, 1.65, "foin p1 (sans les 10 bottes achetées)");
  assertClose(p1.regainT, 0.825, "regain p1");
  assertClose(p1.rdt, (1.65 + 0.825) / 2, "rdt p1");
  const p2 = rdt.find((r) => r.parcelle.id === "p2");
  assertClose(p2.foinT, 3.3, "foin p2");
});

test("les parcelles sans récolte ou sans surface sont exclues", () => {
  const rdt = rendementParParcelle(PARTIELS, [ACHAT_AVEC_PARCELLE]);
  assert(rdt.length === 0, "aucune ligne pour un achat seul");
  assert(!rendementParParcelle(PARTIELS, TOUTES).some((r) => r.parcelle.id === "p3"), "p3 sans surface exclue");
});

test("les récoltes multi-parcelles restent exclues du rendement par parcelle", () => {
  const multi = { typeActivite: "foin", dateActivite: "2026-06-20", parcelIds: ["p1", "p2"], poidsTonne: 10 };
  const rdt = rendementParParcelle(PARTIELS, [multi]);
  assert(rdt.length === 0, "chantier multi-parcelles ignoré");
});

// ─── Courbe mensuelle ────────────────────────────────────────────────────────

console.log("\n── Courbe mensuelle des récoltes ──");

test("les achats n'apparaissent pas dans les données mensuelles", () => {
  const data = donneesMensuellesRecoltes(TOUTES, 2026, MOIS);
  assertClose(data[5].foin, 1.65, "juin");        // RECOLTE_LEGACY
  assertClose(data[6].foin, 3.3, "juillet");      // RECOLTE_EXPLICITE, sans l'ACHAT du 20/07
  assert(data[7].foin === null, "août sans récolte malgré l'achat du 01/08");
  assertClose(data[8].regain, 0.825, "septembre");
});

test("une autre année ne remonte rien", () => {
  const data = donneesMensuellesRecoltes(TOUTES, 2025, MOIS);
  assert(data.every((d) => d.foin === null && d.regain === null), "2025 vide");
});

test("totalBottes tolère les champs absents", () => {
  assert(totalBottes([{ typeActivite: "foin", dateActivite: "2026-01-01" }]) === 0);
  assertClose(totalTonnes([{ typeActivite: "foin", dateActivite: "2026-01-01" }]), 0);
});

// ─── Distribution quotidienne ─────────────────────────────────────────────────

console.log("\n── Distribution quotidienne ──");

const DISTRIBUTIONS = [
  { id: "d1", dateDistribution: "2026-08-15", cheptel: "ovin", unite: "botte", quantite: 3 },
  { id: "d2", dateDistribution: "2026-08-16", cheptel: "ovin", unite: "balle", quantite: 2 },
  { id: "d4", dateDistribution: "2026-08-16", cheptel: "ovin", unite: "botte", quantite: 1 },
  { id: "d3", dateDistribution: "2026-08-16", cheptel: "bovin", unite: "botte", quantite: 4 },
];

test("la dernière unité est conservée indépendamment par cheptel", () => {
  assert(derniereUniteCheptel(DISTRIBUTIONS, "ovin") === "balle");
  assert(derniereUniteCheptel(DISTRIBUTIONS, "bovin") === "botte");
  assert(derniereUniteCheptel(DISTRIBUTIONS, "caprin") === null);
});

test("les totaux de distribution filtrent le cheptel et la période", () => {
  assert(totalDistribueCheptel(DISTRIBUTIONS, "ovin") === 6);
  assert(totalDistribuePeriode(DISTRIBUTIONS, "ovin", "2026-08-16", "2026-08-16") === 3);
});

test("le stock restant sépare les bottes et les balles distribuées", () => {
  const restant = stockFoinRestant(TOUTES, DISTRIBUTIONS);
  assert(restant.unitesEnregistrees === 316, "300 récoltées + 16 achetées");
  assert(restant.unitesDistribuees === 10, "3 + 2 + 1 + 4 distribuées");
  assert(restant.bottesEnregistrees === 316, "les anciennes petites unités sont des bottes");
  assert(restant.ballesEnregistrees === 0, "aucune balle enregistrée");
  assert(restant.bottesRestantes === 308, "316 - 8 bottes distribuées");
  assert(restant.ballesRestantes === 0, "aucune balle disponible");
  assert(restant.unitesRestantes === 308, "une balle distribuée ne diminue pas les bottes");
  assert(restant.unitesSansStock === 2, "les deux balles distribuées sans stock sont signalées");
  assertClose(restant.tonnesEnregistrees, 5.214, "tonnage enregistré");
  assertClose(restant.poidsBotteMoyenKg, 16.5, "moyenne des bottes");
  assertClose(restant.poidsBalleMoyenKg, 300, "repli des balles");
  assert(restant.poidsBalleDeRepli, "aucune grande balle enregistrée dans ce jeu");
  assertClose(restant.tonnesDistribueesEstimees, 0.732, "8 bottes + 2 balles");
  assertClose(restant.tonnesRestantesEstimees, 4.482, "tonnage restant");
});

test("le stock restant cumule le stock et les distributions de toutes les années", () => {
  const activites = [
    { typeActivite: "foin", dateActivite: "2024-06-01", nombreBottes: 20, poidsTonne: 0.33 },
    { typeActivite: "foin", dateActivite: "2026-06-01", nombreBottes: 30, poidsTonne: 0.495 },
  ];
  const distributions = [
    { dateDistribution: "2024-11-01", cheptel: "ovin", unite: "botte", quantite: 4 },
    { dateDistribution: "2026-11-01", cheptel: "bovin", unite: "botte", quantite: 6 },
  ];
  const restant = stockFoinRestant(activites, distributions);
  assert(restant.unitesEnregistrees === 50, "les bottes des deux années sont comptées");
  assert(restant.unitesDistribuees === 10, "les distributions des deux années sont déduites");
  assert(restant.unitesRestantes === 40, "40 bottes restent réellement en stock");
});

test("les tonnes restantes utilisent les moyennes pondérées par format", () => {
  const activites = [
    { typeActivite: "foin", dateActivite: "2026-06-01", nombreBottes: 10, formatBotte: "petite", poidsBotteKg: 20, poidsTonne: 0.2 },
    { typeActivite: "foin", dateActivite: "2026-06-02", nombreBottes: 30, formatBotte: "petite", poidsBotteKg: 10, poidsTonne: 0.3 },
    { typeActivite: "foin", dateActivite: "2026-06-03", nombreBottes: 2, formatBotte: "grande", poidsBotteKg: 350, poidsTonne: 0.7 },
    { typeActivite: "foin", dateActivite: "2026-06-04", nombreBottes: 2, formatBotte: "grande", poidsBotteKg: 250, poidsTonne: 0.5 },
  ];
  const restant = stockFoinRestant(activites, [
    { dateDistribution: "2026-08-15", cheptel: "ovin", unite: "botte", quantite: 4 },
    { dateDistribution: "2026-08-15", cheptel: "bovin", unite: "balle", quantite: 1 },
  ]);
  assertClose(restant.poidsBotteMoyenKg, 12.5, "(10 × 20 + 30 × 10) / 40");
  assertClose(restant.poidsBalleMoyenKg, 300, "(2 × 350 + 2 × 250) / 4");
  assert(!restant.poidsBotteDeRepli && !restant.poidsBalleDeRepli);
  assert(restant.bottesRestantes === 36, "40 bottes - 4 distribuées");
  assert(restant.ballesRestantes === 3, "4 balles - 1 distribuée");
  assertClose(restant.tonnesEnregistrees, 1.7);
  assertClose(restant.tonnesDistribueesEstimees, 0.35, "4 × 12,5 kg + 1 × 300 kg");
  assertClose(restant.tonnesRestantesEstimees, 1.35);
});

test("une ancienne activité lourde sans format alimente la moyenne des balles", () => {
  const moyennes = poidsMoyensFoin([{
    typeActivite: "foin",
    dateActivite: "2026-06-01",
    nombreBottes: 2,
    poidsTonne: 0.64,
  }]);
  assertClose(moyennes.poidsBalleMoyenKg, 320);
  assert(!moyennes.poidsBalleDeRepli);
  assert(moyennes.poidsBotteDeRepli);
});

test("la paille ne gonfle pas le stock restant de foin", () => {
  const restant = stockFoinRestant([ACHAT, ACHAT_PAILLE], [{
    dateDistribution: "2026-08-15",
    cheptel: "ovin",
    unite: "botte",
    quantite: 2,
  }]);
  assert(restant.unitesEnregistrees === 6, "seules les 6 bottes de foin sont disponibles");
  assert(restant.unitesRestantes === 4);
  assertClose(restant.tonnesRestantesEstimees, 0.066, "la paille ne modifie pas le tonnage de foin");
});

test("une distribution de paille ne diminue pas le stock de foin", () => {
  const restant = stockFoinRestant([ACHAT], [
    { dateDistribution: "2026-08-15", cheptel: "ovin", unite: "botte", typeFourrage: "paille", quantite: 4 },
    { dateDistribution: "2026-08-15", cheptel: "bovin", unite: "botte", typeFourrage: "foin", quantite: 2 },
  ]);
  assert(restant.unitesDistribuees === 2, "seule la distribution de foin est déduite");
  assert(restant.unitesRestantes === 4);
  assertClose(restant.tonnesRestantesEstimees, 0.066);
});

test("une ancienne distribution sans type reste considérée comme du foin", () => {
  const restant = stockFoinRestant([ACHAT], [
    { dateDistribution: "2026-08-15", cheptel: "ovin", unite: "botte", quantite: 1 },
  ]);
  assert(restant.unitesDistribuees === 1);
  assert(restant.unitesRestantes === 5);
});

test("le stock restant ne devient jamais négatif et signale le dépassement", () => {
  const restant = stockFoinRestant([ACHAT], [{
    dateDistribution: "2026-08-15",
    cheptel: "bovin",
    unite: "balle",
    quantite: 8,
  }]);
  assert(restant.bottesRestantes === 6, "les balles distribuées ne touchent pas aux bottes");
  assert(restant.ballesRestantes === 0);
  assert(restant.unitesRestantes === 6);
  assert(restant.unitesSansStock === 8);
  assertClose(restant.tonnesRestantesEstimees, 0);
  assertClose(restant.tonnesSansStockEstimees, 2.301);
});

test("le stock restant annuel ne déduit que les distributions de la même année", () => {
  const restant = stockFoinRestant([ACHAT], [
    { dateDistribution: "2025-12-31", cheptel: "bovin", unite: "botte", quantite: 5 },
    { dateDistribution: "2026-01-01", cheptel: "bovin", unite: "botte", quantite: 2 },
  ], 2026);
  assert(restant.unitesEnregistrees === 6);
  assert(restant.unitesDistribuees === 2);
  assert(restant.unitesRestantes === 4);
  assertClose(restant.tonnesRestantesEstimees, 0.066);
});

// ─── Résultat ────────────────────────────────────────────────────────────────

console.log(`\n${failed === 0 ? "✅" : "❌"} ${passed} test(s) réussi(s), ${failed} échec(s)\n`);
process.exit(failed === 0 ? 0 : 1);
