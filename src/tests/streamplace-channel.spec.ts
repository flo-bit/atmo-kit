import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Channel } from '../lib/streamplace/channel.svelte.js';
import type { ChatMessage, RecordWriter, Viewer } from '../lib/streamplace/types.js';

const streamer = 'did:plc:streamer';
const viewer: Viewer = { did: 'did:plc:viewer', handle: 'viewer.test' };

class FakeSocket {
	static last: FakeSocket;
	static opened = 0;
	onopen?: () => void;
	onmessage?: (event: { data: string }) => void;
	onclose?: () => void;
	constructor(public url: string) {
		FakeSocket.last = this;
		FakeSocket.opened += 1;
	}
	close() {
		this.onclose?.();
	}
}

let count = 0;
function message(did: string, text: string, at: number, parent?: ChatMessage): ChatMessage {
	const time = new Date(Date.UTC(2026, 0, 1, 0, 0, at)).toISOString();
	return {
		$type: 'place.stream.chat.defs#messageView',
		uri: `at://${did}/place.stream.chat.message/${++count}`,
		cid: `cid${count}`,
		author: { did, handle: `${did.slice(8)}.test` },
		indexedAt: time,
		record: {
			$type: 'place.stream.chat.message',
			text,
			createdAt: time,
			streamer,
			...(parent
				? {
						reply: {
							root: { uri: parent.uri, cid: parent.cid },
							parent: { uri: parent.uri, cid: parent.cid }
						}
					}
				: {})
		}
	} as ChatMessage;
}

const pin = (target: ChatMessage) => ({
	$type: 'place.stream.chat.defs#pinnedRecordView',
	uri: 'at://did:plc:streamer/place.stream.chat.pinnedRecord/1',
	cid: 'p',
	record: { pinnedMessage: target.uri, createdAt: new Date().toISOString() },
	message: target
});

function open(write?: RecordWriter) {
	const channel = new Channel(streamer, { write });
	channel.connect();
	const socket = FakeSocket.last;
	socket.onopen?.();
	const emit = (...items: object[]) => {
		for (const item of items) socket.onmessage?.({ data: JSON.stringify(item) });
		vi.advanceTimersByTime(100);
	};
	emit({ $type: 'app.bsky.actor.defs#profileViewBasic', did: streamer, handle: 'streamer.test' });
	return { channel, socket, emit };
}
const texts = (channel: Channel) => channel.messages.map((item) => item.record.text);

beforeEach(() => {
	vi.useFakeTimers();
	vi.setSystemTime(new Date(Date.UTC(2026, 0, 1, 0, 1, 0)));
	FakeSocket.opened = 0;
	vi.stubGlobal('WebSocket', FakeSocket);
});
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

