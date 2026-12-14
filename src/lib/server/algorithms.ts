// Algorithm pages, assembled at build time: the curated list (content/algorithms.json), the
// released implementations (the sync's crates.json), the per-algorithm content
// (content/algorithms/<slug>/), the pseudocode parsed and the trace run. Only the server
// reads this; pages get exactly what they show.

import { check, findCycle, type Meta } from '#lib/algorithm-meta.js';
import { parse, type Line } from '#lib/pseudo.js';
import { ALGORITHMS, docsItem, type Algorithm } from '#lib/algorithms.js';
import type { Demo as EvoDemo } from '#lib/components/organisms/EvoRunner.svelte';
import type { Demo as MapfDemo } from '#lib/components/organisms/MapfRunner.svelte';
import { CONTROL, LAYOUTS } from '#lib/evo/control.js';
import { drive } from '#lib/evo/drive.js';
import { illuminate, plan, regress, route, tour, tune } from '#lib/evo/evolve.js';
import { FRONTS, PARETO } from '#lib/evo/fronts.js';
import { GRIDS, PATH, TOUR, TOURS } from '#lib/evo/graphs.js';
import { trade } from '#lib/evo/pareto.js';
import { BUDGETS, ELITES, GP, NICHES, PROGRAMMER, SAS, TARGETS, TASKS } from '#lib/evo/programs.js';
import { PROBLEMS, RUNS as EVO_RUNS } from '#lib/evo/runs.js';
import { solve as optimize } from '#lib/evo/solve.js';
import { RUNS as GAMES, opening as gameOf } from '#lib/games/games.js';
import { solve as play } from '#lib/games/solve.js';
import { RUNS, opening } from '#lib/mapf/runs.js';
import { solve } from '#lib/mapf/solve.js';
import { RUNS as ROUTING, opening as diagramOf } from '#lib/routing/diagrams.js';
import { solve as routeDiagram } from '#lib/routing/solve.js';
import { RUNS as SEARCH, opening as gridOf } from '#lib/search/grids.js';
import { solve as search } from '#lib/search/solve.js';
import { CRATES, categoryOf } from '#lib/registry.js';
import { TRACES, type Trace } from '#lib/traces/index.js';

const metas = import.meta.glob('/content/algorithms/*/meta.json', {
	eager: true,
	import: 'default'
});
const listings = import.meta.glob('/content/algorithms/*/pseudocode.txt', {
	eager: true,
	query: '?raw',
	import: 'default'
});
const slugOf = (path: string) => path.split('/').at(-2)!;

/** Algorithms with at least one released implementation: the ones that get a page. */
export const RELEASED: Algorithm[] = ALGORITHMS.filter((a) =>
	CRATES.some((c) => c.algorithms.includes(a.slug))
);
const released = new Set(RELEASED.map((a) => a.slug));
const known = {
	slugs: new Set(ALGORITHMS.map((a) => a.slug)),
	traces: new Set(Object.keys(TRACES))
};

const META = new Map<string, Meta>(
	Object.entries(metas).map(([path, m]) => [slugOf(path), check(slugOf(path), m, known)])
);
const PSEUDO = new Map<string, Line[]>(
	Object.entries(listings).map(([path, text]) => [slugOf(path), parse(text as string, path)])
);
{
	const cycle = findCycle(
		new Map([...META].map(([s, m]) => [s, m.lineage.flatMap((l) => (l.slug ? [l.slug] : []))]))
	);
	if (cycle) throw new Error(`algorithm lineage loops: ${cycle.join(' → ')}`);
}

export interface Relative {
	slug: string | null;
	name: string;
	relation: string;
	/** A page to link to; null when the algorithm has no released page here. */
	linked: boolean;
}

type Demo = ({ kind: 'mapf' } & MapfDemo) | ({ kind: 'evo' } & EvoDemo);

