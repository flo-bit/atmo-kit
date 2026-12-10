/**
 * An in-memory repository for tests of the save pipeline and of hosts: records with
 * `swapRecord`, and blobs the way the reference PDS keeps them (the CID is the hash of the bytes;
 * a CID it already has keeps the type it was first stored with). Moved from Blento's
 * `write/fake-repo.ts`; `host()` adds a `PageHost` over it with no optional hook set.
 */
import type { PageHost } from '../../types/host.js';
import type { BlobRef, RepoRecord } from '../../types/records.js';
import { blobCid, prepareCopy, type Bytes } from './blob.js';
import type { RepoIO } from './save.js';
import { WriteError, copyRefusalFor, type WriteIO } from './tasks.js';

type Data = Record<string, unknown>;

export class FakeRepo implements WriteIO, RepoIO {
	records = new Map<string, { cid: string; value: Data }>();
	blobs = new Map<string, Bytes>();
	/** Every call, in order: `resolveHandle alice.test`, `putRecord page.atmo.site/self`, … */
	log: string[] = [];
	handles: Record<string, string> = {};
	/** External images `fetchImage` returns. */
	web: Record<string, Bytes> = {};
	/** Return true to make a call fail the way an unreachable server does. */
	fail: (call: string) => boolean = () => false;
	private clock = 0;

	constructor(public did: string) {}

	private call(name: string): void {
		this.log.push(name);
		if (this.fail(name)) throw new WriteError('write', `${name} failed`);
	}

	seed(collection: string, rkey: string, value: Data): string {
		const cid = blobCid(new TextEncoder().encode(JSON.stringify(value)));
		this.records.set(`${collection}/${rkey}`, { cid, value: structuredClone(value) });
		return cid;
	}

	seedBlob(bytes: Uint8Array, mimeType: string): BlobRef {
		const cid = blobCid(bytes);
		if (!this.blobs.has(cid)) this.blobs.set(cid, { bytes, mimeType });
		return { $type: 'blob', ref: { $link: cid }, mimeType, size: bytes.length } as BlobRef;
	}

	get(collection: string, rkey: string): Data | undefined {
		return this.records.get(`${collection}/${rkey}`)?.value;
	}

	async resolveHandle(handle: string) {
		this.call(`resolveHandle ${handle}`);
		return this.handles[handle] ?? null;
	}

	async fetchImage(url: string) {
		this.call(`fetchImage ${url}`);
		return this.web[url] ?? null;
	}

	async prepareImage(image: Bytes) {
		return { ...image, aspectRatio: { width: 4, height: 3 } };
	}

	async uploadBlob(image: Bytes) {
		this.call(`uploadBlob ${image.mimeType}`);
		return this.seedBlob(image.bytes, image.mimeType);
	}

	async copyOwnBlob(cid: string, as: 'image' | 'video') {
		try {
			this.call(`copyOwnBlob ${as}`);
		} catch (err) {
			// As Blento's connection does: a server that failed on a video keeps the link.
			const refused = copyRefusalFor(Object.assign(err as Error, { status: 500 }), as);
			if (!refused) throw err;
			return { refused };
		}
		const blob = this.blobs.get(cid);
		if (!blob) return { refused: 'missing' as const };
		const prepared = prepareCopy(blob.bytes, as);
		if ('refused' in prepared) return prepared;
		return this.seedBlob(prepared.bytes, prepared.mimeType);
	}

	async recordCid(collection: string, rkey: string) {
		this.call(`recordCid ${collection}/${rkey}`);
		return this.records.get(`${collection}/${rkey}`)?.cid ?? null;
	}

