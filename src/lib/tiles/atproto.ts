import {
	isCid,
	isCanonicalResourceUri,
	isDid,
	isNsid,
	isRecordKey,
	isSpaceRef,
	parseSpaceRef
} from '@atcute/lexicons/syntax';
import type { ProtocolEvent, Tile } from '@dasl/tile-loader';
import { contextBlob, verifiedImage, type TileContextBlob } from './context-blob.js';
import type { TileNetwork } from './network.js';
import { isTileDid, parseTilePointer, type TilePointer } from './pointer.js';

export const TILE_ATPROTO_VERSION = 1;
export const TILE_TRUSTED_EVENT_VERSION = 1;
export const TILE_TRUSTED_PUBLISHER_VERSION = 1;
const CALENDAR = 'community.lexicon.calendar.collection';
const EVENT = 'community.lexicon.calendar.event';
const RSVP = 'community.lexicon.calendar.rsvp';
const MAX_PROMPTS = 6;
const MAX_IMAGE_LOADS = 8;
const READ_TIMEOUT = 12000;
const PROMPT_TIMEOUT = 120000;
// Activation is a transient boolean, not a gesture ID. A dismissal can itself activate the page.
const SIGN_IN_COOLDOWN = 6000;

type Data = Record<string, unknown>;
type Target = { collection: string; rkey: string; space?: string };
type Ref = { uri: string; cid: string };
export type TileWrite = Target & { op: 'putRecord' | 'deleteRecord'; record?: Data };

export type TileWriteDescription =
	| string
	| Readonly<{
			title: string;
			subject: string;
			message: string;
			confirmLabel: string;
			cancelLabel: string;
			/** Verified handle of the authenticated account, supplied by the host. */
			accountHandle?: string;
	  }>;

// Copy only the display fields, in stable order, even when the host reuses a mutable object.
function snapshot(value: TileWriteDescription | null) {
	if (typeof value === 'string') return value.trim() ? value : null;
	if (!value || typeof value !== 'object') return null;
	const { title, subject, message, confirmLabel, cancelLabel, accountHandle } = value;
	if (
		![title, subject, confirmLabel, cancelLabel].every(
			(field) => typeof field === 'string' && field.trim()
		) ||
		typeof message !== 'string' ||
		(accountHandle !== undefined && typeof accountHandle !== 'string')
	)
		return null;
	return Object.freeze({ title, subject, message, confirmLabel, cancelLabel, accountHandle });
}

/** App-owned, per-player grants. Replace the object to change the context or revoke a grant. */
export type TileAtproto = {
	network: TileNetwork;
	access: 'context' | 'read' | 'write';
	params: Data;
	/** Optional image referenced by params.value, independent of record and write access. */
	blob?: TileContextBlob;
	/** Host-verified private event author and Space authority. */
	trustedEventAuthor?: string;
	/** App-allowlisted publisher of the pinned private event tile. Defaults to trustedEventAuthor. */
	trustedTilePublisher?: string;
	/** Authenticated account, never sent as context.visitor. */
	account?: string;
	/** Signed-out context only. Open host UI, never grant access in this session. */
	signIn?: {
		scope: string;
		prompt: (signal: AbortSignal) => Promise<'declined' | 'deferred'>;
	};
	read?: Target & {
		repo: string;
		get: (signal: AbortSignal) => Promise<Ref & { value: Data }>;
	};
	write?: Target & {
		/** Validate the entire record and return a trusted explanation, or null to refuse. */
		describe: (request: TileWrite) => TileWriteDescription | null;
		/** Recheck authorization in the app. Return the resulting strong ref for putRecord. */
		commit: (request: TileWrite, signal: AbortSignal) => Promise<Ref | void>;
	};
};

type Confirm = (
	text: TileWriteDescription,
	account: string,
	space: string | undefined,
	signal: AbortSignal
) => Promise<boolean>;
type Channel = Pick<Tile, 'manifest' | 'addEventListener' | 'sendProtocol' | 'url' | 'cid'>;
const object = (value: unknown): value is Data =>
	!!value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype;
const only = (args: Data, keys: string[]) => Object.keys(args).every((key) => keys.includes(key));

