import path from 'path';
import fs from 'fs';
import { spawnSync } from 'child_process';
import { PROJECT_ROOT } from './config/env.js';

const candidates = [
    process.env.SOIL_PYTHON_PATH,
    process.platform === 'win32' ? path.join(PROJECT_ROOT, '.venv', 'Scripts', 'python.exe') : null,
    path.join(PROJECT_ROOT, '.venv', 'bin', 'python'),
    'python3',
    'python',
].filter(Boolean);

for (const candidate of candidates) {
    if (path.isAbsolute(candidate)) {
        console.log(`${candidate}: ${fs.existsSync(candidate)}`);
        continue;
    }

    const result = spawnSync(candidate, ['--version'], { encoding: 'utf8' });
    const version = (result.stdout || result.stderr || '').trim();
    console.log(`${candidate}: ${result.status === 0 ? version : false}`);
}
