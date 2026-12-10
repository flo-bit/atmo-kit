/** The host gates around the save pipeline (spec §2.1, §2.7, §4.3) and the endpoint helpers. */
import { describe, expect, it, vi } from 'vitest';
import type { PageDocument, PageHost } from '../../lib/page/index.js';
import {
	FakeRepo,
	markStored,
	PageSaveError,
	parseSafeUrl,
	readLimited,
	readLimitedBytes,
	readBlobUrl,
	saveDocument,
	writeBlock
} from '../../lib/page/editor/core/index.js';

const did = 'did:plc:alice';
const SITE = 'page.atmo.site';
const PAGE = 'page.atmo.page';
const HOME = '3mfx2cccccc2d';
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const TILE = 'at://did:plc:257wekqxg4hyapkq6k47igmp/ing.dasl.masl/dino';

/** A new site of one page with one text card. */
function blankDoc(): PageDocument {
	return {
		did,
		origin: 'blank',
		site: { cid: null, value: { $type: SITE, home: `at://${did}/${PAGE}/${HOME}` } },
		pages: [
			{
				rkey: HOME,
				cid: null,
				value: {
					$type: PAGE,
					site: `at://${did}/${SITE}/self`,
					path: '/',
					sections: [
						{ id: 'hello', kind: 'leaf', content: { $type: 'page.atmo.content#text', text: 'Hi' } }
					]
				}
			}
		],
		tasks: [],
		deleted: []
	};
}

const writes = (repo: FakeRepo) =>
	repo.log.filter((call) => /^(putRecord|deleteRecord|uploadBlob)/.test(call));
const text = (doc: PageDocument) =>
	doc.pages[0].value.sections![0]!.content as { $type: string; text: string };

describe('gates', () => {
	it('a host without putRecord is read-only', async () => {
		const repo = new FakeRepo(did);
		const host = repo.host();
		const { result } = await saveDocument(
			{ ...host, repo: { ...host.repo, putRecord: undefined } },
			blankDoc()
		);
		expect(result.error).toMatchObject({ kind: 'blocked', reason: 'readOnly' });
		expect(writes(repo)).toEqual([]);
	});

	it.each([
		['false', () => false],
		['a rejection', () => Promise.reject(new Error('down'))],
		['an async false', async () => false]
	])('canWrite %s stops the save before anything is read or written', async (_name, canWrite) => {
		const repo = new FakeRepo(did);
		const { result } = await saveDocument(repo.host({ canWrite }), blankDoc());
		expect(result).toEqual({
			written: [],
			deleted: [],
			simplified: [],
			error: { kind: 'blocked', reason: 'canWrite', message: expect.any(String) }
		});
		expect(repo.log).toEqual([]);
	});

	it('canWrite is asked before each save', async () => {
		const repo = new FakeRepo(did);
		const canWrite = vi.fn(() => true);
		const host = repo.host({ canWrite });
		const { saved } = await saveDocument(host, blankDoc());
		await saveDocument(host, saved!);
		expect(canWrite).toHaveBeenCalledTimes(2);
	});

	it('nobody signed in, or someone else, cannot save', async () => {
		const repo = new FakeRepo(did);
		for (const viewer of [null, { did: 'did:plc:mallory' }]) {
			const { result } = await saveDocument(repo.host({ viewer }), blankDoc());
			expect(result.error).toMatchObject({ kind: 'blocked', reason: 'owner' });
		}
		expect(repo.log).toEqual([]);
	});

	it('a document of another account cannot be saved into the viewer’s repository', async () => {
		const repo = new FakeRepo(did);
		const doc = { ...blankDoc(), did: 'did:plc:mallory' };
		const { result } = await saveDocument(repo.host(), doc);
		expect(result.error).toMatchObject({ kind: 'blocked', reason: 'owner' });
		expect(writes(repo)).toEqual([]);
	});

	it('writeBlock is null for the owner of a writable host', async () => {
		expect(await writeBlock(new FakeRepo(did).host(), { did })).toBeNull();
	});
});

