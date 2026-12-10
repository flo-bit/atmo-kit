import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '../routes/layout.css';
import LinkEmbed from '../lib/components/LinkEmbed.svelte';
import {
	TangledActivity,
	TangledCode,
	TangledRepoCard,
	TangledRepoList,
	getActivity,
	getRepo,
	getRepos,
	tangledLinkEmbeds,
	type RecordWriter,
	type TangledRepo
} from '../lib/tangled.js';
import { recordedFetch } from '../playground/tangled/fixtures.js';

const OPPI = 'did:plc:qfpnj4og54vl56wngdriaxug';
const snippetUrl = 'https://tangled.org/strings/oppi.li/3lvy2qbitmw22';
const olderSnippetUrl = 'https://tangled.org/strings/toms.tngl.sh/3lvvzy4fycu22';

// Read through Kit's readers from the recordings, without pictures from the image CDN.
async function repo(owner: string, name: string): Promise<TangledRepo> {
	const found = (await getRepo(owner, name, { fetch: recordedFetch() }))!;
	return { ...found, owner: { did: found.owner.did, handle: found.owner.handle } };
}

function writer(fail = false) {
	return {
		create: vi.fn(async (collection: string) => {
			if (fail) throw new Error('Not signed in');
			return { uri: `at://${OPPI}/${collection}/3new` };
		}),
		delete: vi.fn(async () => {
			if (fail) throw new Error('Not signed in');
		})
	} satisfies RecordWriter;
}

