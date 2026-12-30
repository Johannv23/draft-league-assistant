// Lets a worker thread load the TypeScript files.
import { register } from 'tsx/cjs/api';
import { createRequire } from 'module';
register();
createRequire(import.meta.url)('./pool.ts');