describe('repo on every write', () => {
	it('names the document’s repository on every putRecord, deleteRecord and uploadBlob', async () => {
		const repo = new FakeRepo(did);
		const host = repo.host();
		const seen: string[] = [];
		const spy = <T extends (...args: never[]) => unknown>(name: string, fn: T) =>
			(async (opts: { repo: string }) => {
				seen.push(`${name} ${opts.repo}`);
				return (fn as unknown as (o: unknown) => unknown)(opts);
			}) as unknown as T;
		host.repo.putRecord = spy('put', host.repo.putRecord!);
		host.repo.deleteRecord = spy('delete', host.repo.deleteRecord!);
		host.repo.uploadBlob = spy('upload', host.repo.uploadBlob!);

		const doc = blankDoc();
		doc.pages.push({
			rkey: '3mfx2cccccc3d',
			cid: null,
			value: { $type: PAGE, site: `at://${did}/${SITE}/self`, path: '/more', sections: [] }
		});
		doc.tasks.push({
			kind: 'uploadImage',
			page: HOME,
			node: 'hello',
			field: 'content.image',
			url: `data:image/png;base64,${btoa(String.fromCharCode(...PNG))}`
		});
		const first = await saveDocument(host, doc);
		expect(first.result.error).toBeUndefined();
		const next = structuredClone(first.saved!);
		next.deleted.push({ rkey: next.pages[1].rkey, cid: next.pages[1].cid });
		next.pages.pop();
		const second = await saveDocument(host, next);
		expect(second.result.error).toBeUndefined();
		expect(second.result.deleted).toEqual([`at://${did}/${PAGE}/3mfx2cccccc3d`]);
		expect(seen.length).toBeGreaterThanOrEqual(5);
		expect(seen.every((entry) => entry.endsWith(` ${did}`))).toBe(true);
		expect(seen.map((entry) => entry.split(' ')[0])).toEqual([
			'upload',
			'put',
			'put',
			'put',
			'delete'
		]);
	});

	it('every delete passes swapRecord', async () => {
		const repo = new FakeRepo(did);
		const host = repo.host();
		const deletes: unknown[] = [];
		const del = host.repo.deleteRecord!;
		host.repo.deleteRecord = async (opts) => (deletes.push(opts.swapRecord), del(opts));
		const doc = blankDoc();
		doc.pages.push({
			rkey: '3mfx2cccccc3d',
			cid: null,
			value: { $type: PAGE, site: `at://${did}/${SITE}/self`, path: '/more', sections: [] }
		});
		const { saved } = await saveDocument(host, doc);
		const cid = saved!.pages[1].cid;
		saved!.deleted.push({ rkey: '3mfx2cccccc3d', cid });
		saved!.pages.pop();
		await saveDocument(host, saved!);
		expect(deletes).toEqual([cid]);
	});

	it('a host whose viewer changed mid-save never gets a write for another repository', async () => {
		const repo = new FakeRepo(did);
		const host = repo.host();
		const put = host.repo.putRecord!;
		let calls = 0;
		host.repo.putRecord = async (opts) => {
			calls++;
			// The session switched accounts after the first write.
			host.viewer = { did: 'did:plc:mallory' };
			return put(opts);
		};
		const doc = blankDoc();
		doc.pages.push({
			rkey: '3mfx2cccccc3d',
			cid: null,
			value: { $type: PAGE, site: `at://${did}/${SITE}/self`, path: '/more', sections: [] }
		});
		const { result } = await saveDocument(host, doc);
		expect(calls).toBe(1);
		expect(result.error).toMatchObject({ kind: 'write' });
		expect(repo.get(SITE, 'self')).toBeUndefined();
	});
});