describe('Tangled link embeds', () => {
	it('show the ordinary link while loading and when the read fails', async () => {
		let fail!: (error: Error) => void;
		const fetch = vi.fn(
			() => new Promise<Response>((_, reject) => (fail = reject))
		) as unknown as typeof globalThis.fetch;
		const { container } = await render(LinkEmbed, {
			url: snippetUrl,
			embeds: tangledLinkEmbeds({ fetch })
		});
		const link = page.getByRole('link', { name: snippetUrl });
		await expect.element(link).toBeVisible();
		await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
		fail(new TypeError('offline'));
		await new Promise((resolve) => setTimeout(resolve, 50));
		await expect.element(link).toHaveAttribute('href', snippetUrl);
		expect(container.querySelector('pre')).toBeNull();
	});

	it('show the ordinary link when there is nothing to show', async () => {
		const fetch = recordedFetch({
			'GET https://api.tangled.org/xrpc/org.tangled.track.getTicketView?uri=at%3A%2F%2Fdid%3Aplc%3Aj5hmlfdrwkvtxm7cjmu7j2is%2Forg.tangled.track.ticket%2F99999':
				{ status: 404, body: { error: 'RecordNotFound' } },
			'GET https://api.tangled.org/xrpc/org.tangled.feed.countComments?subject=at%3A%2F%2Fdid%3Aplc%3Aj5hmlfdrwkvtxm7cjmu7j2is%2Forg.tangled.track.ticket%2F99999':
				{ status: 200, body: { count: 0 } }
		});
		const url = 'https://tangled.org/tangled.org/core/issues/99999';
		await render(LinkEmbed, { url, embeds: tangledLinkEmbeds({ fetch }) });
		await vi.waitFor(() =>
			expect(fetch.calls.some((call) => call.includes('getTicketView'))).toBe(true)
		);
		await new Promise((resolve) => setTimeout(resolve, 50));
		await expect.element(page.getByRole('link', { name: url })).toBeVisible();
	});

	it('show a snippet in the current form, with its description', async () => {
		await render(LinkEmbed, {
			url: snippetUrl,
			embeds: tangledLinkEmbeds({ fetch: recordedFetch() })
		});
		await expect.element(page.getByText('scanner.go')).toBeVisible();
		await expect.element(page.getByText(/type Scanner\[T any\] struct/)).toBeVisible();
		const source = page.getByRole('link', {
			name: 'sql struct scanner with reflection and iterators'
		});
		await expect.element(source).toHaveAttribute('href', snippetUrl);
		await expect.element(page.getByRole('button', { name: /Show \d+ more lines/ })).toBeVisible();
	});

	it('show a snippet in the older form', async () => {
		await render(LinkEmbed, {
			url: olderSnippetUrl,
			embeds: tangledLinkEmbeds({ fetch: recordedFetch() })
		});
		await expect.element(page.getByText('hello.js')).toBeVisible();
		await expect.element(page.getByText('console.log("hello world!")')).toBeVisible();
		await expect
			.element(page.getByRole('link', { name: 'View on Tangled' }))
			.toHaveAttribute('href', olderSnippetUrl);
	});

	it('show the linked lines of a file with their numbers, fewer in compact places', async () => {
		const url = 'https://tangled.org/tangled.org/core/blob/master/flake.nix#L10-L40';
		const { container } = await render(LinkEmbed, {
			url,
			compact: true,
			embeds: tangledLinkEmbeds({ fetch: recordedFetch() })
		});
		await expect.element(page.getByText('flake.nix')).toBeVisible();
		await expect.element(page.getByText('tangled.org/core · master')).toBeVisible();
		await expect.element(page.getByRole('button', { name: 'Show 23 more lines' })).toBeVisible();
		const numbers = container.querySelector('pre[aria-hidden="true"]')!.textContent!.split('\n');
		expect(numbers).toEqual(['10', '11', '12', '13', '14', '15', '16', '17']);
	});

	it('show a merged pull request and a commit', async () => {
		const fetch = recordedFetch();
		await render(LinkEmbed, {
			url: 'https://tangled.org/tangled.org/core/pulls/4937/latest',
			embeds: tangledLinkEmbeds({ fetch })
		});
		await expect.element(page.getByText('cli: hide misc subcommands & flags')).toBeVisible();
		await expect.element(page.getByText('Merged')).toBeVisible();
		await expect.element(page.getByText('tangled.org/core #4937')).toBeVisible();
		await render(LinkEmbed, {
			url: 'https://tangled.org/tangled.org/core/commit/c974f84',
			embeds: tangledLinkEmbeds({ fetch })
		});
		await expect.element(page.getByText('c974f84', { exact: true })).toBeVisible();
	});

	it('wait for a click before loading when the app asks for it', async () => {
		const fetch = recordedFetch();
		await render(LinkEmbed, {
			url: snippetUrl,
			embeds: tangledLinkEmbeds({ fetch }),
			clickToLoad: true
		});
		const load = page.getByRole('button', { name: 'Load code snippet' });
		await expect.element(load).toBeVisible();
		expect(fetch.calls).toEqual([]);
		await load.click();
		await expect.element(page.getByText('scanner.go')).toBeVisible();
	});
});

