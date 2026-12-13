// Real crates from the snapshot, so stories show what the site shows.
import type { CrateRef } from '#lib/components/molecules/CrateRefList.svelte';
import { CATEGORIES, categoryOf, crate, type Crate } from '#lib/registry.js';

export const mapf = crate('mapf-search') as Crate;
export const pddl = crate('pddl-validate') as Crate;
export const category = (name: string) => categoryOf(name)!;
export const href = (name: string) => `#${name}`;
export const refs = (names: string[], note?: string): CrateRef[] =>
	names.map((name) => ({ name, href: href(name), hue: categoryOf(name)?.hue, note }));
export const allCategories = CATEGORIES.map((c) => ({
	category: c,
	crates: c.crates.map((n) => crate(n) as Crate)
}));

import { createRawSnippet } from 'svelte';

/** A children snippet of fixed text, for components that take one. */
export const text = (s: string) =>
	createRawSnippet(() => ({ render: () => `<span>${s.replace(/</g, '&lt;')}</span>` }));

import { algorithmsOf } from '#lib/algorithms.js';
import { entries } from '#lib/search-index.js';

/** The site's search entries, linking nowhere. */
export const searchEntries = entries({ crate: href, category: href, algorithm: href });
export const loadSearch = async () => searchEntries;
/** A crate's algorithms as its page lists them. */
export const algorithmItems = (name: string) =>
	algorithmsOf(name).map((a) => ({ ...a, href: href(a.slug) }));
export const go = (href: string) => console.info('go', href);

import aStarListing from '../../../../content/algorithms/a-star/pseudocode.txt?raw';
import aStarMeta from '../../../../content/algorithms/a-star/meta.json';
import { parse as parsePseudo } from '#lib/pseudo.js';
import { TRACES } from '#lib/traces/index.js';
import type { GridFrame, Trace } from '#lib/traces/types.js';

// A made-up search along the middle row of a small grid, so that stories need no WebAssembly;
// the site takes its grid searches from heuristic-search.
const cells = Array.from({ length: 9 }, (_, x) => 19 + x);
const gridTrace: Trace = {
	scene: {
		kind: 'grid',
		width: 12,
		height: 5,
		walls: [5, 17, 41, 53],
		costs: [[31, 4]],
		start: 18,
		goal: 28
	},
	frames: cells.map((c, k): GridFrame => ({
		open: [c + 1, c - 12, c + 12],
		closed: cells.slice(0, k),
		current: k === cells.length - 1 ? null : c,
		path: k === cells.length - 1 ? [18, ...cells, 28] : [],
		note: k === cells.length - 1 ? 'A path of cost 10.' : `Expansion ${k + 1}.`
	})),
	legend: 'A made-up search on a small grid.'
};

/** The A* pilot page's content, as the server assembles it. */
export const aStar = {
	listing: parsePseudo(aStarListing),
	papers: aStarMeta.papers as import('#lib/algorithm-meta.js').Paper[],
	gridTrace,
	planeTrace: TRACES['plane/rrt-star']()
};

import { AUDIENCES } from '#lib/audiences.js';

/** The overview's audience cards, linking nowhere. */
export const audienceCards = AUDIENCES.map((a) => ({
	title: a.title,
	teaser: a.teaser,
	href: '#'
}));
