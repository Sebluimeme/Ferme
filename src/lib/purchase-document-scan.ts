import type { PurchaseDocumentType, PurchaseInvoiceDraft, PurchaseType } from "@/types/purchase-invoice";

export type ScanSuggestions = {
  date?: string;
  montant?: string;
  reference?: string;
  fournisseur?: string;
  intitule?: string;
  typeAchat?: PurchaseType;
  documentType?: PurchaseDocumentType;
  warning?: string;
  pages: number;
};

export type ScanField = "montant" | "date" | "reference" | "fournisseur" | "intitule" | "typeAchat" | "documentType";

/** Proposals populate the review form but never replace a field edited by hand. */
export function applyScanSuggestionsToDraft(draft: PurchaseInvoiceDraft, scan: ScanSuggestions, isNew: boolean, protectedFields: ReadonlySet<ScanField> = new Set()): PurchaseInvoiceDraft {
  const canFill = (field: ScanField, current: string) => !protectedFields.has(field) && (isNew || !current.trim());
  const next = { ...draft };
  if (scan.montant && canFill("montant", draft.montant)) next.montant = scan.montant;
  if (scan.date && canFill("date", draft.date)) next.date = scan.date;
  if (scan.reference && canFill("reference", draft.reference)) next.reference = scan.reference;
  if (scan.fournisseur && canFill("fournisseur", draft.fournisseur)) next.fournisseur = scan.fournisseur;
  if (scan.documentType && canFill("documentType", draft.documentType || "")) next.documentType = scan.documentType;
  if (draft.allocations.length === 1) {
    const only = draft.allocations[0];
    const sameAmount = (value: string) => /^\d+(?:[,.]\d{1,2})?$/.test(value) && /^\d+(?:[,.]\d{1,2})?$/.test(draft.montant)
      && Number(value.replace(",", ".")) === Number(draft.montant.replace(",", "."));
    const followsTotal = !only.montant || sameAmount(only.montant);
    next.allocations = [{ ...only,
      ...(scan.montant && next.montant === scan.montant && followsTotal ? { montant: scan.montant } : {}),
      ...(scan.intitule && canFill("intitule", only.description) ? { description: scan.intitule } : {}),
      ...(scan.typeAchat && !protectedFields.has("typeAchat") && only.typeAchat === "autre" ? { typeAchat: scan.typeAchat } : {}),
    }];
  }
  return next;
}

const MAX_FILE_BYTES = 10 * 1024 * 1024;

function amount(value: string): string | undefined {
  const cleaned = value.replace(/[\s\u00a0\u202f]/g, "").replace(",", ".");
  if (!/^\d{1,8}\.\d{2}$/.test(cleaned) || Number(cleaned) <= 0) return undefined;
  return cleaned.replace(".", ",");
}

