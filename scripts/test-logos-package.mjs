import assert from 'node:assert/strict';
import test from 'node:test';
import * as logos from '@atmo-dev/kit/logos-data';

test('logo metadata is usable in plain Node and IDs are stable lookup keys', () => {
	assert.match(import.meta.resolve('@atmo-dev/kit/logos'), /\/dist\/logos\.js$/);
	assert.equal(logos.atmoPage.name, 'atmo.page');
	assert.notEqual(logos.mu.src, logos.eurosky.src);
	for (const [key, logo] of Object.entries(logos)) {
		assert.equal(logo.id, key);
		assert.ok(logo.name);
		assert.match(logo.src, /^data:image\/svg\+xml,/);
		if (!logo.hasColor) assert.equal(logo.src, logo.mono);
	}
});