/** What a page runs, in order, with the run each opens with. */
function demos(slug: string): Demo[] {
	const evo = (d: EvoDemo): Demo => ({ kind: 'evo', ...d });
	const all: (Demo | false)[] = [
		!!RUNS[slug] && {
			kind: 'mapf',
			run: RUNS[slug],
			outcome: solve(RUNS[slug], opening(RUNS[slug]).text)
		},
		!!EVO_RUNS[slug] &&
			evo({
				task: 'optimize',
				slug,
				run: EVO_RUNS[slug],
				outcome: optimize(EVO_RUNS[slug], PROBLEMS[0], 1)
			}),
		!!CONTROL[slug] &&
			evo({
				task: 'drive',
				slug,
				run: CONTROL[slug],
				outcome: drive(CONTROL[slug], LAYOUTS[0], 1)
			}),
		!!PARETO[slug] &&
			evo({ task: 'trade', slug, run: PARETO[slug], outcome: trade(PARETO[slug], FRONTS[0], 1) }),
		slug === 'ga-path-planning' &&
			evo({ task: 'route', slug, run: PATH, outcome: route(PATH, GRIDS[0], 1) }),
		slug === 'genetic-algorithm' &&
			evo({ task: 'tour', slug, run: TOUR, outcome: tour(TOUR, TOURS[0], 1) }),
		slug === 'map-elites' &&
			evo({ task: 'illuminate', slug, run: ELITES, outcome: illuminate(ELITES, NICHES[0], 1) }),
		slug === 'genetic-programming' &&
			evo({ task: 'regress', slug, run: GP, outcome: regress(GP, TARGETS[0], 1) }),
		slug === 'evolutionary-programmer' &&
			evo({ task: 'tune', slug, run: PROGRAMMER, outcome: tune(PROGRAMMER, BUDGETS[0], 1) }),
		slug === 'ga-over-sas-plus-plans' &&
			evo({ task: 'plan', slug, run: SAS, outcome: plan(SAS, TASKS[0], 1) }),
		!!SEARCH[slug] &&
			evo({
				task: 'search',
				slug,
				run: SEARCH[slug],
				outcome: search(SEARCH[slug], gridOf(SEARCH[slug]))
			}),
		!!GAMES[slug] &&
			evo({
				task: 'game',
				slug,
				run: GAMES[slug],
				outcome: play(GAMES[slug], gameOf(GAMES[slug]), 1)
			}),
		!!ROUTING[slug] &&
			evo({
				task: 'diagram',
				slug,
				run: ROUTING[slug],
				outcome: routeDiagram(ROUTING[slug], diagramOf(ROUTING[slug]))
			})
	];
	return all.filter((d) => d !== false);
}

export interface AlgorithmPage {
	slug: string;
	name: string;
	aliases: string[];
	kind: string;
	hue: number;
	description: string | null;
	refs: string[];
	papers: Meta['papers'];
	buildsOn: Relative[];
	builtUponBy: Relative[];
	pseudocode: Line[] | null;
	trace: Trace | null;
	/** Solvers to run in the page; none where the crate has no build for the browser. */
	demos: Demo[];
	implementations: {
		crate: string;
		summary: string;
		feature: string | null;
		items: { name: string; href: string }[];
	}[];
}

const nameOf = (slug: string) => ALGORITHMS.find((a) => a.slug === slug)?.name ?? slug;

export function algorithmPage(slug: string): AlgorithmPage | null {
	const a = RELEASED.find((x) => x.slug === slug);
	if (!a) return null;
	const meta = META.get(slug);
	const impls = a.implementations.filter((i) =>
		CRATES.find((c) => c.name === i.crate)?.algorithms.includes(slug)
	);
	const builtUponBy: Relative[] = [];
	for (const [other, m] of META)
		for (const l of m.lineage)
			if (l.slug === slug)
				builtUponBy.push({
					slug: other,
					name: nameOf(other),
					relation: l.relation,
					linked: released.has(other)
				});
	return {
		slug,
		name: a.name,
		aliases: a.aliases,
		kind: a.kind,
		hue: categoryOf(impls[0].crate)!.hue,
		description: meta?.description ?? null,
		refs: a.refs,
		papers: meta?.papers ?? [],
		buildsOn: (meta?.lineage ?? []).map((l) => ({
			slug: l.slug,
			name: l.slug ? nameOf(l.slug) : l.name!,
			relation: l.relation,
			linked: l.slug !== null && released.has(l.slug)
		})),
		builtUponBy: builtUponBy.sort((x, y) => x.name.localeCompare(y.name)),
		pseudocode: PSEUDO.get(slug) ?? null,
		trace: meta?.trace ? TRACES[meta.trace]() : null,
		demos: demos(slug),
		implementations: impls.map((i) => ({
			crate: i.crate,
			summary: i.summary,
			feature: i.feature,
			items: i.items.map((n) => ({ name: n, href: docsItem(i.crate, n) }))
		}))
	};
}
