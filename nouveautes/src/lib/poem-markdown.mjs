// Markdown plugin for the poems.
const base = (process.env.ASTRO_BASE ?? '').replace(/\/$/, '');

export const poemMarkdown = {
	name: 'poem-markdown',
	options: { position: true },
	// Markdown merges consecutive blank lines into one: put the extra ones back.
	before(root, context) {
		root.children.forEach((node, i) => {
			const previous = root.children[i - 1];
			if (!previous || previous.type === 'yaml') return;
			const blank = node.position.start.line - previous.position.end.line - 1;
			if (blank > 1) context.insertBefore(node, { type: 'html', value: '<br>'.repeat(blank - 1) });
		});
	},
	// An indented line is part of the poem's layout, not a block of computer code.
	code(node) {
		if (node.lang) return;
		const children = node.value.split('\n').flatMap((line, i) => [
			...(i ? [{ type: 'break' }] : []),
			{ type: 'text', value: `\u00a0\u00a0\u00a0\u00a0${line}` },
		]);
		return { type: 'paragraph', children };
	},
	// A line break typed in a poem is a line break on the site.
	text(node, context) {
		if (!node.value.includes('\n')) return;
		const parts = node.value.split('\n').flatMap((value, i) => [
			...(i ? [{ type: 'break' }] : []),
			...(value ? [{ type: 'text', value }] : []),
		]);
		context.replaceNode(node, parts);
	},
	// Photos of poemes/images are served as they are (public/poem-images links to that folder).
	// Astro's own image processing fails on poem file names containing "?" or "#".
	image(node, context) {
		const name = /^(?:\.\/)?images\/(.+)$/.exec(node.url)?.[1];
		if (name) context.setProperty(node, 'url', `${base}/poem-images/${name}`);
	},
};
