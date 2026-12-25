// Copies the pinned Colyseus SDK's browser build to game/vendor/colyseus.js: npm run vendor-sdk
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const sdkPackage = JSON.parse(await readFile(new URL('../node_modules/@colyseus/sdk/package.json', import.meta.url), 'utf8'));
const bundle = await readFile(new URL('../node_modules/@colyseus/sdk/dist/colyseus.js', import.meta.url), 'utf8');

const header =
    `// Colyseus SDK ${sdkPackage.version} (@colyseus/sdk, MIT), the browser build from\n` +
    `// node_modules/@colyseus/sdk/dist/colyseus.js. Do not edit: run \`npm run vendor-sdk\`\n` +
    `// in server/ to replace it. It defines globalThis.Colyseus.\n`;
const body = bundle.replace(/\n\/\/# sourceMappingURL=.*\s*$/, '\n');

const target = new URL('../../game/vendor/colyseus.js', import.meta.url);
await mkdir(new URL('.', target), { recursive: true });
await writeFile(target, header + body);
console.log(`game/vendor/colyseus.js: Colyseus SDK ${sdkPackage.version}`);
