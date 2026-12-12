// Which solver of the npm package @sunsided/mapf-search an algorithm page runs. The algorithms
// that need more than one start and one goal per agent (CBS-TA, FOCBS, MO-CBS, rendezvous,
// PIBT*_T) have no entry: their instances do not fit the text maps.

import { parseMap } from './map.ts';

export interface Run {
	/** The function the package exports. */
	solver: string;
	options: Record<string, string | number | boolean>;
	/** What to look for; inline rich text. */
	hint: string;
}

// Expansions and not a time limit: the same map gives the same result on every machine. Enough
// for every example map with a plan, and few enough to stop within seconds on the one without.
const LIMIT = { maxExpansions: 10_000 };
const run = (solver: string, hint: string, options: Run['options'] = {}): Run => ({
	solver,
	options: { ...LIMIT, ...options },
	hint
});
const improvement = (options: Run['options']) =>
	run(
		'cbs',
		'This is plain CBS with only this improvement on. Compare the expansions with the page of CBS, where all of them are on.',
		{ preset: 'plain', ...options }
	);

export const RUNS: Record<string, Run> = {
	cbs: run('cbs', 'All improvements are on. The plan has the lowest possible sum of costs.'),
	bypass: improvement({ bypass: true }),
	'prioritizing-conflicts': improvement({ prioritizeConflicts: true }),
	'conflict-avoidance-table': improvement({ conflictAvoidance: true }),
	'disjoint-splitting': improvement({ splitting: 'disjoint' }),
	'cg-heuristic': improvement({ heuristic: 'cg' }),
	'dg-heuristic': improvement({ heuristic: 'dg' }),
	'wdg-heuristic': improvement({ heuristic: 'wdg', maxExpansions: 2_000 }),
	'cbs-id': run('cbsId', 'Agents that never meet are solved apart. The plan is optimal.'),
	ecbs: run('ecbs', 'With `weight: 1.5`, the plan costs at most 1.5 times the optimum.', {
		weight: 1.5
	}),
	icts: run('icts', 'The plan has the lowest possible sum of costs.'),
	'epea-star': run('epea', 'The plan has the lowest possible sum of costs.'),
	'm-star': run('mstar', 'The plan has the lowest possible sum of costs.', {
		maxExpansions: 300_000
	}),
	pbs: run('pbs', 'The plan is usually good, but nothing guarantees it.'),
	'mapf-lns2': run('lns2', 'It starts from a plan with collisions and repairs it.'),
	lacam: run('lacam', 'It always finds a plan if there is one; try the map without a solution.'),
	'lacam-star': run(
		'lacamStar',
		'It improves its plan until the limit, so it does more expansions than LaCAM for a cheaper plan.'
	),
	pibt: run(
		'pibt',
		'Try the ring: agent a is home already, and PIBT never gets both home at once.'
	),
	'cooperative-a-star': run('caStar', 'Agents plan in alphabetical order; later ones give way.'),
	'whca-star': run('whcaStar', 'Agents plan a few steps ahead, take some of them and plan again.'),
	adpp: run('adpp', 'Agents plan on their own and repair their plans as messages arrive.')
};

export const MAPS: { name: string; text: string }[] = [
	{ name: 'One door', text: 'ab.@.cd\n.......\n...@...\nCD.@.AB' },
	{ name: 'Passing place', text: '@@.@@\naB.Ab' },
	{ name: 'Ring', text: 'ab.\nB@.\n...' },
	{ name: 'No solution', text: 'aB.Ab' }
];

/** The program that does what the page does, to copy. Throws on a map that does not parse. */
export function program({ solver, options }: Run, text: string): string {
	const { instance } = parseMap(text);
	const rows = instance.graph.rows.map((r) => `\t\t\t'${r}'`).join(',\n');
	const agents = instance.agents
		.map(({ start, goal }) => `\t\t{ start: ${start}, goal: ${goal} }`)
		.join(',\n');
	const opts = Object.entries(options)
		.map(([k, v]) => `${k}: ${typeof v === 'string' ? `'${v}'` : v}`)
		.join(', ');
	return `// npm install @sunsided/mapf-search
import { ${solver} } from '@sunsided/mapf-search';

const instance = {
	graph: {
		type: 'grid',
		rows: [
${rows}
		]
	},
	// Cells count row by row: y * width + x.
	agents: [
${agents}
	]
};
const result = ${solver}(instance, { ${opts} });
console.log(result.status, result.solution?.paths);`;
}