function date(value: string): string | undefined {
  const match = value.match(/\b(\d{1,2})[/.\-](\d{1,2})[/.\-](20\d{2})\b/);
  if (!match) return undefined;
  const iso = `${match[3]}-${match[2].padStart(2, "0")}-${match[1].padStart(2, "0")}`;
  const parsed = new Date(`${iso}T12:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === iso ? iso : undefined;
}

/** A product row is safer than a document heading or a payment label. */
function purchaseTitle(lines: string[]): string | undefined {
  for (const line of lines) {
    const row = line.match(/^[|\s]*([A-Z0-9]{6,})\s*(?:[-:]\s*)?((?:[A-ZÀ-Ü][A-ZÀ-Ü'’.-]{2,}\s+){1,5}[A-ZÀ-Ü][A-ZÀ-Ü'’.-]{2,})(?=\s+\d|\s*$)/iu);
    const candidate = /\d/.test(row?.[1] || "") ? row?.[2]?.trim() : undefined;
    if (candidate && !/\b(?:FACTURE|TOTAL|CLIENT|DATE|MONTANT|REGLER|RÉGLER|ADRESSE|IBAN|SIRET|TVA)\b/u.test(candidate)) return candidate.slice(0, 1000);
  }
  const prestationHeader = lines.findIndex(line => /\bprestations\b/i.test(line) && /\b(?:PU|HT|mont|q[té]|total)\b/i.test(line));
  if (prestationHeader >= 0) {
    const detail = lines.slice(prestationHeader + 1, prestationHeader + 14).find(line =>
      line.length >= 12 && line.length <= 110 && /[a-zà-ÿ]/.test(line) && !/\d{2}[/.-]\d{2}[/.-]\d{2,4}|\b\d+[,.]\d{2}\b/.test(line)
      && !/^(?:frais de dossier|codes?\b|total\b|TVA\b|page\b)/i.test(line));
    if (detail) return detail.slice(0, 1000);
  }
  return undefined;
}

/** Proposals only: a document's total may differ from the actual expense. */
export function extractScanSuggestions(text: string, suppliers: string[] = []): ScanSuggestions {
  const lines = text.split(/\r?\n/).map(line => line.replace(/\s+/g, " ").trim()).filter(Boolean);
  const content = lines.join("\n");
  const documentType: PurchaseDocumentType = /[ée]tat des sommes/i.test(content) ? "etat"
    : /quittance|fermage|loyer/i.test(content) ? "quittance"
      : /avis d.imposition|taxe fonci[eè]re|imp[oô]t/i.test(content) ? "avis"
        : "facture";
  const totalIndices = lines.map((line, index) => /(?:total\s*(?:t\.?\s*t\.?\s*c|[àa]\s*payer|g[ée]n[ée]ral)|net\s*[àa]\s*payer|somme\s*[àa]\s*payer|montant\s*(?:t\.?\s*t\.?\s*c|[àa]\s*r[ée]gler|[àa]\s*payer)|veuillez\s*payer)/i.test(line) ? index : -1).filter(index => index >= 0);
  const amountPattern = /\b\d{1,3}(?:[ .\u00a0\u202f]\d{3})*[,.]\d{2}\b|\b\d{1,8}[,.]\d{2}\b/g;
  const totalAmount = totalIndices.map(index => {
    const sameLine = lines[index].match(amountPattern);
    const nextLine = /^\s*\d[\d\s.,]*\s*€?\s*$/.test(lines[index + 1] || "") ? lines[index + 1].match(amountPattern) : null;
    const values = sameLine || nextLine || [];
    return values.length ? amount(values[values.length - 1]) : undefined;
  }).find(Boolean);
  const remainingIndex = lines.findIndex(line => /reste\s+[àa]\s+r[eé]g/i.test(line));
  const remainingValues = remainingIndex < 0 ? [] : lines.slice(remainingIndex, remainingIndex + 5).flatMap(line => line.match(amountPattern) || []);
  const montant = totalAmount || (remainingValues.length ? amount(remainingValues[remainingValues.length - 1]) : undefined);
  const dateIndex = lines.findIndex(line => /(?:date\s*(?:de\s*|d['’]\s*)?(?:facture|[ée]mission|[ée]dition|validation|pi[eè]ce)|^date\s*[:：](?:\s|$)|^date$|n[°o]?\s*pi[eè]ce\s+date\b|facture.{0,60}\bdu\b|fait\s+[àa].{0,80}\ble\b)/i.test(line));
  const foundDate = dateIndex < 0 ? undefined : date(lines[dateIndex]) || date(lines[dateIndex + 1] || "");
  const referenceIndex = lines.findIndex(line => /(?:facture\s+n[°o]?|r[ée]f[ée]rence\s*:|n[°o]?\s*(?:titre|facture|document|pi[eè]ce))/i.test(line));
  const referenceLine = referenceIndex < 0 ? "" : lines[referenceIndex];
  const referenceCandidate = referenceLine.match(/(?:\bn[°o]?\s+|\bn[°o]\s*|r[ée]f[ée]rence\s*(?:de\s*la\s*facture)?\s*:?\s*)([A-Z0-9][A-Z0-9/-]{4,})/i)?.[1]
    || (/n[°o]?\s*pi[eè]ce\s+date\b/i.test(referenceLine) ? lines[referenceIndex + 1]?.match(/^[^A-Z0-9]{0,5}([A-Z0-9][A-Z0-9/-]{4,})\s+\d{1,2}[/.\-]\d{1,2}[/.\-]20\d{2}\b/i)?.[1] : undefined);
  const reference = referenceCandidate && /\d/.test(referenceCandidate) ? referenceCandidate : undefined;
  const fournisseur = suppliers
    .filter(name => name.trim().length >= 3)
    .sort((a, b) => b.length - a.length)
    .find(name => content.toLocaleLowerCase("fr-FR").includes(name.toLocaleLowerCase("fr-FR")));
  const intitule = purchaseTitle(lines);
  const typeAchat: PurchaseType | undefined = /(?:semence|g[ée]n[ée]tique|ins[ée]mination)/i.test(content) && /(?:porc|pi[ée]train|bovin|taureau|g[ée]n[ée]tique|ins[ée]mination)/i.test(content)
    ? "reproduction"
    : /(?:nutrition(?:s)? animales?|aliment(?:ation)? pour|aliment b[ée]tail|fourrage)/i.test(content) ? "alimentation"
      : /\bIBR\b.{0,30}\bELISA\b/i.test(content) ? "soins" : undefined;
  return {
    ...(foundDate ? { date: foundDate } : {}),
    ...(montant ? { montant } : {}),
    ...(reference ? { reference } : {}),
    ...(fournisseur ? { fournisseur } : {}),
    ...(intitule ? { intitule } : {}),
    ...(typeAchat ? { typeAchat } : {}),
    documentType,
    ...(documentType === "etat" ? { warning: "Ce document se présente comme un état des sommes. Vérifiez qu’un titre ou une facture correspondant n’a pas déjà été enregistré." } : {}),
    pages: 0,
  };
}

async function pdfTools() {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  return pdfjs;
}

async function canvasFromImage(file: File, maxDimension = 2000): Promise<HTMLCanvasElement> {
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file); }
  catch { throw new Error("Cette photo ne peut pas être lue sur cet appareil. Joignez-la seule ou convertissez-la en JPEG."); }
  try {
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally { bitmap.close(); }
}

/** Add photos to one retained PDF attachment. Existing PDF pages remain in place. */
export async function appendScanPhotos(existing: File | null, photos: File[]): Promise<File> {
  if (!photos.length) throw new Error("Choisissez au moins une photo.");
  if (photos.length > 12) throw new Error("Ajoutez au maximum 12 pages à la fois.");
  const { PDFDocument } = await import("pdf-lib");
  const pdf = existing?.type === "application/pdf" ? await PDFDocument.load(await existing.arrayBuffer()) : await PDFDocument.create();
  const allPhotos = existing && existing.type !== "application/pdf" ? [existing, ...photos] : photos;
  if (pdf.getPageCount() + allPhotos.length > 20) throw new Error("Le document ne peut pas dépasser 20 pages.");
  for (const photo of allPhotos) {
    if (!/^image\/(?:jpeg|png|webp)$/i.test(photo.type) || !photo.size || photo.size > MAX_FILE_BYTES) {
      throw new Error("Pour assembler plusieurs pages, choisissez des photos JPEG, PNG ou WebP de moins de 10 Mo chacune.");
    }
    const canvas = await canvasFromImage(photo, 3000);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", 0.82));
    if (!blob) throw new Error("Impossible de préparer cette photo.");
    const image = await pdf.embedJpg(await blob.arrayBuffer());
    const page = pdf.addPage([image.width, image.height]);
    page.drawImage(image, { x: 0, y: 0, width: image.width, height: image.height });
  }
  const bytes = await pdf.save({ useObjectStreams: true });
  if (bytes.length > MAX_FILE_BYTES) throw new Error("Le document assemblé dépasse 10 Mo. Réduisez le nombre de pages ou leur résolution.");
  return new File([new Uint8Array(bytes)], existing?.type === "application/pdf" ? existing.name : `justificatif-${new Date().toISOString().slice(0, 10)}.pdf`, { type: "application/pdf" });
}

export async function scanPurchaseDocument(file: File, suppliers: string[], onProgress?: (message: string) => void): Promise<ScanSuggestions> {
  const { createWorker } = await import("tesseract.js");
  let worker: Awaited<ReturnType<typeof createWorker>> | undefined;
  const recognize = async (canvas: HTMLCanvasElement): Promise<string> => {
    worker ||= await createWorker("fra+eng");
    return (await worker.recognize(canvas)).data.text;
  };
  try {
    const texts: string[] = [];
    let pages = 1;
    if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
      const pdfjs = await pdfTools();
      const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
      const pdf = await task.promise;
      pages = pdf.numPages;
      for (let index = 1; index <= Math.min(pages, 8); index++) {
        onProgress?.(`Lecture de la page ${index} sur ${Math.min(pages, 8)}…`);
        const page = await pdf.getPage(index);
        const layer = await page.getTextContent();
        let text = layer.items.map(item => "str" in item ? `${item.str}${item.hasEOL ? "\n" : " "}` : "").join("");
        if (text.trim().length < 60) {
          const basicViewport = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({ scale: Math.min(4, 3000 / Math.max(basicViewport.width, basicViewport.height)) });
          const canvas = document.createElement("canvas");
          canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
          const context = canvas.getContext("2d");
          if (!context) throw new Error("Impossible de lire le document sur cet appareil.");
          await page.render({ canvas, canvasContext: context, viewport }).promise;
          text = await recognize(canvas);
        }
        texts.push(text);
      }
      await task.destroy();
    } else {
      onProgress?.("Lecture de la photo…");
      texts.push(await recognize(await canvasFromImage(file, 3000)));
    }
    return { ...extractScanSuggestions(texts.join("\n"), suppliers), pages,
      ...(pages > 8 ? { warning: "Seules les huit premières pages ont été lues. Vérifiez toutes les pages avant de valider." } : {}) };
  } finally { await worker?.terminate(); }
}
