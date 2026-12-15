import { afterEach, expect, it, vi } from 'vitest';
import { parsePlyrLink, readPlyr } from '../lib/plyr-data.js';
import { delivery } from '../lib/plyr/api.js';
import { playback873, track873 } from './plyr-873.js';
import { URL_HANDLERS } from '../lib/page/cards/pure/urls.js';

const plc = 'abcdefghijklmnopqrstuvwx';
const id = `trk_${plc}.abc`;
const url = `https://plyr.fm/track/${id}`;
const record = { uri: `at://did:plc:${plc}/fm.plyr.track/abc`, cid: 'revision' };
const raw = {
	object: 'track',
	id,
	record,
	metadata: { title: 'Wind', artist_name: 'Spring' },
	access: { visibility: 'public', in_discovery: true, gate: null, space_uri: null },
	moderation: { self_labels: [], account_labels: [], operator_labels: [] },
	media: { artwork: { url: 'https://example.org/untrusted' } }
};
function responses(...values: unknown[]) {
	const fetch = vi.fn(async () => Response.json(values.shift()));
	vi.stubGlobal('fetch', fetch);
	return fetch;
}
afterEach(() => vi.unstubAllGlobals());

it('matches page and embed links without forwarding parameters or accepting other hosts', async () => {
	const fetch = responses();
	expect(parsePlyrLink(url + '?autoplay=1')?.uri).toBe(record.uri);
	expect(URL_HANDLERS['plyr-fm'].from(url)).toEqual({ href: `https://plyr.fm/embed/track/${id}` });
	expect(parsePlyrLink('https://plyr.fm/embed/track/32')?.legacyId).toBe('32');
	expect(parsePlyrLink('https://plyr.fm/u/name/album/title')?.embed).toBe(
		'https://plyr.fm/embed/album/name/title'
	);
	expect(parsePlyrLink('https://plyr.fm/playlist/ab-f1')?.embed).toBe(
		'https://plyr.fm/embed/playlist/ab-f1'
	);
	for (const source of [
		'https://notplyr.fm/track/1',
		'https://plyr.fm@evil.test/track/1',
		'https://plyr.fm/track/1/more',
		'https://plyr.fm/playlist/ab-f1'
	])
		await expect(readPlyr(source)).rejects.toThrow();
	expect(fetch).not.toHaveBeenCalled();
});

it('uses only public, listed, unlabelled members and separates playback from metadata', async () => {
	const members = [
		raw,
		{ ...raw, access: { ...raw.access, gate: { type: 'supporters' } } },
		{ ...raw, moderation: { operator_labels: ['hide'] } }
	].map((track) => ({ availability: 'available', track }));
	const fetch = responses({
		object: 'album',
		metadata: { name: 'Spring' },
		record: { uri: `at://did:plc:${plc}/fm.plyr.list/abc` },
		members
	});
	const result = await readPlyr(`https://plyr.fm/album/alb_${plc}.abc`);
	expect(result.tracks).toHaveLength(1);
	expect(result.tracks[0].artwork).toBeUndefined();
	expect(fetch).toHaveBeenCalledExactlyOnceWith(
		expect.stringMatching(/^https:\/\/api\.plyr\.fm\/xrpc\/fm\.plyr\.unspecced\.getAlbum\?/),
		expect.objectContaining({ credentials: 'omit', redirect: 'error' })
	);
});

it('distinguishes provider-only legacy delivery from denial or stale metadata', async () => {
	const provider = {
		object: 'playback',
		record,
		authorization: { audience: 'anonymous', status: 'granted' },
		availability: {
			status: 'available',
			space: null,
			delivery: {
				source: 'authored_record',
				integrity: 'unverified',
				media_type: 'wav',
				url: 'https://audio.plyr.fm/audio/fixture.wav'
			}
		}
	};
	const fetch = responses(
		{ ...raw, legacy_id: 873 },
		provider,
		{ ...provider, authorization: { status: 'denied' } },
		{ ...provider, record: { ...record, cid: 'other' } }
	);
	const item = await readPlyr('https://plyr.fm/track/873');
	expect(item.href).toBe('https://plyr.fm/track/873');
	expect(item.tracks[0].href).toBe(url);
	const play = () => delivery(item.tracks[0], new AbortController().signal);
	await expect(play()).resolves.toBeNull();
	await expect(play()).rejects.toThrow();
	await expect(play()).rejects.toThrow();
	expect(fetch).toHaveBeenNthCalledWith(
		1,
		expect.stringContaining('getTrack?legacyId=873'),
		expect.anything()
	);
	expect(fetch).toHaveBeenNthCalledWith(
		2,
		expect.stringContaining('getPlayback?uri=' + encodeURIComponent(record.uri)),
		expect.anything()
	);
});

