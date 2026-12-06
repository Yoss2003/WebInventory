import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const rawOrigin = process.env['OMNISTOCK_API_ORIGIN'];

if (!rawOrigin) {
  console.error('Falta OMNISTOCK_API_ORIGIN. Debe apuntar al host público de InventoryAPI en Render.');
  process.exit(1);
}

let apiOrigin;
try {
  const candidate = rawOrigin.includes('://') ? rawOrigin : `https://${rawOrigin}`;
  const parsed = new URL(candidate);
  if (
    parsed.protocol !== 'https:' ||
    parsed.username ||
    parsed.password ||
    (parsed.pathname !== '/' && parsed.pathname !== '') ||
    parsed.search ||
    parsed.hash
  ) {
    throw new Error('La URL debe ser un origen HTTPS, sin ruta, credenciales, query ni fragmento.');
  }
  apiOrigin = parsed.origin;
} catch (error) {
  console.error(`OMNISTOCK_API_ORIGIN no es válida: ${error.message}`);
  process.exit(1);
}

const angularCli = fileURLToPath(
  new URL('../node_modules/@angular/cli/bin/ng.js', import.meta.url),
);
const result = spawnSync(
  process.execPath,
  [
    angularCli,
    'build',
    '--configuration',
    'production',
    '--define',
    `__OMNISTOCK_API_ORIGIN__=${JSON.stringify(apiOrigin)}`,
  ],
  { stdio: 'inherit' },
);

if (result.error) {
  console.error(result.error);
  process.exit(1);
}
process.exit(result.status ?? 1);
