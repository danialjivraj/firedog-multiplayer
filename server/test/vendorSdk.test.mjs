import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

describe("the game's copy of the Colyseus SDK", () => {
    it('is the version this server is tested with', async () => {
        const installed = JSON.parse(await readFile(new URL('../node_modules/@colyseus/sdk/package.json', import.meta.url), 'utf8')).version;
        const vendored = await readFile(new URL('../../game/vendor/colyseus.js', import.meta.url), 'utf8');

        assert.match(vendored, new RegExp(`^// Colyseus SDK ${installed.replace(/\./g, '\\.')} `), 'run `npm run vendor-sdk` in server/');
        assert.doesNotMatch(vendored, /sourceMappingURL/);
    });
});
