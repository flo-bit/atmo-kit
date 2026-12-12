const plainAvatar =
	/^(https:\/\/cdn\.bsky\.app\/img\/)(avatar(?:_thumbnail)?)(\/plain\/did:[a-z0-9]+:[\w.:%-]+\/[a-zA-Z0-9]+)(?:@(jpe?g|webp|png))?$/;

/** Preserve alpha on plain Bluesky avatars. Other URLs pass through without validation. */
export function blueskyAvatarUrl(src: string, thumbnail = false): string {
	const match = plainAvatar.exec(src);
	if (!match) return src;
	const [, base, preset, path, format] = match;
	const output = format === 'png' ? 'png' : 'webp';
	return `${base}${thumbnail ? 'avatar_thumbnail' : preset}${path}@${output}`;
}
