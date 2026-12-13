// Registers a resolve hook so the real lib .ts files can be imported with Node type stripping.
import { register } from 'node:module';
register('./hooks.mjs', import.meta.url);