export function pinnedTile(pointer: TilePointer, tile?: Pick<Tile, 'cid' | 'url'>) {
	const parsed = parseTilePointer(pointer);
	return (
		!!parsed?.cid &&
		parsed.did === pointer.did &&
		parsed.rkey === pointer.rkey &&
		(!tile || (tile.url === parsed.uri && tile.cid === parsed.cid))
	);
}

const recordCid = (cid: unknown) => isCid(cid) && cid.startsWith('bafyrei');

// The host verifies the source record and selects presentation fields. Kit binds that
// projection to one author, one single-event Space and at most one self-write slot.
function trustedEvent(policy: TileAtproto, publisher?: string) {
	const { trustedTilePublisher = policy.trustedEventAuthor } = policy;
	return isTileDid(publisher) && trustedTilePublisher === publisher && validEventSource(policy);
}

// A folder has no publisher. Only the source of the event can be verified there.
function validEventSource(policy: TileAtproto) {
	const { params, write, signIn, account, trustedEventAuthor: author } = policy;
	const { space, record, cid, value, rsvp, rsvpRkey } = params;
	if (
		policy.network !== 'standard' ||
		!isTileDid(author) ||
		policy.read !== undefined ||
		!isSpaceRef(space) ||
		!only(params, ['space', 'record', 'cid', 'value', 'visibility', 'rsvp', 'rsvpRkey']) ||
		!recordCid(cid) ||
		!object(value) ||
		value.$type !== EVENT ||
		(params.visibility !== undefined && params.visibility !== 'private') ||
		(value.visibility !== undefined && value.visibility !== 'private')
	)
		return false;
	const { spaceDid, spaceType, skey } = parseSpaceRef(space);
	if (
		spaceDid !== author ||
		spaceType !== CALENDAR ||
		record !== `${space}/${author}/${EVENT}/${skey}` ||
		(rsvpRkey !== undefined && rsvpRkey !== skey) ||
		(rsvp != null &&
			(!account ||
				!object(rsvp) ||
				!only(rsvp, ['rkey', 'status']) ||
				rsvp.rkey !== skey ||
				(rsvp.status !== 'going' && rsvp.status !== 'interested')))
	)
		return false;
	if (policy.access === 'context')
		return (
			write === undefined &&
			(!signIn ||
				(!account &&
					signIn.scope ===
						`space:${CALENDAR}?authority=*&collection=${RSVP}&action=create&action=update&action=delete`))
		);
	return (
		policy.access === 'write' &&
		!!account &&
		!signIn &&
		write?.space === space &&
		write.collection === RSVP &&
		write.rkey === skey
	);
}

export function validPolicy(policy: TileAtproto, network?: TileNetwork, author?: string) {
	const { params, read, write } = policy;
	if (
		(network !== 'standard' && network !== 'none') ||
		policy.network !== network ||
		!['context', 'read', 'write'].includes(policy.access) ||
		!object(params)
	)
		return false;
	if (policy.account !== undefined && !isDid(policy.account)) return false;
	if (policy.trustedEventAuthor !== undefined || policy.trustedTilePublisher !== undefined)
		return trustedEvent(policy, author);
	if (
		network !== 'none' &&
		(params.visibility === 'private' ||
			(object(params.value) && params.value.visibility === 'private'))
	)
		return false;
	const space = params.space;
	if (space !== undefined && (network !== 'none' || !isSpaceRef(space))) return false;
	if (
		typeof params.record === 'string' &&
		params.record.startsWith('at:space/') &&
		(!space || !params.record.startsWith(`${space}/`))
	)
		return false;
	return [read, write].every(
		(target) =>
			!target || (target.space === space && isNsid(target.collection) && isRecordKey(target.rkey))
	);
}

