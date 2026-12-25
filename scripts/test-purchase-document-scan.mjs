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
  const { extractScanSuggestions } = await import(pathToFileURL(destination));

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
  console.log("4 scénarios de lecture documentaire réussis.");
} finally {
  await rm(directory, { recursive: true, force: true });
}
