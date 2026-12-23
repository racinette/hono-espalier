/**
 * Writes dist/wire/, what a client imports of the API's schemas.
 */
import { wire } from '../dist/tooling/wire.js';

const written = wire(process.cwd());
console.log(`dist/wire/: ${String(written.length)} files.`);
