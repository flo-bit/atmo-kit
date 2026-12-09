/**
 * `@atmo-dev/kit/page-editor/core`: the headless page editor. For now (E1) only its types; E2
 * adds the save pipeline, E4 the document, commands, history, selection and clipboard.
 */
export type * from './types.js';
export type { PageDocument, PageTask, StoredPage, StoredRecord } from '../../types/records.js';
export type { SaveError, SaveResult, SimplifiedTask } from '../../types/save.js';
export type {
	AnyPureCardType,
	NodePatch,
	PureCardType,
	SettingsField,
	SettingsFieldKind,
	SettingsProps,
	WriteContext
} from '../../types/card.js';
