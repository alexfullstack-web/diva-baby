import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DIST_DIR = path.join(ROOT, 'dist');
export const PUBLIC_DIR = path.join(ROOT, 'public');
export const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(ROOT, '.data', 'uploads');
