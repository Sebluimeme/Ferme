#!/usr/bin/env node
import assert from "node:assert/strict";
import { readFile, writeFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const directory = await mkdtemp(join(tmpdir(), "ferme-scan-test-"));
try {
  const source = await readFile(new URL("../src/lib/purchase-document-scan.ts", import.meta.url), "utf8");
  const code = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
  const destination = join(directory, "scan.mjs");
  await writeFile(destination, code);
  const { extractScanSuggestions, applyScanSuggestionsToDraft } = await import(pathToFileURL(destination));

  const title = extractScanSuggestions("Détail de votre facture\nDate d'émission du titre de recette : 18/11/2026\nTOTAL GENERAL 33,46 €");
  assert.equal(title.date, "2026-11-18");
  assert.equal(title.montant, "33,46");
  assert.equal(extractScanSuggestions("TOTAL GENERAL\n33,46 €").montant, "33,46");

  const invoice = extractScanSuggestions("FACTURE N° FVC6100857 du 31/10/2026\nCAC\nTotal H.T 147,00\nT.V.A 8,09\nTotal T.T.C 155,09", ["CAC"]);
  assert.equal(invoice.reference, "FVC6100857");
  assert.equal(invoice.date, "2026-10-31");
  assert.equal(invoice.montant, "155,09");
  const plainN = extractScanSuggestions("FACTURE N FVC6100857 du 31/10/2026\nCAC\nTotal TTC 155,09", ["CAC"]);
  assert.equal(plainN.fournisseur, "CAC");
  assert.equal(plainN.reference, "FVC6100857");

  const statement = extractScanSuggestions("ETAT DES SOMMES\nDate de validation : 13/01/2026\nTotal HT 29,20\nTotal TVA 5,84\nTotal TTC 35,04");
  assert.equal(statement.documentType, "etat");
  assert.equal(statement.montant, "35,04");
  assert.match(statement.warning, /titre|facture/i);

  const uncertain = extractScanSuggestions("VITALAIT PREDEM\nPrix 147,00\nTVA 8,09");
  assert.equal(uncertain.montant, undefined);
  assert.equal(extractScanSuggestions("Veuillez payer 33,46 € au plus tard le 23/12/2026").date, undefined);
  assert.equal(extractScanSuggestions("Date échéance : 23/12/2026").date, undefined);
  assert.equal(extractScanSuggestions("FACTURE N FACTURE\nDate : 05/10/2026").reference, undefined);
  const elyx = extractScanSuggestions("FACTURE\nN° pièce Date Client\nFAC2607ELY0033 31/07/2026 81149\nTotal HT 23,36 €\nTOTAL TTC 25,28 €", ["ELYX"]);
  assert.equal(elyx.reference, "FAC2607ELY0033");
  assert.equal(elyx.date, "2026-07-31");
  assert.equal(elyx.montant, "25,28");
  const elyxPhoto = extractScanSuggestions("N° pièce Date Client 20 08\n| FAC2607ELY0033 31/07/2026 81149\nMontant Reste à régler N° Mandat\nMode de réglement Echéance Montant Reste à régler\n1 Virement 15/08/2026 25,28 25,28\nTOTAL TTC 25.288");
  assert.equal(elyxPhoto.reference, "FAC2607ELY0033");
  assert.equal(elyxPhoto.date, "2026-07-31");
  assert.equal(elyxPhoto.montant, "25,28");
  const pigSemen = extractScanSuggestions("Article Quantité Prix Net HT Total HT\nMontant de la semence\nXX440S67Cl GERMAN PIETRAIN 2 Blister 7,530 15,06\nMontant de la redevance génétique\nTOTAL TTC 25,28");
  assert.equal(pigSemen.intitule, "GERMAN PIETRAIN");
  assert.equal(pigSemen.typeAchat, "reproduction");
  const animalFeed = extractScanSuggestions("Nutritions Animales\n401535 - VITALAIT PREDEM 50 25 KG 0,5\nTotal T.T.C 155,09");
  assert.equal(animalFeed.intitule, "VITALAIT PREDEM");
  assert.equal(animalFeed.typeAchat, "alimentation");
  const veterinaryLab = extractScanSuggestions("Codes Prestations PUHT Qté Mont HT Total HT\nIBR 25122301973901 (23/12/25) 6,50 4 26,00\nIBR ind ELISA (Ac totaux)\nFrais de dossier et d'envoi");
  assert.equal(veterinaryLab.intitule, "IBR ind ELISA (Ac totaux)");
  assert.equal(veterinaryLab.typeAchat, "soins");
  assert.equal(extractScanSuggestions("FACTURE\nFAC2607ELY0033 31/07/2026 81149\nTOTAL TTC 25,28").intitule, undefined);
  const blank = { date: "2026-12-25", montant: "", reference: "", fournisseur: "", documentType: "facture", allocations: [{ description: "", montant: "", typeAchat: "autre" }] };
  const suggested = applyScanSuggestionsToDraft(blank, { date: "2026-07-31", montant: "25,28", reference: "FAC2607ELY0033", intitule: "GERMAN PIETRAIN", typeAchat: "reproduction", documentType: "facture", pages: 1 }, true);
  assert.equal(suggested.date, "2026-07-31");
  assert.equal(suggested.montant, "25,28");
  assert.equal(suggested.allocations[0].montant, "25,28");
  assert.equal(suggested.allocations[0].description, "GERMAN PIETRAIN");
  assert.equal(suggested.allocations[0].typeAchat, "reproduction");
  const protectedDraft = applyScanSuggestionsToDraft({ ...suggested, allocations: [{ ...suggested.allocations[0], description: "Semence porcine" }] }, { intitule: "NOUVEAU PRODUIT", montant: "30,00", pages: 1 }, true, new Set(["intitule", "montant"]));
  assert.equal(protectedDraft.allocations[0].description, "Semence porcine");
  assert.equal(protectedDraft.montant, "25,28");
  console.log("4 scénarios de lecture documentaire réussis.");
} finally {
  await rm(directory, { recursive: true, force: true });
}
