import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const BACKEND_DIR = path.resolve(__dirname, '..');
export const PROJECT_ROOT = path.resolve(BACKEND_DIR, '..', '..');

export const loadBackendEnv = () => {
    dotenv.config({
        path: path.join(BACKEND_DIR, '.env'),
        quiet: true,
    });
};

loadBackendEnv();