	async putRecord(input: {
		collection: string;
		rkey: string;
		record: Data;
		swapRecord: string | null;
	}) {
		const key = `${input.collection}/${input.rkey}`;
		this.call(`putRecord ${key}`);
		const current = this.records.get(key)?.cid ?? null;
		if (current !== input.swapRecord) throw new WriteError('conflict', 'InvalidSwap');
		// A PDS refuses a record that names a blob it does not have.
		JSON.stringify(input.record, (_key, value) => {
			if (value?.$type === 'blob' && !this.blobs.has(value.ref.$link)) {
				throw new WriteError('write', `BlobNotFound ${value.ref.$link}`);
			}
			return value;
		});
		const cid = this.seed(input.collection, input.rkey, input.record);
		return { uri: `at://${this.did}/${key}`, cid };
	}

	async deleteRecord(input: { collection: string; rkey: string; swapRecord: string }) {
		const key = `${input.collection}/${input.rkey}`;
		this.call(`deleteRecord ${key}`);
		const current = this.records.get(key)?.cid ?? null;
		if (current === null) return;
		if (current !== input.swapRecord) throw new WriteError('conflict', 'InvalidSwap');
		this.records.delete(key);
	}

	now() {
		return new Date(Date.UTC(2026, 11, 7, 0, 0, this.clock++)).toISOString();
	}

	/** The records of a collection, oldest record key first. */
	list(collection: string, limit?: number): RepoRecord[] {
		const out = [...this.records.entries()]
			.filter(([key]) => key.startsWith(`${collection}/`))
			.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
			.map(([key, record]) => ({
				uri: `at://${this.did}/${key}`,
				cid: record.cid,
				value: structuredClone(record.value)
			}));
		return limit === undefined ? out : out.slice(0, limit);
	}

	/**
	 * A `PageHost` over this repository, signed in as its owner, with no optional hook set. Writes
	 * check `repo` like a PDS does: a write to another repository is refused. Replace members to
	 * test other hosts: `{ ...repo.host(), viewer: null }`.
	 */
	host(overrides: Partial<PageHost> = {}): PageHost {
		// eslint-disable-next-line @typescript-eslint/no-this-alias
		const self = this;
		const own = (repo: string) => {
			if (repo !== self.did) throw new Error(`Not this repository: ${repo}`);
		};
		return {
			viewer: { did: this.did },
			repo: {
				async getRecord(did, collection, rkey) {
					self.call(`getRecord ${collection}/${rkey}`);
					if (did !== self.did) return null;
					const record = self.records.get(`${collection}/${rkey}`);
					return record
						? {
								uri: `at://${did}/${collection}/${rkey}`,
								cid: record.cid,
								value: structuredClone(record.value)
							}
						: null;
				},
				async listRecords(did, collection, opts) {
					self.call(`listRecords ${collection}`);
					return did === self.did ? self.list(collection, opts?.limit) : [];
				},
				async putRecord({ repo, ...input }) {
					own(repo);
					return self.putRecord(input);
				},
				async deleteRecord({ repo, swapRecord, ...input }) {
					own(repo);
					const key = `${input.collection}/${input.rkey}`;
					const current = self.records.get(key)?.cid ?? null;
					return self.deleteRecord({ ...input, swapRecord: swapRecord ?? current ?? '' });
				},
				async uploadBlob({ repo, bytes, mimeType }) {
					own(repo);
					return self.uploadBlob({ bytes: new Uint8Array(await bytes.arrayBuffer()), mimeType });
				}
			},
			images: {
				blobUrl: (did, blob) =>
					`https://pds.invalid/xrpc/com.atproto.sync.getBlob?did=${did}&cid=${blob.ref.$link}`
			},
			sources: ({ did }) => ({ ownerDid: did }),
			cards: {
				types: [],
				match: () => ({ type: null, level: 'cell' }),
				byType: () => undefined,
				offered: () => [],
				fromUrl: () => null,
				fromFile: () => null,
				csp: () => ({ frame: [], img: [], media: [], connect: [] }),
				offer() {
					return this;
				}
			},
			links: { siteBase: () => '', profile: (did) => `https://bsky.app/profile/${did}` },
			...overrides
		};
	}
}
