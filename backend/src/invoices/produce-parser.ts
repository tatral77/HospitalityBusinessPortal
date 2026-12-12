/**
 * Produce invoice parser, ported from the previous HospitalityWebSite app
 * (server/src/invoices/produce-parser.service.ts), verified against a real
 * produce invoice. Input is `pdftotext -layout` text. The layout is plainly
 * tabular; the vendor name is NOT printed in the text, so the vendor is
 * chosen at upload.
 */

export interface ProduceLine {
  lineNo: number;
  itemNumber: string;
  description: string;
  qty: number;
  unitOfMeasure: string;
  unitPrice: number;
  extendedPrice: number;
}

export interface ParsedProduceInvoice {
  invoiceNumber: string;
  storeUnitNumber: string | null;
  shipToName: string | null;
  deliveryDate: Date | null;
  total: number;
  poNumber: string | null;
  customerNumber: string | null;
  lines: ProduceLine[];
}

export function parseProduceText(text: string): ParsedProduceInvoice {
  const one = (re: RegExp) => {
    const m = text.match(re);
    return m ? m[1] : null;
  };
  const invoiceNumber = one(/INVOICE\s+(\d+)/);
  if (!invoiceNumber) {
    throw new Error('Could not find the invoice number in the PDF — is this a produce invoice?');
  }

  const shipToLine = text
    .split('\n')
    .find((l) => /^DENNY'S/i.test(l.trim()) || /^[A-Z].*#\d+/.test(l.trim()));
  const shipToName = shipToLine ? shipToLine.trim().split(/\s{2,}/)[0] : null;
  const storeUnitNumber = shipToName ? (shipToName.match(/#(\d+)/)?.[1] ?? null) : null;

  const deliveryDateStr = one(/(\d{2}\/\d{2}\/\d{4})/);
  const totalStr = one(/TOTAL[\s\S]*?\n.*?\d{2}\/\d{2}\/\d{4}\s+([\d,]+\.\d{2})/);
  const poNumber = one(/PURCHASE ORDER[\s\S]*?\n.*?(\d{5,})\s*$/m);
  const customerNumber = one(/CUSTOMER NO\.[\s\S]*?\n\s*(\d+)/);

  const lines: ProduceLine[] = [];
  const rowRe = /^\s*(\d+(?:\.\d+)?)\s+(\S+)\s+(.+?)\s{2,}(\S+)\s+([\d.]+)\s+\$([\d,]+\.\d{2})\s*$/;
  let lineNo = 0;
  for (const rawLine of text.split('\n')) {
    const m = rawLine.match(rowRe);
    if (!m) continue;
    const [, qtyStr, itemNumber, description, um, unitPriceStr, extendedStr] = m;
    lineNo++;
    lines.push({
      lineNo,
      itemNumber,
      description: description.trim(),
      qty: Number(qtyStr),
      unitOfMeasure: um,
      unitPrice: Number(unitPriceStr),
      extendedPrice: Number(extendedStr.replace(/,/g, '')),
    });
  }

  const total = totalStr
    ? Number(totalStr.replace(/,/g, ''))
    : Number(lines.reduce((s, l) => s + l.extendedPrice, 0).toFixed(2));

  let deliveryDate: Date | null = null;
  if (deliveryDateStr) {
    const [mm, dd, yyyy] = deliveryDateStr.split('/').map(Number);
    deliveryDate = new Date(Date.UTC(yyyy, mm - 1, dd, 12));
  }

  return { invoiceNumber, storeUnitNumber, shipToName, deliveryDate, total, poNumber, customerNumber, lines };
}
