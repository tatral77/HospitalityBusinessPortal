import { BadRequestException, Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import * as path from 'path';
import * as os from 'os';
import { PrismaService } from '../prisma/prisma.service';
import { AttachmentsService, UploadedFileLike } from '../files/attachments.service';
import { pdfToText } from '../invoices/pdf-text.util';
import { ParsedReceipt, parseReceiptText } from './receipt-parser';

// tesseract.js runs Tesseract OCR in WebAssembly; the English model ships in
// @tesseract.js-data/eng so nothing is downloaded at runtime.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const Tesseract = require('tesseract.js');

const OCR_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/bmp', 'image/gif']);

export interface ScanResult extends ParsedReceipt {
  source: 'PDF_TEXT' | 'OCR';
  ocrConfidence: number | null;
  suggestedNatureId: string | null;
  text: string;
}

@Injectable()
export class ReceiptsService implements OnModuleDestroy {
  private readonly logger = new Logger(ReceiptsService.name);
  private worker: Promise<any> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly attachments: AttachmentsService,
  ) {}

  private getWorker() {
    if (!this.worker) {
      const langPath = path.join(path.dirname(require.resolve('@tesseract.js-data/eng/package.json')), '4.0.0_best_int');
      this.worker = Tesseract.createWorker('eng', 1, {
        langPath,
        gzip: true,
        cachePath: path.join(os.tmpdir(), 'lonestar-ocr-cache'),
        logger: () => undefined,
      }).catch((e: any) => {
        this.worker = null;
        throw e;
      });
    }
    return this.worker!;
  }

  async onModuleDestroy() {
    if (this.worker) {
      try {
        (await this.worker).terminate();
      } catch {
        /* already gone */
      }
    }
  }

  /** Read a receipt / small bill (text PDF or photo) into paid-out fields. Nothing is saved. */
  async scan(file: UploadedFileLike): Promise<ScanResult> {
    this.attachments.validateFile(file);
    const mime = (file.mimetype || '').toLowerCase();
    const isPdf = mime.includes('pdf') || /\.pdf$/i.test(file.originalname);
    let text = '';
    let source: ScanResult['source'];
    let ocrConfidence: number | null = null;

    if (isPdf) {
      try {
        text = await pdfToText(file.buffer, 'raw');
        // Some PDFs only line up in layout mode; use it when raw mode gives no total.
        if (text.trim() && parseReceiptText(text).total === null) {
          const layout = await pdfToText(file.buffer, 'layout');
          if (parseReceiptText(layout).total !== null) text = layout;
        }
      } catch (e: any) {
        throw new BadRequestException(`Could not read the PDF: ${e?.message || 'unreadable file'}`);
      }
      if (!text.trim()) {
        throw new BadRequestException(
          'This PDF is a scanned image with no text. Take a photo of the receipt (JPG/PNG) and scan that instead, or enter the details by hand.',
        );
      }
      source = 'PDF_TEXT';
    } else if (OCR_IMAGE_TYPES.has(mime) || /\.(jpe?g|png|webp|bmp|gif)$/i.test(file.originalname)) {
      try {
        const worker = await this.getWorker();
        const { data } = await worker.recognize(file.buffer);
        text = data?.text || '';
        ocrConfidence = typeof data?.confidence === 'number' ? Math.round(data.confidence) : null;
      } catch (e: any) {
        this.logger.warn(`OCR failed: ${e?.message || e}`);
        throw new BadRequestException('The image could not be read. Try a sharper, well-lit photo, or enter the details by hand.');
      }
      if (text.replace(/\s/g, '').length < 10) {
        throw new BadRequestException('No readable text was found in the image. Try a sharper, well-lit photo of the receipt.');
      }
      source = 'OCR';
    } else if (mime.includes('heic') || mime.includes('heif') || /\.hei[cf]$/i.test(file.originalname)) {
      throw new BadRequestException('HEIC photos cannot be scanned. Set the phone camera to "Most Compatible" (JPG) or upload a screenshot.');
    } else {
      throw new BadRequestException('Scan a PDF receipt or a photo (JPG, PNG or WEBP).');
    }

    const parsed = parseReceiptText(text);
    if (source === 'OCR' && ocrConfidence !== null && ocrConfidence < 60) {
      parsed.warnings.unshift(`The photo was hard to read (OCR confidence ${ocrConfidence}%). Check every field.`);
    }
    let suggestedNatureId: string | null = null;
    if (parsed.suggestedNatureCode) {
      const nature = await this.prisma.paidOutNature.findFirst({ where: { code: parsed.suggestedNatureCode, active: true } });
      suggestedNatureId = nature?.id || null;
    }
    return { ...parsed, source, ocrConfidence, suggestedNatureId, text: text.slice(0, 4000) };
  }
}