it('allows authorized legacy storage, not arbitrary authored URLs or mismatched formats', async () => {
	const { availability } = playback873;
	const { url } = availability.delivery;
	const candidate = (patch: Record<string, unknown>) => ({
		...playback873,
		availability: { ...availability, delivery: { ...availability.delivery, ...patch } }
	});
	const badUrls = [
		url.replace('https:', 'http:'),
		url.replace('audio.plyr.fm', 'audio.plyr.fm.example.org'),
		url.replace('audio.plyr.fm', 'pds.example.org'),
		url.replace('audio.plyr.fm', 'user:pass@audio.plyr.fm'),
		url.replace('audio.plyr.fm', 'audio.plyr.fm:443'),
		url.replace('/audio/', '/audio/../audio/'),
		url.replace('/audio/', '/blob/'),
		url + '?x=1',
		url + '#x',
		url + '.html',
		url.replace('.wav', '.mp3'),
		url.replace('ef4d', '%65f4d')
	];
	const blocked = [
		...badUrls.map((url) => candidate({ url })),
		candidate({ media_type: 'video/mp4' }),
		candidate({ media_type: 'audio/mp3' }),
		{ ...playback873, track_id: 'trk_other' },
		{ ...playback873, authorization: undefined },
		{ ...playback873, authorization: { audience: 'account', status: 'granted' } },
		{ ...playback873, availability: { ...availability, space: undefined } }
	];
	const mp3 = url.replace('.wav', '.mp3');
	responses(
		track873,
		playback873,
		candidate({ media_type: 'audio/wav' }),
		candidate({ url: mp3, media_type: 'audio/mpeg' }),
		...blocked
	);
	const [song] = (await readPlyr('https://plyr.fm/track/873')).tracks;
	const play = () => delivery(song, new AbortController().signal);
	await expect(play()).resolves.toBe(url);
	await expect(play()).resolves.toBe(url);
	await expect(play()).resolves.toBe(mp3);
	for (let i = 0; i < blocked.length; i++) await expect(play()).resolves.toBeNull();
});

it('rejects changed or gated legacy records before media loading', async () => {
	const { availability, record } = playback873;
	const invalid = [
		{ ...playback873, record: { ...record, uri: record.uri + 'x' } },
		{ ...playback873, record: { ...record, cid: 'changed' } },
		{ ...playback873, authorization: { audience: 'anonymous', status: 'denied' } },
		{ ...playback873, availability: { ...availability, space: { uri: 'at://private' } } },
		{ ...playback873, availability: { ...availability, status: 'gated' } },
		{ ...playback873, availability: { ...availability, status: 'preparing' } },
		{
			...playback873,
			availability: {
				...availability,
				delivery: { ...availability.delivery, integrity: 'verified_blob_cid' }
			}
		}
	];
	const restricted = [
		{ visibility: 'unlisted' },
		{ visibility: 'private' },
		{ in_discovery: false },
		{ gate: { type: 'supporters' } },
		{ space_uri: 'at://private' }
	];
	responses(
		track873,
		...invalid,
		...restricted.map((access) => ({ ...track873, access: { ...track873.access, ...access } }))
	);
	const read = () => readPlyr('https://plyr.fm/track/873');
	const [song] = (await read()).tracks;
	for (let i = 0; i < invalid.length; i++)
		await expect(delivery(song, new AbortController().signal)).rejects.toThrow();
	for (let i = 0; i < restricted.length; i++) await expect(read()).rejects.toThrow();
});

it('only accepts verified public delivery matching the record revision', async () => {
	const media = {
		url: 'https://media.plyr.fm/audio/cid',
		source: 'verified_delivery',
		integrity: 'verified_blob_cid',
		media_type: 'audio/mpeg'
	};
	const availability = { status: 'available', delivery: media };
	const ok = { object: 'playback', record, availability };
	responses(
		raw,
		ok,
		{ ...ok, record: { ...record, cid: 'changed' } },
		{ ...ok, availability: { ...availability, status: 'gated' } },
		{
			...ok,
			availability: { ...availability, delivery: { ...media, url: 'https://evil.test/audio/cid' } }
		}
	);
	const song = (await readPlyr(url)).tracks[0];
	const play = () => delivery(song, new AbortController().signal);
	await expect(play()).resolves.toBe(media.url);
	for (let i = 0; i < 3; i++) await expect(play()).rejects.toThrow();
});
