import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Names the game by its code, so the public page and a copy built on another computer can play together.
 * Line endings are left out because Windows may change them.
 */
export function buildId(folder) {
  const hash = createHash('sha256');
  const files = readdirSync(folder, { recursive: true }).map((file) => file.replaceAll('\\', '/'));
  for (const file of files.filter((name) => /\.tsx?$/.test(name)).sort()) {
    hash.update(`${file}\n${readFileSync(join(folder, file), 'utf8').replaceAll('\r\n', '\n')}\n`);
  }
  return hash.digest('hex').slice(0, 12);
}