describe('TangledRepoCard', () => {
	it('shows the counts and no Star button without a writer', async () => {
		await render(TangledRepoCard, { repo: await repo('tangled.org', 'core') });
		await expect
			.element(page.getByRole('link', { name: 'tangled.org/core' }))
			.toHaveAttribute('href', 'https://tangled.org/tangled.org/core');
		await expect.element(page.getByText('Monorepo for Tangled')).toBeVisible();
		await expect.element(page.getByText('1.7K')).toBeVisible();
		await expect.element(page.getByRole('img', { name: 'Forks' })).toBeVisible();
		expect(page.getByRole('button').elements()).toHaveLength(0);
	});

	it('shows a fork without stars, and its source', async () => {
		await render(TangledRepoCard, { repo: await repo('oppi.li', 'jacquard-fork') });
		await expect.element(page.getByText('Forked from boltless.me/jacquard')).toBeVisible();
		expect(page.getByRole('img', { name: 'Stars' }).elements()).toHaveLength(0);
	});

	it('stars through the writer and shows it at once', async () => {
		const write = writer();
		const fetch = recordedFetch({
			[`GET https://api.tangled.org/xrpc/org.tangled.feed.getStar?actor=${OPPI}&subject=did:plc:2t4zbwdaozkeqiroevv3onaj`]:
				{ status: 404, body: { error: 'RecordNotFound' } }
		});
		await render(TangledRepoCard, {
			repo: await repo('oppi.li', 'jacquard-fork'),
			write,
			viewer: OPPI,
			fetch
		});
		const button = page.getByRole('button', { name: 'Star' });
		await expect.element(button).toBeEnabled();
		await button.click();
		await expect.element(page.getByRole('button', { name: 'Starred 1' })).toBeVisible();
		expect(write.create).toHaveBeenCalledWith('org.tangled.feed.star', {
			$type: 'org.tangled.feed.star',
			subject: {
				$type: 'org.tangled.feed.star#repo',
				identity: 'did:plc:2t4zbwdaozkeqiroevv3onaj'
			},
			createdAt: expect.any(String)
		});
	});

	it('knows an earlier star and takes it back', async () => {
		const write = writer();
		await render(TangledRepoCard, {
			repo: await repo('tangled.org', 'core'),
			write,
			viewer: OPPI,
			fetch: recordedFetch()
		});
		const button = page.getByRole('button', { name: 'Starred 1.7K' });
		await expect.element(button).toBeEnabled();
		await button.click();
		await expect.element(page.getByRole('button', { name: /^Star 1\.7K$/ })).toBeVisible();
		expect(write.delete).toHaveBeenCalledWith(`at://${OPPI}/org.tangled.feed.star/3mmqsph32yf22`);
	});

	it('takes the star back when the write fails', async () => {
		const write = writer(true);
		await render(TangledRepoCard, { repo: await repo('oppi.li', 'jacquard-fork'), write });
		await page.getByRole('button', { name: 'Star' }).click();
		await expect.element(page.getByRole('button', { name: 'Try again' })).toBeVisible();
		expect(page.getByText('Starred').elements()).toHaveLength(0);
	});
});

it('TangledRepoList shows an account’s repositories without repeating the owner', async () => {
	const { repos } = await getRepos('oppi.li', { limit: 6 }, { fetch: recordedFetch() });
	await render(TangledRepoList, { repos });
	await expect.element(page.getByRole('link', { name: 'clap-man' })).toBeVisible();
	expect(page.getByRole('link').elements()).toHaveLength(6);
	expect(page.getByText('oppi.li/').elements()).toHaveLength(0);
});

it('TangledActivity shows months, busiest repositories first', async () => {
	const { months } = await getActivity('oppi.li', { months: 3 }, { fetch: recordedFetch() });
	const { container } = await render(TangledActivity, { months, repos: 2 });
	await expect.element(page.getByText('December 2026')).toBeVisible();
	await expect.element(page.getByText('221 commits in 8 repositories')).toBeVisible();
	const december = container.querySelector('ol > li')!;
	const busiest = [...december.querySelectorAll('li a')].slice(0, 2).map((a) => a.textContent);
	expect(busiest).toEqual(['tangled.org/core', 'oppi.li/clap-man']);
	await expect.element(page.getByText('blog: private data alpha')).toBeVisible();
	await expect.element(page.getByRole('img', { name: 'Merged' }).first()).toBeVisible();
});

it('TangledCode copies its text and highlights by file name', async () => {
	const writeText = vi.fn(async () => {});
	vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
	const code = 'const answer = 42;';
	const { container } = await render(TangledCode, { code, path: 'a/b.ts' });
	await vi.waitFor(() =>
		expect(container.querySelector('.hljs-keyword')?.textContent).toBe('const')
	);
	await userEvent.click(page.getByRole('button', { name: 'Copy code' }));
	expect(writeText).toHaveBeenCalledWith(code);
	await expect.element(page.getByRole('button', { name: 'Copied' })).toBeVisible();
	vi.unstubAllGlobals();
});
