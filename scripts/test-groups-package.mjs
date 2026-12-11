import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

// The actual public, built entry point in plain Node: no Vite aliases, Svelte loader or DOM.
import {
	groupTabs,
	groupJoinPolicyText,
	sortGroupMembers,
	groupBadgeRoles,
	isGroupWebsite
} from '@atmo-dev/kit/groups-data';

test('group helpers are usable on the server through the published export', () => {
	assert.deepEqual(groupTabs(['articles', 'posts']), ['posts', 'articles', 'about', 'members']);
	assert.deepEqual(groupTabs(['photos', 'events']), ['events', 'photos', 'about', 'members']);
	assert.deepEqual(groupTabs(['chat', 'articles', 'forum']), [
		'articles',
		'forum',
		'chat',
		'about',
		'members'
	]);
	assert.equal(groupJoinPolicyText('approval'), 'Admins approve new members');
	const sorted = sortGroupMembers([
		{ person: { did: 'did:plc:b', name: 'B' }, roles: ['member'] },
		{ person: { did: 'did:plc:a', name: 'A' }, roles: ['member', 'admin'] }
	]);
	assert.equal(sorted[0].person.did, 'did:plc:a');
	assert.deepEqual(groupBadgeRoles(sorted[0]), ['admin']);
	assert.ok(isGroupWebsite('') && isGroupWebsite('https://example.com/walkers'));
	assert.ok(!isGroupWebsite('javascript:alert(1)') && !isGroupWebsite('example.com'));
});

test('group data imports never pull in components or styles', () => {
	const source = readFileSync(new URL('../dist/groups-data.js', import.meta.url), 'utf8');
	assert.doesNotMatch(source, /\.svelte|\.css|bits-ui/);
});

test('the group components are packaged', () => {
	for (const name of [
		'GroupHeader',
		'GroupMembers',
		'GroupJoinButton',
		'GroupAboutEditor',
		'GroupTabSettings',
		'GroupInviteForm',
		'GroupPostActions',
		'GroupGalleries',
		'GroupGalleryEditor'
	])
		assert.ok(existsSync(new URL(`../dist/groups/${name}.svelte`, import.meta.url)));
});
