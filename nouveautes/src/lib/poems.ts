// The poems, in site order: the numbered ones first (`numero`), then the others oldest first,
// by their `date` or, without one, by the day their file was added to the repository.
import { execFileSync } from 'node:child_process';
import { basename } from 'node:path';
import { getCollection, type CollectionEntry } from 'astro:content';

export interface Poem {
	entry: CollectionEntry<'poems'>;
	slug: string;
	number: number;
	title: string;
	author: string;
	link?: string;
	/** "AAAA-MM-JJ", when the file gives one. */
	date?: string;
	/** "12 mars 2024" */
	dateLabel?: string;
	/** The text without its Markdown marks, for the excerpt and the search. */
	text: string;
}

// Accepts 2024-03-12 (with or without a time) and 12/03/2024.
const isoDate = (value: string | Date | null | undefined) => {
	if (value instanceof Date) return value.toISOString().slice(0, 10);
	const text = value?.trim() ?? '';
	const french = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
	const iso = french
		? `${french[3]}-${french[2].padStart(2, '0')}-${french[1].padStart(2, '0')}`
		: /^\d{4}-\d{2}-\d{2}/.exec(text)?.[0];
	return iso && !Number.isNaN(Date.parse(iso)) ? iso : undefined;
};

const dateLabel = (iso: string) =>
	new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(iso));

const plainText = (markdown: string) =>
	markdown
		.replace(/!\[[^\]]*\]\([^)]*\)/g, '')
		.replace(/\\(\p{P}|\p{S})/gu, '$1')
		.replace(/[ \t]+$/gm, '')
		.trim();

// File name -> day it first appeared in git (renames followed). Needs the full history.
function addedDates() {
	const added = new Map<string, string>();
	try {
		const log = execFileSync(
			'git',
			['-c', 'core.quotePath=false', 'log', '-M', '--diff-filter=AR', '--name-status', '--format=@%cI', '--', '.'],
			{ cwd: '../poemes', encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
		);
		const currentName = new Map<string, string>();
		let day = '';
		for (const line of log.split('\n')) {
			if (line.startsWith('@')) {
				day = line.slice(1);
				continue;
			}
			const [status, from, to] = line.split('\t');
			if (!from) continue;
			const name = basename(currentName.get(to ?? from) ?? to ?? from);
			if (status.startsWith('R')) currentName.set(from, name);
			added.set(name, day); // newest first: the oldest day wins
		}
	} catch {
		// No git history available: new poems are then ordered by file name.
	}
	return added;
}

export async function getPoems(): Promise<Poem[]> {
	const added = addedDates();
	const now = new Date().toISOString();
	const entries = (await getCollection('poems')).filter((e) => e.body?.trim());
	const sortable = entries.map((entry) => {
		const file = basename(entry.filePath!);
		const date = isoDate(entry.data.date);
		return { entry, file, date, order: entry.data.numero ?? Infinity, day: date ?? added.get(file) ?? now };
	});
	sortable.sort((a, b) =>
		a.order !== b.order ? (a.order < b.order ? -1 : 1) : a.day.localeCompare(b.day) || a.file.localeCompare(b.file, 'fr'),
	);

	const slugs = new Set<string>();
	return sortable.map(({ entry, file, date }, i) => {
		const base =
			entry.data.id ??
			(file
				.replace(/\.md$/, '')
				.normalize('NFD')
				.replace(/\p{M}/gu, '')
				.toLowerCase()
				.replace(/[^a-z0-9]+/g, '-')
				.replace(/^-|-$/g, '') || 'poeme');
		let slug = base;
		for (let n = 2; slugs.has(slug); n++) slug = `${base}-${n}`;
		slugs.add(slug);
		return {
			entry,
			slug,
			number: i + 1,
			title: entry.data.titre?.trim() || file.replace(/\.md$/, '').trim(),
			author: entry.data.auteur?.trim() || 'Thierry Montreuil',
			link: entry.data.lien ?? undefined,
			date,
			dateLabel: date && dateLabel(date),
			text: plainText(entry.body!),
		};
	});
}
