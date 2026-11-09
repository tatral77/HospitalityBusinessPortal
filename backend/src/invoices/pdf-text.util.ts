import { execFile } from 'child_process';
import { existsSync } from 'fs';
import { mkdtemp, readFile, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

/**
 * Where to find poppler's `pdftotext`. `pdftotext -layout` keeps the McLane
 * invoice's columns in order; Node PDF libraries scramble this multi-column
 * form (ported from the previous HospitalityWebSite app, where this was
 * verified against the real invoices). Order: PDFTOTEXT_PATH, PATH, Git for
 * Windows' bundled copy, a Poppler install under Program Files.
 */
const CANDIDATES = [
  process.env.PDFTOTEXT_PATH,
  'C:\\Program Files\\Git\\mingw64\\bin\\pdftotext.exe',
  'C:\\Program Files\\poppler\\Library\\bin\\pdftotext.exe',
  'C:\\Program Files\\poppler\\bin\\pdftotext.exe',
].filter(Boolean) as string[];

let resolved: string | null | undefined;

async function findPdftotext(): Promise<string | null> {
  if (resolved !== undefined) return resolved;
  for (const c of CANDIDATES) {
    if (existsSync(c)) return (resolved = c);
  }
  try {
    await execFileAsync('pdftotext', ['-v']);
    return (resolved = 'pdftotext');
  } catch (e: any) {
    // `pdftotext -v` prints its version and exits non-zero on some builds; ENOENT means missing.
    resolved = e?.code === 'ENOENT' ? null : 'pdftotext';
    return resolved;
  }
}

export async function pdftotextAvailable(): Promise<boolean> {
  return (await findPdftotext()) !== null;
}

/** Layout-preserving text of a PDF. Throws if pdftotext is not installed. */
export function pdfToLayoutText(buffer: Buffer): Promise<string> {
  return pdfToText(buffer, 'layout');
}

/**
 * Text of a PDF. 'layout' keeps columns in place (McLane/produce invoices);
 * 'raw' follows the content order, which keeps each receipt line's
 * description and amount together.
 */
export async function pdfToText(buffer: Buffer, mode: 'layout' | 'raw'): Promise<string> {
  const bin = await findPdftotext();
  if (!bin) {
    throw new Error(
      'pdftotext (Poppler) is not installed, so invoice PDFs cannot be read. Install Poppler or Git for Windows, or set PDFTOTEXT_PATH.',
    );
  }
  const dir = await mkdtemp(join(tmpdir(), 'invoice-pdf-'));
  const inputPath = join(dir, 'input.pdf');
  const outputPath = join(dir, 'output.txt');
  try {
    await writeFile(inputPath, buffer);
    await execFileAsync(bin, [mode === 'raw' ? '-raw' : '-layout', inputPath, outputPath], { timeout: 30000 });
    return await readFile(outputPath, 'utf8');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