// Track reactive fields as well as object replacement. A new policy always revokes
// pending approvals, even if its data happens to match the previous context.
export function policyInputs(policy: TileAtproto): unknown[] {
	const { params, read, write, signIn, blob } = policy;
	return [
		policy,
		policy.access,
		policy.network,
		policy.trustedEventAuthor,
		policy.trustedTilePublisher,
		policy.account,
		params,
		JSON.stringify(params),
		blob,
		blob?.uri,
		blob?.recordCid,
		blob?.cid,
		blob?.mimeType,
		blob?.size,
		blob?.get,
		signIn,
		signIn?.scope,
		signIn?.prompt,
		read,
		read?.repo,
		read?.collection,
		read?.rkey,
		read?.space,
		read?.get,
		write,
		write?.collection,
		write?.rkey,
		write?.space,
		write?.describe,
		write?.commit
	];
}

function declarations(manifest: unknown): string[] {
	const entry = object(manifest) && object(manifest.protocols) && manifest.protocols.atproto;
	if (!object(entry)) throw new Error('Missing declaration');
	const { scopes = [] } = entry;
	if (
		!Array.isArray(scopes) ||
		scopes.length > 32 ||
		!scopes.every((s) => typeof s === 'string' && s.length <= 2048)
	)
		throw new Error('Invalid declaration');
	return [...new Set<string>(scopes)];
}

function address(repo: string, target: Target) {
	return `${target.space ? target.space + '/' : 'at://'}${repo}/${target.collection}/${target.rkey}`;
}

// Match a small, canonical subset, never a prefix, wildcard repo, or arbitrary query string.
function grants(policy: TileAtproto, declared: string[], author?: string) {
	const { account, params, access, read, write } = policy;
	const projection = JSON.parse(JSON.stringify(params));
	const blob = contextBlob(policy.blob, projection, !!policy.trustedEventAuthor, declared, author);
	const offer = policy.signIn;
	const signIn =
		access === 'context' &&
		!account &&
		offer &&
		typeof offer.prompt === 'function' &&
		typeof offer.scope === 'string' &&
		offer.scope.length <= 2048 &&
		/^\S+$/u.test(offer.scope) &&
		declared.includes(offer.scope)
			? offer
			: undefined;
	const scopes: string[] = [];
	const spaces: Record<string, string> = {};
	const states = new Map<string, string>();
	const allowed = new Set<string>();
	for (const scope of declared) {
		const ops: string[] = [];
		if (access !== 'context' && read && isDid(read.repo)) {
			if (read.space) {
				if (
					account === read.repo &&
					scope === `space:${parseSpaceRef(read.space).spaceType}?authority=*&action=read_self`
				)
					ops.push('getRecord');
			} else {
				for (const repo of read.repo === author ? ['author', author] : [read.repo]) {
					if (scope === `repo:${read.collection}?action=read&repos=${repo}&rkey=${read.rkey}`)
						ops.push('getRecord');
				}
			}
		}
		if (access === 'write' && write) {
			const base = write.space
				? `space:${parseSpaceRef(write.space).spaceType}?authority=*&collection=${write.collection}&`
				: `repo:${write.collection}?`;
			const put = `${base}action=create&action=update`;
			const both = `${put}&action=delete`;
			if (scope === put || scope === both) ops.push('putRecord');
			if (scope === `${base}action=delete` || scope === both) ops.push('deleteRecord');
		}
		const auth = !!params.space || !ops.includes('getRecord');
		if (scope === signIn?.scope) states.set(scope, 'not-signed-in');
		// Presentation readiness only. Never authorize a record operation or bind a Space.
		else if (!ops.length) states.set(scope, scope === blob?.scope ? 'ready' : 'not-offered');
		else if (auth && !account) states.set(scope, 'not-signed-in');
		else {
			states.set(scope, 'ready');
			for (const op of ops) allowed.add(op);
			if (auth) scopes.push(scope);
			if (scope.startsWith('space:') && typeof params.space === 'string')
				spaces[scope] = params.space;
		}
	}
	return {
		allowed,
		blob: blob && states.get(blob.scope) === 'ready' ? blob : undefined,
		signIn,
		context: {
			...(author && { author: { did: author, handle: 'handle.invalid' } }),
			scopes,
			spaces,
			params: projection,
			describe: { scopes: Object.fromEntries(states), unauthenticated: 'not-offered' }
		}
	};
}

