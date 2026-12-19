// Lets `node --test` load the app's pure TypeScript modules (src/lib/*.ts) directly:
// Node strips the types (--experimental-strip-types) and this hook resolves the `@/` alias
// from tsconfig.json to files in src/. Only modules without React Native imports can be tested this way.
import { register } from 'node:module';

register('./alias-hooks.mjs', import.meta.url);
