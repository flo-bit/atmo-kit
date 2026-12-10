import {
	CheckCircle,
	CircleDashed,
	CircleDot,
	CircleSlash,
	GitMerge,
	GitPullRequest,
	GitPullRequestClosed
} from '@sketchyicons/svelte';
import type { TangledIssueState } from './types.js';

const issues = {
	open: CircleDot,
	completed: CheckCircle,
	merged: CheckCircle,
	closed: CircleSlash,
	unknown: CircleDashed
};
const pulls = {
	open: GitPullRequest,
	merged: GitMerge,
	completed: GitMerge,
	closed: GitPullRequestClosed,
	unknown: GitPullRequest
};

/** The icon of an issue or pull request in a state. */
export const stateIcon = (kind: 'issue' | 'pull', state: TangledIssueState) =>
	(kind === 'pull' ? pulls : issues)[state];