describe('a host without deleteRecord', () => {
	it('a save with a stored page to delete is refused before anything is written', async () => {
		const repo = new FakeRepo(did);
		const doc = blankDoc();
		doc.pages.push({
			rkey: '3mfx2cccccc3d',
			cid: null,
			value: { $type: PAGE, site: `at://${did}/${SITE}/self`, path: '/more', sections: [] }
		});
		const { saved } = await saveDocument(repo.host(), doc);
		const next = structuredClone(saved!);
		next.deleted.push({ rkey: '3mfx2cccccc3d', cid: next.pages[1].cid });
		next.pages.pop();
		(next.pages[0].value.sections![0].content as { text: string }).text = 'Edited';
		repo.log = [];
		const host = repo.host();
		const { result } = await saveDocument(
			{ ...host, repo: { ...host.repo, deleteRecord: undefined } },
			next
		);
		expect(result.error).toMatchObject({ kind: 'blocked', reason: 'readOnly' });
		expect(writes(repo)).toEqual([]);
		expect(repo.get(PAGE, '3mfx2cccccc3d')).toBeDefined();
	});

	it('a page removed before it was ever stored needs no deleteRecord', async () => {
		const repo = new FakeRepo(did);
		const { saved } = await saveDocument(repo.host(), blankDoc());
		const next = structuredClone(saved!);
		next.deleted.push({ rkey: '3mfx2cccccc3d', cid: null });
		const host = repo.host();
		const { result } = await saveDocument(
			{ ...host, repo: { ...host.repo, deleteRecord: undefined } },
			next
		);
		expect(result.error).toBeUndefined();
	});
});

describe('legacy sites (§2.7)', () => {
	const legacyRepo = () => {
		const repo = new FakeRepo(did);
		repo.seed('app.blento.page', 'blento.self', { name: 'Alice' });
		repo.seed('app.blento.card', '3card', { cardType: 'text', cardData: { text: 'Hi' } });
		return repo;
	};

	it('a repository with only app.blento.* records and no legacy hook: Save never writes site/self', async () => {
		const repo = legacyRepo();
		const { result } = await saveDocument(repo.host(), blankDoc());
		expect(result.error).toMatchObject({ kind: 'blocked', reason: 'legacy' });
		expect(repo.get(SITE, 'self')).toBeUndefined();
		expect(writes(repo)).toEqual([]);
		// The probe reads one record.
		expect(repo.log).toEqual(['listRecords app.blento.page']);
	});

	it('only cards (no page record) still count as legacy', async () => {
		const repo = new FakeRepo(did);
		repo.seed('app.blento.card', '3card', { cardType: 'text' });
		const { result } = await saveDocument(repo.host(), blankDoc());
		expect(result.error).toMatchObject({ reason: 'legacy' });
	});

	it('origin is not trusted: a "blank" document is probed', async () => {
		const repo = legacyRepo();
		const doc = { ...blankDoc(), origin: 'blank' as const };
		expect((await saveDocument(repo.host(), doc)).result.error).toMatchObject({ reason: 'legacy' });
	});

	it('a legacy document is refused without probing', async () => {
		const repo = new FakeRepo(did);
		const doc = { ...blankDoc(), origin: 'legacy' as const };
		expect((await saveDocument(repo.host(), doc)).result.error).toMatchObject({ reason: 'legacy' });
		expect(repo.log).toEqual([]);
	});

	it('a probe that fails writes nothing', async () => {
		const repo = legacyRepo();
		repo.fail = (call) => call.startsWith('listRecords');
		const { result } = await saveDocument(repo.host(), blankDoc());
		expect(result.error).toMatchObject({ kind: 'write' });
		expect(writes(repo)).toEqual([]);
	});

	it('with host.legacy the site is created over the legacy records, which stay', async () => {
		const repo = legacyRepo();
		const host = repo.host({ legacy: { migrate: async () => blankDoc() } });
		const { result } = await saveDocument(host, { ...blankDoc(), origin: 'legacy' });
		expect(result.error).toBeUndefined();
		expect(repo.get(SITE, 'self')).toBeDefined();
		expect(repo.get('app.blento.page', 'blento.self')).toEqual({ name: 'Alice' });
	});

	it('a stored site is not probed', async () => {
		const repo = legacyRepo();
		const { saved } = await saveDocument(
			repo.host({ legacy: { migrate: async () => blankDoc() } }),
			{
				...blankDoc(),
				origin: 'legacy'
			}
		);
		repo.log = [];
		text(saved!).text = 'Edited';
		const { result } = await saveDocument(repo.host(), saved!);
		expect(result.error).toBeUndefined();
		expect(repo.log.some((call) => call.startsWith('listRecords'))).toBe(false);
	});
});