describe('Channel', () => {
	it('connects to the fixed node and keeps messages in order, once each', () => {
		const { channel, socket, emit } = open();
		expect(socket.url).toBe('wss://stream.place/api/websocket/did%3Aplc%3Astreamer');
		const first = message('did:plc:alice', 'first', 1);
		const second = message('did:plc:bob', 'second', 2);
		emit(second, first, second);
		expect(texts(channel)).toEqual(['first', 'second']);
		expect(channel.connected).toBe(true);
		channel.close();
		expect(channel.connected).toBe(false);
	});

	it('shows one-emoji replies as reactions, not messages', () => {
		const { channel, emit } = open();
		const first = message('did:plc:alice', 'hello', 1);
		emit(
			first,
			message('did:plc:bob', '🔥', 2, first),
			message('did:plc:carol', '🔥', 3, first),
			message('did:plc:bob', 'a real reply', 4, first),
			message('did:plc:carol', '👍', 5)
		);
		expect(texts(channel)).toEqual(['hello', 'a real reply', '👍']);
		expect(channel.reactions.get(first.uri)?.map((r) => [r.emoji, r.by.length])).toEqual([
			['🔥', 2]
		]);
	});

	it('removes hidden messages and everything from a blocked account', () => {
		const { channel, emit } = open();
		const kept = message('did:plc:alice', 'kept', 1);
		const hidden = message('did:plc:alice', 'hidden', 2);
		emit(kept, hidden, message('did:plc:bob', 'spam', 3), message('did:plc:bob', 'more', 4));
		emit(
			{ $type: 'place.stream.chat.gate', hiddenMessage: hidden.uri },
			{ $type: 'place.stream.defs#blockView', record: { subject: 'did:plc:bob' } }
		);
		expect(texts(channel)).toEqual(['kept']);
		// Neither comes back if the node repeats it.
		emit(hidden, message('did:plc:bob', 'again', 5));
		expect(texts(channel)).toEqual(['kept']);
	});

	it('takes a hidden message out of reply quotes and the pin too', () => {
		const { channel, emit } = open();
		const bad = message('did:plc:bob', 'something awful', 1);
		const reply = message('did:plc:alice', 'what?', 2, bad);
		emit(bad, reply, pin(bad));
		expect(channel.messages[1].replyTo?.record.text).toBe('something awful');
		expect(channel.pinned?.message?.record.text).toBe('something awful');

		emit({ $type: 'place.stream.chat.gate', hiddenMessage: bad.uri });
		expect(texts(channel)).toEqual(['what?']);
		expect(channel.messages[0].replyTo).toBeUndefined();
		expect(channel.pinned).toBeNull();
		// A pin of it arriving later is not shown either.
		emit(pin(bad));
		expect(channel.pinned).toBeNull();
	});

	it('does the same for deleted messages and blocked accounts', () => {
		const { channel, emit } = open();
		const deleted = message('did:plc:bob', 'deleted later', 1);
		const blocked = message('did:plc:carol', 'from a blocked account', 2);
		emit(
			deleted,
			blocked,
			message('did:plc:alice', 'reply one', 3, deleted),
			message('did:plc:alice', 'reply two', 4, blocked)
		);
		expect(channel.messages.map((item) => !!item.replyTo)).toEqual([false, false, true, true]);
		emit(
			{ ...deleted, deleted: true },
			{ $type: 'place.stream.defs#blockView', record: { subject: 'did:plc:carol' } }
		);
		expect(texts(channel)).toEqual(['reply one', 'reply two']);
		expect(channel.messages.map((item) => item.replyTo)).toEqual([undefined, undefined]);
		// A deleted message does not come back when the node replays history.
		emit(deleted);
		expect(texts(channel)).toEqual(['reply one', 'reply two']);
	});

	it('quotes a message that arrives after its reply', () => {
		const { channel, emit } = open();
		const first = message('did:plc:alice', 'the original', 1);
		emit(message('did:plc:bob', 'the reply', 2, first));
		expect(channel.messages[0].replyTo).toBeUndefined();
		emit(first);
		expect(channel.messages[1].replyTo?.record.text).toBe('the original');
	});

	it('starts with no pin on reconnect until the node sends its current one', () => {
		const { channel, emit, socket } = open();
		const pinned = pin(message('did:plc:alice', 'hello', 1));
		emit(pinned);
		expect(channel.pinned).toEqual(pinned);
		socket.onclose?.();
		vi.advanceTimersByTime(1000);
		FakeSocket.last.onopen?.();
		expect(channel.pinned).toBeNull();
		FakeSocket.last.onmessage?.({ data: JSON.stringify(pinned) });
		vi.advanceTimersByTime(100);
		expect(channel.pinned).toEqual(pinned);
	});

	it('applies a versioned teleport cancellation only to the matching CID', () => {
		const { channel, emit } = open();
		const uri = `at://${streamer}/place.stream.live.teleport/1`;
		const old = {
			$type: 'place.stream.live.teleport',
			uri,
			cid: 'old',
			streamer,
			startsAt: new Date().toISOString()
		};
		const next = { ...old, cid: 'new' };
		const cancel = { $type: 'place.stream.livestream#teleportCanceled', teleportUri: uri };
		emit(next, { ...cancel, cid: 'old' }, old);
		expect(channel.teleport).toEqual(next);
		emit({ ...cancel, cid: 'new' }, next);
		expect(channel.teleport).toBeNull();
		const latest = { ...old, cid: 'latest' };
		emit(latest);
		expect(channel.teleport).toEqual(latest);
		emit(cancel, latest);
		expect(channel.teleport).toBeNull();
	});

	it('counts a stream as live only while segments keep arriving', () => {
		const { channel, emit } = open();
		expect(channel.live).toBe(false);
		emit({ $type: 'place.stream.segment', startTime: new Date().toISOString(), duration: 1e9 });
		expect(channel.live).toBe(true);
		vi.advanceTimersByTime(20_000);
		expect(channel.live).toBe(false);
	});

	describe('without the socket', () => {
		const did = streamer;
		const segment = (at = Date.now()) => ({
			$type: 'place.stream.segment',
			startTime: new Date(at).toISOString(),
			duration: 1e9
		});
		/** What the node answers when asked for the latest segment; `null` is no answer. */
		function node(latest: () => number | undefined | null) {
			const fetcher = vi.fn<typeof fetch>(async () => {
				const at = latest();
				if (at === null) throw new Error('network');
				return new Response(
					JSON.stringify(at === undefined ? {} : { segments: [{ record: segment(at) }] })
				);
			});
			vi.stubGlobal('fetch', fetcher);
			return fetcher;
		}

		it('holds the last known state while the socket is down and nothing else is known', async () => {
			node(() => null);
			const { channel, socket, emit } = open();
			emit(segment());
			expect(channel.live).toBe(true);
			// Dropped, and every reconnect refused (the node's limit of sockets per address).
			socket.onclose?.();
			for (let i = 0; i < 30; i++) {
				await vi.advanceTimersByTimeAsync(10_000);
				FakeSocket.last.onclose?.();
			}
			expect(channel.connected).toBe(false);
			expect(channel.live).toBe(true);
			channel.close();
		});

		it('does not turn a channel live, or settle it, by losing the socket', async () => {
			node(() => null);
			const channel = new Channel(did);
			channel.connect();
			FakeSocket.last.onclose?.();
			await vi.advanceTimersByTimeAsync(60_000);
			expect(channel.live).toBe(false);
			expect(channel.settled).toBe(false);
			channel.close();
		});

		it('ends a stream that stops while the socket is down, from the node’s answer', async () => {
			let latest: number | undefined = Date.now();
			const fetcher = node(() => latest);
			const { channel, socket, emit } = open();
			emit(segment());
			socket.onclose?.();
			// Segments keep coming: still live a minute later.
			for (let i = 0; i < 12; i++) {
				latest = Date.now();
				await vi.advanceTimersByTimeAsync(5000);
			}
			expect(fetcher.mock.calls.length).toBeGreaterThan(8);
			expect(String(fetcher.mock.calls[0][0])).toBe(
				'https://stream.place/xrpc/place.stream.live.getSegments?userDID=did%3Aplc%3Astreamer&limit=1'
			);
			expect(channel.live).toBe(true);
			// The stream ends: the same last segment every time, then none.
			await vi.advanceTimersByTimeAsync(10_000);
			expect(channel.live).toBe(true);
			await vi.advanceTimersByTimeAsync(15_000);
			expect(channel.live).toBe(false);
			channel.close();
		});

		it('notices a stream that starts while the socket is down', async () => {
			const state: { latest?: number } = {};
			node(() => state.latest);
			const { channel, socket } = open();
			await vi.advanceTimersByTimeAsync(3000);
			expect(channel.live).toBe(false);
			socket.onclose?.();
			await vi.advanceTimersByTimeAsync(10_000);
			expect(channel.live).toBe(false);
			state.latest = Date.now();
			await vi.advanceTimersByTimeAsync(5000);
			expect(channel.live).toBe(true);
			channel.close();
		});

		it('believes the socket again once it is back', async () => {
			node(() => null);
			const { channel, socket, emit } = open();
			emit(segment());
			socket.onclose?.();
			await vi.advanceTimersByTimeAsync(60_000);
			expect(channel.live).toBe(true);
			// Reconnected to a stream that has ended meanwhile: no segment in the snapshot.
			FakeSocket.last.onopen?.();
			expect(channel.live).toBe(true);
			await vi.advanceTimersByTimeAsync(5000);
			expect(channel.live).toBe(false);
			channel.close();
		});

		it('asks nothing while the socket is connected, or after close', async () => {
			const fetcher = node(() => Date.now());
			const { channel, socket } = open();
			await vi.advanceTimersByTimeAsync(30_000);
			expect(fetcher).not.toHaveBeenCalled();
			socket.onclose?.();
			channel.close();
			await vi.advanceTimersByTimeAsync(30_000);
			expect(fetcher).not.toHaveBeenCalled();
		});
	});

	it('still marks a stream live when the device clock is ahead of the server, without marking old bursts live', () => {
		const { channel, emit } = open();
		// Two old segments in the initial snapshot stay offline.
		const old = Date.now() - 86_400_000;
		emit(
			{ $type: 'place.stream.segment', startTime: new Date(old).toISOString(), duration: 1e9 },
			{
				$type: 'place.stream.segment',
				startTime: new Date(old + 1000).toISOString(),
				duration: 1e9
			}
		);
		expect(channel.live).toBe(false);

		// A channel whose segments have timestamps 60s behind the local clock (fast device clock):
		// once a newer segment arrives in a later batch, it counts as live.
		const skewed = Date.now() - 60_000;
		emit({
			$type: 'place.stream.segment',
			startTime: new Date(skewed).toISOString(),
			duration: 1e9
		});
		expect(channel.live).toBe(false);
		vi.advanceTimersByTime(1000);
		emit({
			$type: 'place.stream.segment',
			startTime: new Date(skewed + 1000).toISOString(),
			duration: 1e9
		});
		expect(channel.live).toBe(true);
		vi.advanceTimersByTime(20_000);
		expect(channel.live).toBe(false);
	});

	it('ignores malformed gate and teleport arrival events without dropping the rest of the batch', () => {
		const { channel, emit } = open();
		emit(
			{ $type: 'place.stream.chat.gate' },
			{ $type: 'place.stream.livestream#teleportArrival', teleportUri: 'at://x/y/1' },
			message('did:plc:alice', 'still works', 1)
		);
		expect(texts(channel)).toEqual(['still works']);
	});

	it('is read-only without a writer', async () => {
		const { channel } = open();
		await expect(channel.send('hi', viewer)).rejects.toThrow('Sign in');
		await expect(channel.hide('at://x/y/z')).rejects.toThrow('Sign in');
		expect(channel.messages).toEqual([]);
	});

	// A writer that names each record, as a repository does, and remembers what it wrote.
	function writer(fail?: 'create' | 'delete') {
		let made = 0;
		const create = vi.fn<RecordWriter['create']>(async (collection) => {
			if (fail === 'create') throw new Error('offline');
			return { uri: `at://${viewer.did}/${collection}/w${++made}`, cid: `w${made}` };
		});
		const remove = vi.fn<RecordWriter['delete']>(async () => {
			if (fail === 'delete') throw new Error('offline');
		});
		return { create, delete: remove };
	}
	// The node's copy of a record this tab wrote.
	const echo = (uri: string, text: string, parent?: ChatMessage) => ({
		...message(viewer.did, text, 61, parent),
		uri
	});

	it('shows a sent message at once and swaps in the confirmed copy', async () => {
		const write = writer();
		const { channel, emit } = open(write);
		const first = message('did:plc:alice', 'hello', 1);
		emit(first);
		const sending = channel.send('hi there', viewer, first);
		await vi.advanceTimersByTimeAsync(0);
		expect(channel.messages.at(-1)).toMatchObject({ pending: true, record: { text: 'hi there' } });
		await sending;
		expect(write.create).toHaveBeenCalledWith(
			'place.stream.chat.message',
			expect.objectContaining({
				text: 'hi there',
				streamer,
				reply: {
					root: { uri: first.uri, cid: first.cid },
					parent: { uri: first.uri, cid: first.cid }
				}
			})
		);
		const uri = `at://${viewer.did}/place.stream.chat.message/w1`;
		// Written but not yet seen from the node: still pending, now under its real address.
		expect(channel.messages.at(-1)).toMatchObject({ uri, pending: true });
		emit(echo(uri, 'hi there', first));
		const mine = channel.messages.filter((item) => item.record.text === 'hi there');
		expect(mine).toHaveLength(1);
		expect(mine[0].pending).toBeUndefined();
	});

	it('does not take replayed history with the same text for the confirmation', async () => {
		const write = writer();
		const { channel, emit } = open(write);
		const sending = channel.send('gg', viewer);
		await vi.advanceTimersByTimeAsync(0);
		// The viewer said the same thing earlier; a reconnect replays it mid-send.
		emit(message(viewer.did, 'gg', 5));
		expect(channel.messages.map((item) => !!item.pending)).toEqual([false, true]);
		await sending;
		emit(echo(`at://${viewer.did}/place.stream.chat.message/w1`, 'gg'));
		expect(channel.messages.map((item) => !!item.pending)).toEqual([false, false]);
	});

	it('keeps one copy when the node is faster than the write', async () => {
		let finish!: (value: { uri: string }) => void;
		const create = vi.fn<RecordWriter['create']>(
			() => new Promise((resolve) => (finish = resolve))
		);
		const { channel, emit } = open({ create, delete: vi.fn() });
		const sending = channel.send('fast', viewer);
		await vi.advanceTimersByTimeAsync(0);
		const uri = `at://${viewer.did}/place.stream.chat.message/early`;
		emit(echo(uri, 'fast'));
		finish({ uri });
		await sending;
		expect(channel.messages).toHaveLength(1);
		expect(channel.messages[0]).toMatchObject({ uri });
		expect(channel.messages[0].pending).toBeUndefined();
	});

	it('shows a message before its mentions are looked up, then with them', async () => {
		let found!: (response: Response) => void;
		vi.stubGlobal(
			'fetch',
			vi.fn(() => new Promise<Response>((resolve) => (found = resolve)))
		);
		const write = writer();
		const { channel } = open(write);
		const sending = channel.send('hi @new.test', viewer);
		await vi.advanceTimersByTimeAsync(0);
		expect(channel.messages[0]).toMatchObject({ pending: true, record: { text: 'hi @new.test' } });
		expect(channel.messages[0].record.facets).toBeUndefined();
		expect(write.create).not.toHaveBeenCalled();
		found(Response.json({ did: 'did:plc:new' }));
		await sending;
		expect(write.create.mock.calls[0][1]).toMatchObject({
			facets: [{ features: [{ $type: 'app.bsky.richtext.facet#mention', did: 'did:plc:new' }] }]
		});
		expect(channel.messages[0].record.facets).toHaveLength(1);
	});

	it('keeps a reply the same object while its quote is unchanged', () => {
		const { channel, emit } = open();
		const first = message('did:plc:alice', 'hello', 1);
		emit(first, message('did:plc:bob', 'hi back', 2, first));
		const reply = channel.messages[1];
		expect(reply.replyTo?.record.text).toBe('hello');
		emit(message('did:plc:carol', 'later', 3));
		expect(channel.messages[1]).toBe(reply);
		emit({ $type: 'place.stream.chat.gate', hiddenMessage: first.uri });
		expect(channel.messages[0].replyTo).toBeUndefined();
	});

	it('drops reactions along with old messages once the chat is full', () => {
		const { channel, emit } = open();
		const gone = message('did:plc:alice', 'never loaded', 1);
		const first = message('did:plc:alice', 'first', 2);
		emit(first, message('did:plc:bob', '🔥', 3, first), message('did:plc:bob', '👍', 3, gone));
		emit(...Array.from({ length: 500 }, (_, i) => message('did:plc:carol', `m${i}`, 4 + i / 100)));
		expect(channel.messages).toHaveLength(500);
		expect(channel.reactions.size).toBe(0);
		// Not kept out of sight either: the message coming back does not bring them along.
		emit(...Array.from({ length: 2 }, (_, i) => message('did:plc:carol', `late${i}`, 20 + i)));
		expect(channel.reactions.size).toBe(0);
	});

	it('takes a message back when it cannot be written', async () => {
		const { channel } = open(writer('create'));
		await expect(channel.send('lost', viewer)).rejects.toThrow('offline');
		expect(channel.messages).toEqual([]);
	});

	it('adds a reaction as a reply and removes it again by deleting that reply', async () => {
		const write = writer();
		const { channel, emit } = open(write);
		const first = message('did:plc:alice', 'hello', 1);
		emit(first);
		await channel.react(first, '🔥', viewer);
		expect(write.create.mock.calls[0][1]).toMatchObject({
			text: '🔥',
			reply: { parent: { uri: first.uri } }
		});
		const uri = `at://${viewer.did}/place.stream.chat.message/w1`;
		emit(echo(uri, '🔥', first));
		expect(channel.reactions.get(first.uri)?.[0].by).toEqual([
			expect.objectContaining({ did: viewer.did, uri })
		]);
		await channel.react(first, '🔥', viewer);
		expect(write.delete).toHaveBeenCalledWith(uri);
		expect(channel.reactions.get(first.uri)).toBeUndefined();
	});

	it('moderates through the writer: hide, pin and ban', async () => {
		const write = writer();
		const { channel, emit } = open(write);
		const spam = message('did:plc:bob', 'spam', 1);
		emit(spam, message('did:plc:bob', 'more spam', 2), message('did:plc:alice', 'fine', 3));
		await channel.pin(spam.uri);
		await channel.hide(spam.uri);
		await channel.ban('did:plc:bob');
		expect(write.create.mock.calls.map(([collection, record]) => [collection, record])).toEqual([
			[
				'place.stream.chat.pinnedRecord',
				expect.objectContaining({
					$type: 'place.stream.chat.pinnedRecord',
					pinnedMessage: spam.uri
				})
			],
			['place.stream.chat.gate', { $type: 'place.stream.chat.gate', hiddenMessage: spam.uri }],
			[
				'app.bsky.graph.block',
				expect.objectContaining({ $type: 'app.bsky.graph.block', subject: 'did:plc:bob' })
			]
		]);
		expect(texts(channel)).toEqual(['fine']);
	});

	it('leaves the chat as it was when moderating or deleting fails', async () => {
		const { channel, emit } = open(writer('create'));
		const spam = message('did:plc:bob', 'spam', 1);
		emit(spam, message('did:plc:alice', 'fine', 2));
		await expect(channel.hide(spam.uri)).rejects.toThrow('offline');
		await expect(channel.ban('did:plc:bob')).rejects.toThrow('offline');
		expect(texts(channel)).toEqual(['spam', 'fine']);
		// Still there if the node repeats it, and new messages from the account still show.
		emit(spam, message('did:plc:bob', 'later', 3));
		expect(texts(channel)).toEqual(['spam', 'fine', 'later']);
	});

	it.each(['gate', 'deletion', 'block'] as const)(
		'a failed optimistic hide does not undo a remote %s',
		async (kind) => {
			const { channel, emit } = open(writer('create'));
			const original = message('did:plc:bob', 'original', 1);
			const reply = { ...message('did:plc:alice', 'reply', 2, original), replyTo: original };
			emit(original, reply, pin(original));
			const hiding = channel.hide(original.uri);
			expect(channel.pinned).toBeNull();
			emit(
				kind === 'gate'
					? { $type: 'place.stream.chat.gate', hiddenMessage: original.uri }
					: kind === 'deletion'
						? { ...original, deleted: true }
						: { $type: 'place.stream.defs#blockView', record: { subject: original.author.did } }
			);
			await expect(hiding).rejects.toThrow('offline');
			emit(original, pin(original));
			expect(texts(channel)).toEqual(['reply']);
			expect(channel.messages[0].replyTo).toBeUndefined();
			expect(channel.pinned).toBeNull();
		}
	);

	it('restores quotes and a pin after a failed hide even without the original in history', async () => {
		const { channel, emit } = open(writer('create'));
		const original = message('did:plc:bob', 'original', 1);
		const reply = { ...message('did:plc:alice', 'reply', 2, original), replyTo: original };
		emit(reply, pin(original));
		const hiding = channel.hide(original.uri);
		expect(channel.messages[0].replyTo).toBeUndefined();
		expect(channel.pinned).toBeNull();
		await expect(hiding).rejects.toThrow('offline');
		expect(channel.messages[0].replyTo).toEqual(original);
		expect(channel.pinned?.message).toEqual(original);
	});

	it('puts a message and a reaction back when deleting them fails', async () => {
		const { channel, emit } = open(writer('delete'));
		const first = message('did:plc:alice', 'hello', 1);
		const own = message(viewer.did, 'mine', 2);
		const reaction = message(viewer.did, '🔥', 3, first);
		emit(first, own, reaction);
		await expect(channel.remove(own.uri)).rejects.toThrow('offline');
		await expect(channel.react(first, '🔥', viewer)).rejects.toThrow('offline');
		expect(texts(channel)).toEqual(['hello', 'mine']);
		expect(channel.reactions.get(first.uri)?.[0].by).toHaveLength(1);
	});

	it('keeps applying updates after being closed mid-batch and reopened', () => {
		const channel = new Channel(streamer);
		channel.connect();
		const before = FakeSocket.last;
		before.onopen?.();
		// Queued, then closed before the batch is applied.
		before.onmessage?.({ data: JSON.stringify(message('did:plc:alice', 'dropped', 1)) });
		channel.close();
		vi.advanceTimersByTime(100);
		expect(channel.messages).toEqual([]);

		channel.connect();
		const after = FakeSocket.last;
		expect(after).not.toBe(before);
		after.onopen?.();
		after.onmessage?.({ data: JSON.stringify(message('did:plc:alice', 'after reopening', 2)) });
		// A late message on the old socket is ignored.
		before.onmessage?.({ data: JSON.stringify(message('did:plc:alice', 'stale', 3)) });
		vi.advanceTimersByTime(100);
		expect(texts(channel)).toEqual(['after reopening']);
	});

	it('opens one socket however often connect is called', () => {
		const channel = new Channel(streamer);
		channel.connect();
		const first = FakeSocket.last;
		channel.connect();
		channel.connect();
		expect(FakeSocket.last).toBe(first);
		expect(FakeSocket.opened).toBe(1);
		// Also while waiting to retry after a drop.
		first.onclose?.();
		channel.connect();
		expect(FakeSocket.opened).toBe(1);
		vi.advanceTimersByTime(1000);
		expect(FakeSocket.opened).toBe(2);
		channel.close();
	});
});
