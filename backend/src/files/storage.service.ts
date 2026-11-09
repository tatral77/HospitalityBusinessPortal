import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Local-disk file storage. Files live under STORAGE_DIR (default
 * backend/storage), outside the web root, and are only served through the
 * authenticated attachments endpoint. Swap this class for S3/Azure Blob later
 * without touching callers.
 */
@Injectable()
export class StorageService {
  readonly root: string;

  constructor() {
    this.root = path.resolve(process.env.STORAGE_DIR || path.join(StorageService.backendRoot(), 'storage'));
    fs.mkdirSync(this.root, { recursive: true });
  }

  /** The backend folder (the one holding package.json), from src/ or dist/src/. */
  private static backendRoot(): string {
    let dir = __dirname;
    for (let i = 0; i < 6; i++) {
      if (fs.existsSync(path.join(dir, 'package.json'))) return dir;
      dir = path.dirname(dir);
    }
    return process.cwd();
  }

  async save(buffer: Buffer, originalName: string, folder = 'attachments'): Promise<string> {
    const ext = path.extname(originalName || '').toLowerCase().replace(/[^.a-z0-9]/g, '').slice(0, 10);
    const month = new Date().toISOString().slice(0, 7);
    const key = `${folder}/${month}/${randomUUID()}${ext}`;
    const full = this.resolve(key);
    await fs.promises.mkdir(path.dirname(full), { recursive: true });
    await fs.promises.writeFile(full, buffer);
    return key;
  }

  read(key: string): Promise<Buffer> {
    return fs.promises.readFile(this.resolve(key));
  }

  async remove(key: string) {
    await fs.promises.rm(this.resolve(key), { force: true });
  }

  private resolve(key: string) {
    const full = path.resolve(this.root, key);
    if (!full.startsWith(this.root + path.sep)) {
      throw new Error('Invalid storage key.');
    }
    return full;
  }
}