describe('checks with the host', () => {
	it('forbiddenRecords: a placeholder tile is never written', async () => {
		const repo = new FakeRepo(did);
		const doc = blankDoc();
		doc.pages[0].value.sections![0]!.content = {
			$type: 'page.atmo.content#tile',
			uri: TILE
		} as never;
		const host = repo.host({ forbiddenRecords: (uri) => uri === TILE });
		const { result } = await saveDocument(host, doc);
		expect(result.error).toMatchObject({ kind: 'invalid' });
		expect(writes(repo)).toEqual([]);
		// Without the hook the same record is fine.
		expect((await saveDocument(repo.host(), doc)).result.error).toBeUndefined();
	});
});

describe('the save as the editor sees it', () => {
	it('returns written URIs, the saved document, and leaves the input unchanged', async () => {
		const repo = new FakeRepo(did);
		const doc = blankDoc();
		const before = JSON.stringify(doc);
		const { result, saved } = await saveDocument(repo.host(), doc);
		expect(result).toEqual({
			written: [`at://${did}/${PAGE}/${HOME}`, `at://${did}/${SITE}/self`],
			deleted: [],
			simplified: []
		});
		expect(JSON.stringify(doc)).toBe(before);
		expect(saved!.site.cid).toBe(repo.records.get(`${SITE}/self`)!.cid);
		expect(saved!.pages[0].cid).toBe(repo.records.get(`${PAGE}/${HOME}`)!.cid);
	});

	it('an edit made to the document while the save writes is pending', async () => {
		const repo = new FakeRepo(did);
		const doc = blankDoc();
		const host = repo.host();
		const put = host.repo.putRecord!;
		host.repo.putRecord = async (opts) => {
			text(doc).text = 'Typed during the save';
			return put(opts);
		};
		const { result } = await saveDocument(host, doc);
		expect(result.pending).toBe(true);
		expect(JSON.stringify(repo.get(PAGE, HOME))).not.toContain('Typed during');
	});

	it('a failed swap is a conflict naming the page; Overwrite saves over it with swapTo', async () => {
		const repo = new FakeRepo(did);
		const host = repo.host();
		const { saved } = await saveDocument(host, blankDoc());
		markStored(saved!);
		const theirs = repo.seed(PAGE, HOME, { ...saved!.pages[0].value, title: 'Theirs' });
		text(saved!).text = 'Mine';
		const { result } = await saveDocument(host, saved!);
		expect(result.error).toMatchObject({ kind: 'conflict', pages: [HOME], site: false });
		expect(repo.get(PAGE, HOME)).toMatchObject({ title: 'Theirs' });

		const again = await saveDocument(host, saved!, { swapTo: { [`${PAGE}/${HOME}`]: theirs } });
		expect(again.result.error).toBeUndefined();
		expect(JSON.stringify(repo.get(PAGE, HOME))).toContain('Mine');
	});

	it('a site record written elsewhere is a site conflict', async () => {
		const repo = new FakeRepo(did);
		repo.seed(SITE, 'self', { $type: SITE, home: `at://${did}/${PAGE}/${HOME}` });
		const { result } = await saveDocument(repo.host(), blankDoc());
		expect(result.error).toMatchObject({ kind: 'conflict', site: true });
		expect(writes(repo)).toEqual([]);
	});

	it('a host’s 409 is a conflict; a PageSaveError’s message is shown', async () => {
		const repo = new FakeRepo(did);
		const host = repo.host();
		host.repo.putRecord = async () => {
			throw Object.assign(new Error('Conflict'), { status: 409 });
		};
		expect((await saveDocument(host, blankDoc())).result.error).toMatchObject({
			kind: 'conflict'
		});
		host.repo.putRecord = async () => {
			throw new PageSaveError('Your PDS is read-only today.');
		};
		expect((await saveDocument(host, blankDoc())).result.error).toEqual({
			kind: 'write',
			message: 'Your PDS is read-only today.'
		});
	});

	it('afterSave gets the result when something was written; its errors are ignored', async () => {
		const repo = new FakeRepo(did);
		const afterSave = vi.fn(() => {
			throw new Error('refresh failed');
		});
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const { result, saved } = await saveDocument(repo.host({ afterSave }), blankDoc());
		expect(result.error).toBeUndefined();
		expect(afterSave).toHaveBeenCalledWith(result);
		markStored(saved!);
		await saveDocument(repo.host({ afterSave }), saved!);
		expect(afterSave).toHaveBeenCalledTimes(1);
		warn.mockRestore();
	});
});

