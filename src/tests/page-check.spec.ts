/**
 * The record checks (`check.ts` in Blento's write step) and the record-key rule (`guard.ts`),
 * with the expectations they had in Blento's `write.test.ts`.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
	PAGE,
	SITE,
	isSafeSvg,
	isSafeUri,
	isValidRecordKey,
	pageIssues,
	recordIssues,
	siteIssues,
	validateRecord
} from '../lib/page/index.js';

const did = 'did:plc:alice';
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><path d="M0 0h1v1z"/></svg>';
const HOSTILE_SVG =
	'<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>1</script></svg>';

describe('checks', () => {
	it('accepts only safe link schemes', () => {
		for (const uri of [
			'https://a.example/',
			'http://a.example/',
			'mailto:a@b.example',
			'tel:+123'
		]) {
			expect(isSafeUri(uri)).toBe(true);
		}
		for (const uri of [
			'javascript:alert(1)',
			' JaVaScRiPt:alert(1)',
			'java\nscript:alert(1)',
			'data:text/html,x',
			'data:text/vcard,x',
			'vbscript:x',
			'file:///etc/passwd',
			'blob:https://a.example/x',
			'intent://x',
			'at://did:plc:a/page.atmo.page/3k',
			'//host/path',
			'',
			7
		]) {
			expect(isSafeUri(uri), String(uri)).toBe(false);
		}
		expect(isSafeUri('data:text/vcard;charset=utf-8,BEGIN', { vcard: true })).toBe(true);
		expect(isSafeUri('at://did:plc:a/page.atmo.page/3k', { at: true })).toBe(true);
	});

	it('lets a link keep an app link, and nothing more', () => {
		expect(isSafeUri('bitchat://geohash/c23nbgc')).toBe(false);
		expect(isSafeUri('bitchat://geohash/c23nbgc', { app: true })).toBe(true);
		for (const uri of [
			'javascript:alert(1)',
			'JaVaScRiPt:alert(1)',
			' javascript:alert(1)',
			'\tjavascript:alert(1)',
			'java\tscript:alert(1)',
			'javascript%3Aalert(1)',
			'data:text/html,x',
			'vbscript:x',
			'file:///etc/passwd',
			'blob:https://a.example/x',
			// Stored only exactly as `migrate()` keeps it: no whitespace or control characters.
			' bitchat://geohash/c23nbgc',
			'bitchat://geo\nhash'
		]) {
			expect(isSafeUri(uri, { app: true }), uri).toBe(false);
		}
		const page = (uri: string) => ({
			$type: 'page.atmo.page',
			site: `at://${did}/page.atmo.site/self`,
			path: '/',
			sections: [
				{
					id: 'grid',
					kind: 'container',
					layout: { $type: 'page.atmo.layout#flow' },
					children: [{ id: 'a', kind: 'leaf', content: { $type: 'page.atmo.content#link', uri } }]
				}
			]
		});
		expect(pageIssues(page('bitchat://geohash/c23nbgc'), did)).toEqual([]);
		expect(pageIssues(page('JaVaScRiPt:alert(1)'), did)).not.toEqual([]);
	});

	it('accepts drawings and plain SVGs, refuses anything active', () => {
		expect(isSafeSvg(SVG)).toBe(true);
		expect(isSafeSvg('<svg><use href="#a"/><path fill="url(#g)"/></svg>')).toBe(true);
		// Prefixed elements as such are fine (what editors write), as are other namespaces.
		expect(
			isSafeSvg(
				'<svg xmlns="http://www.w3.org/2000/svg" xmlns:svg="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"><svg:g inkscape:label="a"><svg:use xlink:href="#a"/></svg:g></svg>'
			)
		).toBe(true);
		for (const svg of [
			HOSTILE_SVG,
			'<svg><script>alert(1)</script></svg>',
			'<svg><a href="javascript:alert(1)">x</a></svg>',
			'<svg><a xlink:href="java&#x09;script:alert(1)">x</a></svg>',
			'<svg><image href="https://tracker.example/pixel.png"/></svg>',
			'<svg><foreignObject><iframe src="x"/></foreignObject></svg>',
			'<svg><style>@import url(https://x.example/a.css);</style></svg>',
			'<svg><rect fill="url(https://x.example/a.svg#p)"/></svg>',
			'<svg><set attributeName="href" to="javascript:alert(1)"/></svg>',
			'<svg onclick = "x()"></svg>',
			// Namespace prefixes: these are the same elements.
			'<svg xmlns="http://www.w3.org/2000/svg" xmlns:s="http://www.w3.org/2000/svg"><s:script>alert(1)</s:script></svg>',
			'<svg xmlns="http://www.w3.org/2000/svg" xmlns:h="http://www.w3.org/1999/xhtml"><h:iframe src="x"/></svg>',
			'<svg xmlns:any.pre-fix_1="http://www.w3.org/2000/svg"><any.pre-fix_1:foreignObject/></svg>',
			'<svg xmlns:é="http://www.w3.org/2000/svg"><é:script/></svg>',
			'<svg xmlns:s="http://www.w3.org/2000/svg"><s:animateTransform/></svg>',
			// XHTML under a prefix or as the default, also with the namespace spelled in references.
			'<svg xmlns:h="http://www.w3.org/1999/xhtml"><h:img src="https://tracker.example/p.png"/></svg>',
			"<svg xmlns:h = 'http://www.w3.org/1999/xhtm&#x6c;'><h:body>x</h:body></svg>",
			'<svg><div xmlns="http://www.w3.org/1999/xhtm&#108;">x</div></svg>',
			'<!DOCTYPE svg [<!ENTITY x "y">]><svg>&x;</svg>',
			'<html><body>not svg</body></html>'
		]) {
			expect(isSafeSvg(svg), svg).toBe(false);
		}
	});
});

describe('the key rule and the server checks', () => {
	it('refuses what the server should never accept', () => {
		// Blento's `atmoWriteRefusal`, without its `allowed` switch (that one is the app's).
		const bundle = JSON.parse(
			readFileSync(new URL('../lib/page/fixtures/linktree/bundle.json', import.meta.url), 'utf8')
		);
		const owner: string = bundle.did;
		const [site, page] = bundle.records as { uri: string; value: Record<string, unknown> }[];
		const rkey = page.uri.split('/').pop()!;
		const refused = (input: { collection: string; rkey: string; record: unknown; did: string }) =>
			!isValidRecordKey(input.collection, input.rkey) ||
			recordIssues(input.collection, input.record, input.did).length > 0;
		const ok = { did: owner, collection: PAGE, rkey, record: page.value };
		expect(refused(ok)).toBe(false);
		expect(refused({ ...ok, rkey: 'self' })).toBe(true);
		expect(refused({ ...ok, collection: SITE, rkey: 'other', record: site.value })).toBe(true);
		expect(refused({ ...ok, record: { ...page.value, sections: 'nope' } })).toBe(true);
		expect(refused({ ...ok, did: 'did:plc:mallory' })).toBe(true);
		expect(refused({ ...ok, collection: SITE, rkey: 'self', record: site.value })).toBe(false);
		expect(refused({ ...ok, collection: 'app.blento.card' })).toBe(true);
		expect(pageIssues(page.value, owner)).toEqual([]);
		expect(siteIssues(site.value, owner)).toEqual([]);
	});

	it('refuses records the host forbids', () => {
		const tile = 'at://did:plc:257wekqxg4hyapkq6k47igmp/ing.dasl.masl/dino';
		const page = {
			$type: PAGE,
			site: `at://${did}/${SITE}/self`,
			sections: [{ id: 'a', kind: 'leaf', content: { $type: 'page.atmo.content#tile', uri: tile } }]
		};
		expect(pageIssues(page, did)).toEqual([]);
		expect(
			pageIssues(page, did, { forbiddenRecords: (uri) => uri === tile }).map((i) => i.path)
		).toEqual(['sections.0.content.uri']);
	});

	it('refuses at:space URIs where the format stores AT URIs', () => {
		const space = 'at:space/did:plc:alice/page.atmo.page/3kxyz2aaaaaa2';
		expect(validateRecord({ $type: SITE, home: space }).map((issue) => issue.path)).toEqual([
			'home'
		]);
		const page = (content: object) => ({
			$type: PAGE,
			site: `at://${did}/${SITE}/self`,
			sections: [{ id: 'a', kind: 'leaf', content }]
		});
		expect(
			validateRecord(page({ $type: 'page.atmo.content#recordRef', uri: space })).map(
				(issue) => issue.path
			)
		).toEqual(['sections.0.content.uri']);
		expect(validateRecord(page({ $type: 'page.atmo.content#link', uri: space }))).toEqual([]);
		expect(isSafeUri(space, { at: true })).toBe(false);
		expect(pageIssues(page({ $type: 'page.atmo.content#link', uri: space }), did)).not.toEqual([]);
	});
});
