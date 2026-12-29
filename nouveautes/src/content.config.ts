// One Markdown file per poem in ../poemes. Every header field is optional, so that a file
// containing nothing but the text of a poem is valid.
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const poems = defineCollection({
	loader: glob({
		base: '../poemes',
		pattern: ['**/*.md', '!LISEZMOI.md'],
		// The default id lower-cases the file name, so "Amour" and "amour" would overwrite each other.
		generateId: ({ entry, data }) => String(data.id ?? entry.replace(/\.md$/, '')),
	}),
	schema: z.object({
		titre: z.coerce.string().nullish(),
		auteur: z.string().nullish(),
		date: z.union([z.string(), z.date()]).nullish(),
		numero: z.number().nullish(),
		id: z.coerce.string().nullish(),
		lien: z.string().nullish(),
	}),
});

export const collections = { poems };
