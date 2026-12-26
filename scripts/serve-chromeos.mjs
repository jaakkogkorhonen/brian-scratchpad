// Compatibility entry point for existing deployments.
import {pathToFileURL} from 'node:url';
import {start} from './serve-web.mjs';
export * from './serve-web.mjs';
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await start();