describe('without optional hooks', () => {
	it('an external image stays a link; the save goes on and lists it', async () => {
		const repo = new FakeRepo(did);
		const doc = blankDoc();
		doc.pages[0].value.sections![0] = {
			id: 'link',
			kind: 'leaf',
			content: { $type: 'page.atmo.content#link', uri: 'https://example.com/', title: 'Ex' },
			presentation: { $type: 'page.atmo.presentation#image' }
		} as never;
		doc.tasks.push({
			kind: 'uploadImage',
			page: HOME,
			node: 'link',
			field: 'content.image',
			url: 'https://example.com/og.png'
		});
		const { result } = await saveDocument(repo.host(), doc);
		expect(result.error).toBeUndefined();
		expect(result.simplified).toMatchObject([{ reason: 'the image could not be fetched' }]);
		expect(repo.get(PAGE, HOME)!.sections).toEqual([
			{
				id: 'link',
				kind: 'leaf',
				content: { $type: 'page.atmo.content#link', uri: 'https://example.com/', title: 'Ex' }
			}
		]);
	});

	it('a stored own blob without copyOwnBlob is skipped as missing', async () => {
		const repo = new FakeRepo(did);
		const doc = blankDoc();
		doc.tasks.push({
			kind: 'reuploadBlob',
			page: HOME,
			node: 'hello',
			field: 'content.image',
			cid: 'bafkreiabc',
			mimeType: 'application/xml'
		});
		const { result } = await saveDocument(repo.host(), doc);
		expect(result.simplified[0].reason).toContain('(missing)');
	});

	it('fetchExternal and prepare are used when the host has them', async () => {
		const repo = new FakeRepo(did);
		const doc = blankDoc();
		doc.tasks.push({
			kind: 'uploadImage',
			page: HOME,
			node: 'hello',
			field: 'content.image',
			url: 'https://example.com/a.png'
		});
		const host = repo.host();
		host.images = {
			...host.images,
			fetchExternal: async (url) =>
				url === 'https://example.com/a.png' ? new Blob([PNG], { type: 'image/png' }) : null,
			prepare: async (image) => ({ bytes: image, aspectRatio: { width: 2, height: 1 } })
		};
		const { result } = await saveDocument(host, doc);
		expect(result.simplified).toEqual([]);
		expect(repo.log).toContain('uploadBlob image/png');
	});

	it('a resolveHandle task without a resolver stops the save before any write', async () => {
		const repo = new FakeRepo(did);
		const doc = blankDoc();
		doc.pages[0].value.sections![0] = {
			id: 'post',
			kind: 'leaf',
			content: { $type: 'page.atmo.content#recordRef', uri: 'at://bob.test/app.bsky.feed.post/3k' }
		} as never;
		doc.tasks.push({
			kind: 'resolveHandle',
			page: HOME,
			node: 'post',
			field: 'content.uri',
			uri: 'at://bob.test/app.bsky.feed.post/3k'
		});
		const { result } = await saveDocument(repo.host(), doc);
		expect(result.error).toMatchObject({ kind: 'task' });
		expect(writes(repo)).toEqual([]);
		const resolved = await saveDocument(repo.host(), doc, {
			resolveHandle: async () => 'did:plc:bob'
		});
		expect(resolved.result.error).toBeUndefined();
		expect(JSON.stringify(repo.get(PAGE, HOME))).toContain(
			'at://did:plc:bob/app.bsky.feed.post/3k'
		);
	});
});

