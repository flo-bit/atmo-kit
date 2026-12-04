/**
 * Texts whose Markdown, without the keep options, must be written exactly as Kit 0.29 wrote it.
 * Since 0.31 a code fence's whole info string is kept (the fixture has it).
 */
export const cases = [
	'+++\na = 1\n+++',
	'+++\ntitle = "x"\n+++\n\nBody',
	'---\ntitle: x\n---\n\nBody',
	'---\ntitle: x\n---\nBody',
	'\uFEFF---\ntitle: x\n---\n\nBody',
	'<div>x</div>\n\nA <b>b</b> c',
	'<Note>\nHello **x**\n</Note>',
	'<!-- c -->\nText',
	'- a\n<div>x</div>',
	'# H\n<div>x</div>',
	'5. Combining.\n<img src="a.gif" />\n\nNext.',
	'Ref<HTMLDivElement> and Map<string, number>',
	'| a | b |\n| --- | --- |\n| one<br>two | x |',
	'Hello <a\nhref="x">link</a>\n===',
	'a\r\nb\r\n\r\nc',
	'a\r\nb\nc',
	'- a\n\n* b',
	'**`x`** and [`y`](/docs)',
	'> [!NOTE]\n> hi',
	'```js title="a"\nx\n```'
];