// Only small JSON records cross into app code. Reject binary values, cyclic graphs and non-data objects.
function recordData(value: unknown): value is Data {
	let remaining = 4096;
	function valid(item: unknown, depth: number): boolean {
		if (--remaining < 0 || depth > 16) return false;
		if (Array.isArray(item)) return item.length <= 4096 && item.every((v) => valid(v, depth + 1));
		if (object(item))
			return Object.entries(item).every(([key, v]) => key !== '__proto__' && valid(v, depth + 1));
		return (
			item === null ||
			typeof item === 'boolean' ||
			typeof item === 'string' ||
			Number.isSafeInteger(item)
		);
	}
	return object(value) && valid(value, 0) && JSON.stringify(value).length <= 65536;
}

export function attachAtproto(
	tile: Channel,
	author: string,
	initial: TileAtproto,
	signal: AbortSignal,
	confirm: Confirm,
	failure: () => void,
	canPrompt?: (event: ProtocolEvent, kind: 'write' | 'signIn') => boolean,
	signInGate = { retryAt: 0 },
	onHandshake?: () => void
) {
	if (signal.aborted || !validPolicy(initial, initial.network, author))
		throw new Error('Invalid policy');
	if (initial.trustedEventAuthor !== undefined) {
		const loaded = parseTilePointer({ uri: tile.url, cid: tile.cid });
		if (loaded?.did !== author || !recordCid(loaded.cid)) throw new Error('Invalid event tile');
	}
	return connect(
		tile,
		author,
		initial,
		signal,
		confirm,
		failure,
		canPrompt,
		signInGate,
		onHandshake
	);
}

/** An immutable, unsigned event presentation. Never expose the policy updater. */
export function attachPreviewContext(
	tile: Channel,
	policy: TileAtproto,
	signal: AbortSignal,
	failure: () => void,
	requestingData: boolean
) {
	const { access, network, trustedEventAuthor, blob } = policy;
	const params = JSON.parse(JSON.stringify(policy.params));
	const initial: TileAtproto = { access, network, trustedEventAuthor, params, blob };
	if (
		signal.aborted ||
		access !== 'context' ||
		network !== 'standard' ||
		!only(policy, ['access', 'network', 'params', 'trustedEventAuthor', 'blob']) ||
		!object(params) ||
		!only(params, ['record', 'cid', 'value', 'space']) ||
		!recordCid(params.cid) ||
		!object(params.value) ||
		params.value.$type !== EVENT ||
		!only(params.value, [
			'$type',
			'name',
			'description',
			'startsAt',
			'endsAt',
			'timezone',
			'mode',
			'status',
			'locations',
			'media',
			'theme',
			'rsvpExpected'
		]) ||
		(trustedEventAuthor !== undefined
			? requestingData || !validEventSource(initial)
			: !validPolicy(initial, 'standard') ||
				!isCanonicalResourceUri(params.record) ||
				params.record.split('/')[3] !== EVENT)
	)
		throw new Error('Invalid preview policy');
	connect(tile, undefined, initial, signal, async () => false, failure);
}