describe('blob: URLs', () => {
	it('are read in this runtime, typed by their bytes, and never sent to a hook', async () => {
		const url = URL.createObjectURL(new Blob([PNG], { type: 'text/plain' }));
		expect(await readBlobUrl(url)).toEqual({ bytes: PNG, mimeType: 'image/png' });
		const junk = URL.createObjectURL(new Blob(['<html>']));
		expect(await readBlobUrl(junk)).toBeNull();
		expect(await readBlobUrl('https://example.com/a.png')).toBeNull();

		const repo = new FakeRepo(did);
		const doc = blankDoc();
		doc.tasks.push({ kind: 'uploadImage', page: HOME, node: 'hello', field: 'content.image', url });
		const host = repo.host();
		const fetchExternal = vi.fn(async () => null);
		host.images = { ...host.images, fetchExternal };
		const { result } = await saveDocument(host, doc);
		expect(result.simplified).toEqual([]);
		expect(fetchExternal).not.toHaveBeenCalled();
		expect(repo.log).toContain('uploadBlob image/png');
	});
});

describe('parseSafeUrl', () => {
	it.each([
		'https://example.com/a.png',
		'http://example.com/',
		'https://cdn.example.co.uk:8443/x?y=1'
	])('accepts %s', (url) => {
		expect(parseSafeUrl(url).href).toBe(new URL(url).href);
	});

	it.each([
		'ftp://example.com/',
		'javascript:alert(1)',
		'data:image/png;base64,AAAA',
		'file:///etc/passwd',
		'https://user:pw@example.com/',
		'http://localhost/',
		'http://a.localhost/',
		'http://printer.local/',
		'http://db.internal/',
		'http://example.com./',
		'http://127.0.0.1/',
		'http://10.1.2.3/',
		'http://172.16.0.1/',
		'http://192.168.1.1/',
		'http://169.254.169.254/latest/meta-data',
		'http://100.64.0.1/',
		'http://0.0.0.0/',
		'http://224.0.0.1/',
		'http://[::1]/',
		'http://[fd00::1]/',
		'not a url'
	])('refuses %s', (url) => {
		expect(() => parseSafeUrl(url)).toThrow();
	});
});

describe('readLimited', () => {
	it('reads a body within the limit', async () => {
		expect(await readLimited(new Response('hello'), 10)).toBe('hello');
		expect(await readLimitedBytes(new Response(PNG), 100)).toEqual(PNG);
	});

	it('refuses a body by its content-length, without reading it', async () => {
		const cancel = vi.fn();
		const body = new ReadableStream({ pull: () => {}, cancel });
		const response = new Response(body, { headers: { 'content-length': String(50_000_000) } });
		await expect(readLimited(response, 20_480)).rejects.toThrow('larger than 20480 bytes');
		expect(cancel).toHaveBeenCalled();
	});

	it('stops reading a streamed body past the limit', async () => {
		let sent = 0;
		const chunk = new TextEncoder().encode('x'.repeat(4096));
		const body = new ReadableStream<Uint8Array>({
			pull(controller) {
				sent++;
				controller.enqueue(chunk);
			}
		});
		await expect(readLimitedBytes(new Response(body), 20_480)).rejects.toThrow('larger than');
		expect(sent).toBeLessThan(10);
	});

	it('gives up on a body slower than the deadline', async () => {
		const body = new ReadableStream<Uint8Array>({
			start(controller) {
				controller.enqueue(new TextEncoder().encode('{"id":'));
			}
		});
		const deadline = new AbortController();
		const read = readLimited(new Response(body), 20_480, deadline.signal);
		setTimeout(() => deadline.abort(), 20);
		await expect(read).rejects.toThrow('timed out');
	});
});

describe('FakeRepo.host', () => {
	it('refuses a write to another repository, as a PDS does', async () => {
		const host: PageHost = new FakeRepo(did).host();
		await expect(
			host.repo.putRecord!({
				repo: 'did:plc:mallory',
				collection: SITE,
				rkey: 'self',
				record: {},
				swapRecord: null
			})
		).rejects.toThrow('Not this repository');
	});
});
