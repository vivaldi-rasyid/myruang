// Ekspor kontrak OpenAPI → docs/api/openapi.json (dipakai codegen klien Flutter/React). npm run openapi:export
import 'dotenv/config';
import { mkdirSync, writeFileSync } from 'node:fs';
import { buildApp } from '../src/app.js';

const app = await buildApp({ logger: false });
await app.ready();
mkdirSync('../docs/api', { recursive: true });
writeFileSync('../docs/api/openapi.json', JSON.stringify(app.swagger(), null, 2) + '\n');
await app.close();
console.log('docs/api/openapi.json ditulis');