function connect(
	tile: Channel,
	author: string | undefined,
	initial: TileAtproto,
	signal: AbortSignal,
	confirm: Confirm,
	failure: () => void,
	canPrompt?: (event: ProtocolEvent, kind: 'write' | 'signIn') => boolean,
	signInGate = { retryAt: 0 },
	onHandshake?: () => void
) {
	const { trustedEventAuthor, trustedTilePublisher } = initial;
	const declared = declarations(tile.manifest);
	const {
		network,
		account,
		params: { space, record }
	} = initial;
	let policy = initial;
	let inputs = policyInputs(initial);
	let grant = grants(policy, declared, author);
	let generation = new AbortController();
	let rev = 0;
	let busy = false;
	let prompts = 0;
	let loadingBlob = false;
	let blobAttempts = 0;
	const seen = new Set<string>();
	const deadline = setTimeout(failure, 20000);
	signal.addEventListener(
		'abort',
		() => {
			clearTimeout(deadline);
			generation.abort();
		},
		{ once: true }
	);
	function send(kind: string, payload: unknown) {
		if (!signal.aborted) tile.sendProtocol('atproto', kind, payload);
	}
	function context() {
		send('context', { ...grant.context, rev: ++rev });
		clearTimeout(deadline);
	}
	tile.addEventListener(
		'protocol',
		async (event) => {
			const { protocol, kind, payload } = event as ProtocolEvent;
			if (signal.aborted || generation.signal.aborted || protocol !== 'atproto') return;
			if (kind === 'ready') {
				context();
				return onHandshake?.();
			}
			if (!object(payload) || (kind !== 'request' && kind !== 'access-request')) return;
			const { id, op, args } = payload;
			if (typeof id !== 'string' || !id || id.length > 128 || seen.has(id)) return;
			const reply = (result: string, value?: unknown) => send('result', { id, result, value });
			const available = seen.size < 64;
			if (available) seen.add(id);
			if (kind === 'access-request') {
				const answer = (result: string) => send('access-result', { id, result });
				const { scopes } = payload;
				if (
					!rev ||
					!available ||
					!policy.signIn ||
					!only(payload, ['id', 'scopes']) ||
					!Array.isArray(scopes) ||
					scopes.length !== 1 ||
					Object.keys(scopes).length !== 1 ||
					typeof scopes[0] !== 'string'
				)
					return answer('not-offered');
				if (!declared.includes(scopes[0])) return answer('not-declared');
				const { signIn } = grant;
				if (!signIn || scopes[0] !== signIn.scope) return answer('not-offered');
				if (
					busy ||
					prompts >= MAX_PROMPTS ||
					performance.now() < signInGate.retryAt ||
					!canPrompt?.(event as ProtocolEvent, 'signIn')
				)
					return answer('deferred');
				busy = true;
				prompts++;
				const hidden = new AbortController();
				const cancel = () => hidden.abort();
				const active = AbortSignal.any([
					generation.signal,
					hidden.signal,
					AbortSignal.timeout(PROMPT_TIMEOUT)
				]);
				const cancelled = Promise.withResolvers<'deferred'>();
				const defer = () => cancelled.resolve('deferred');
				active.addEventListener('abort', defer, { once: true });
				globalThis.document?.addEventListener('visibilitychange', cancel, { once: true });
				try {
					const result = await Promise.race([signIn.prompt(active), cancelled.promise]);
					return answer(!active.aborted && result === 'declined' ? 'declined' : 'deferred');
				} catch {
					return answer('deferred');
				} finally {
					globalThis.document?.removeEventListener('visibilitychange', cancel);
					active.removeEventListener('abort', defer);
					signInGate.retryAt = performance.now() + SIGN_IN_COOLDOWN;
					busy = false;
				}
			}
			if (!rev || !available) return reply('not-offered');
			if (
				!only(payload, ['id', 'op', 'args']) ||
				!object(args) ||
				typeof op !== 'string' ||
				(op !== 'getBlob' && !grant.allowed.has(op))
			)
				return reply('not-offered');
			// An image load must not consume activation or block reads, writes or sign-in.
			if (op === 'getBlob') {
				const { blob } = grant;
				if (!blob) return reply('not-offered');
				if (!only(args, ['uri', 'cid']) || args.uri !== blob.uri || args.cid !== blob.cid)
					return reply('not-declared');
				if (loadingBlob || blobAttempts >= MAX_IMAGE_LOADS) return reply('failed');
				loadingBlob = true;
				blobAttempts++;
				const active = AbortSignal.any([generation.signal, AbortSignal.timeout(READ_TIMEOUT)]);
				const cancelled = Promise.withResolvers<never>();
				const cancel = () => cancelled.reject(active.reason);
				active.addEventListener('abort', cancel, { once: true });
				try {
					const image = await Promise.race([verifiedImage(blob, active), cancelled.promise]);
					active.throwIfAborted();
					return reply('ready', image);
				} catch {
					return reply('failed');
				} finally {
					active.removeEventListener('abort', cancel);
					if (grant.blob === blob) loadingBlob = false;
				}
			}
			if (busy) return reply('failed');
			busy = true;
			const { read, write, account } = policy;
			const timeout = AbortSignal.timeout(op === 'getRecord' ? READ_TIMEOUT : PROMPT_TIMEOUT);
			const active = AbortSignal.any([generation.signal, timeout]);
			const expired = Promise.withResolvers<never>();
			const expire = () => expired.reject(timeout.reason);
			timeout.addEventListener('abort', expire, { once: true });
			try {
				if (op === 'getRecord' && read) {
					const uri = address(read.repo, read);
					const parts =
						only(args, ['space', 'repo', 'collection', 'rkey', 'cid']) &&
						args.space === read.space &&
						args.collection === read.collection &&
						args.rkey === read.rkey &&
						(args.repo === read.repo ||
							(args.repo === 'author' && read.repo === author) ||
							(read.space && (args.repo === undefined || args.repo === 'self')));
					if (!parts && !(only(args, ['uri', 'cid']) && args.uri === uri))
						return reply('not-declared');
					const record = await Promise.race([read.get(active), expired.promise]);
					active.throwIfAborted();
					if (
						record.uri !== uri ||
						!record.cid ||
						(args.cid !== undefined && record.cid !== args.cid) ||
						!recordData(record.value) ||
						record.value.$type !== read.collection
					)
						return reply('failed');
					return reply('ready', { uri, cid: record.cid, value: record.value });
				}
				if (!account || !write || (op !== 'putRecord' && op !== 'deleteRecord'))
					return reply('not-offered');
				const { collection, rkey, space } = write;
				if (
					args.collection !== collection ||
					args.rkey !== rkey ||
					args.space !== space ||
					!only(args, ['collection', 'rkey', 'space', ...(op === 'putRecord' ? ['record'] : [])])
				)
					return reply('not-declared');
				const request: TileWrite = { op, collection, rkey, ...(space && { space }) };
				if (op === 'putRecord') {
					if (!recordData(args.record) || args.record.$type !== collection) return reply('invalid');
					if (trustedEventAuthor) {
						const { subject } = args.record;
						if (
							!object(subject) ||
							!only(subject, ['uri', 'cid']) ||
							subject.uri !== record ||
							subject.cid !== grant.context.params.cid
						)
							return reply('invalid');
					}
					request.record = structuredClone(args.record);
				}
				if (canPrompt && !canPrompt(event as ProtocolEvent, 'write')) return reply('declined');
				const text = snapshot(write.describe(request));
				if (!text) return reply('invalid');
				if (++prompts > MAX_PROMPTS) return reply('not-offered');
				if (!(await Promise.race([confirm(text, account, space, active), expired.promise])))
					return reply('declined');
				active.throwIfAborted();
				if (JSON.stringify(snapshot(write.describe(request))) !== JSON.stringify(text))
					return reply('invalid');
				const result = await Promise.race([write.commit(request, active), expired.promise]);
				// A successful commit may itself refresh params before its promise resolves.
				// Account, Space or resource changes stop the entire channel instead.
				signal.throwIfAborted();
				timeout.throwIfAborted();
				if (op === 'deleteRecord') return reply('ready');
				if (
					!result ||
					result.uri !== address(account, write) ||
					typeof result.cid !== 'string' ||
					!result.cid
				)
					return reply('failed');
				// A Space record URI identifies the viewer. Acknowledge without the strong ref.
				if (trustedEventAuthor) return reply('ready');
				reply('ready', { uri: result.uri, cid: result.cid });
			} catch {
				reply('failed');
			} finally {
				timeout.removeEventListener('abort', expire);
				busy = false;
			}
		},
		{ signal }
	);
	return (next: TileAtproto, tracked?: unknown[]) => {
		if (signal.aborted) return;
		if (
			!validPolicy(next, network, author) ||
			next.trustedEventAuthor !== trustedEventAuthor ||
			next.trustedTilePublisher !== trustedTilePublisher ||
			next.account !== account ||
			next.params.space !== space ||
			next.params.record !== record
		) {
			generation.abort();
			return failure();
		}
		const nextInputs = tracked ?? policyInputs(next);
		if (inputs.every((value, i) => Object.is(value, nextInputs[i]))) return;
		inputs = nextInputs;
		generation.abort();
		generation = new AbortController();
		loadingBlob = false;
		policy = next;
		grant = grants(next, declared, author);
		if (rev) context();
	};
}
