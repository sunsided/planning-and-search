// Which solver of the npm package @sunsided/mapf-search an algorithm page runs, and how it reads
// the text map. Plain code, without the package: the page imports it.

import { parseMap } from './map.ts';

/**
 * How a solver reads the map, where it is not one start and one goal per agent:
 * - `alone`: space-time A* plans each agent on its own, so their paths may collide.
 * - `tasks`: the capital letters are goals that any agent may take.
 * - `unassigned`: an agent without a capital letter has no goal; it only makes way.
 * - `pareto`: two costs, time and risk: a step costs 1, and 1 more into a cell next to a wall.
 * - `rendezvous`: the agents must be able to talk every few steps, within RANGE steps.
 * - `turns`: the agents face east at the start and need a step for each quarter turn.
 */
export type Shape = 'plain' | 'alone' | 'tasks' | 'unassigned' | 'pareto' | 'rendezvous' | 'turns';

export interface Run {
	/** The function the package exports. */
	solver: string;
	shape: Shape;
	options: Record<string, string | number | boolean>;
	/** What to look for; inline rich text. */
	hint: string;
	/** The name of the map the page opens with. Default: the first. */
	opens?: string;
}

/** How far, in steps, agents can talk on the page of rendezvous planning. */
export const RANGE = 4;

// Expansions and not a time limit: the same map gives the same result on every machine. Enough
// for every example map with a plan, and few enough to stop within seconds on the one without.
const LIMIT = { maxExpansions: 10_000 };
const run = (
	solver: string,
	hint: string,
	options: Run['options'] = {},
	more: Partial<Run> = {}
): Run => ({ solver, shape: 'plain', options: { ...LIMIT, ...options }, hint, ...more });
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
	adpp: run('adpp', 'Agents plan on their own and repair their plans as messages arrive.'),
	'space-time-a-star': run(
		'spaceTimeAstar',
		'Each agent is planned on its own, without constraints, so the paths collide. Resolving those collisions is the work of CBS, which calls this search for one agent at a time.',
		{},
		{ shape: 'alone' }
	),
	'cbs-ta': run(
		'cbsTa',
		'Here a capital letter is a goal that any agent may take, and CBS-TA also chooses who goes where. On One door the plan costs far less than with fixed goals; even the map without a solution has one.',
		{},
		{ shape: 'tasks' }
	),
	focbs: run(
		'focbs',
		'An agent without a capital letter has no goal: it only makes way. In Make way, b steps into the niche and stays there; with CBS it would have to return.',
		{},
		{ shape: 'unassigned', opens: 'Make way' }
	),
	'mo-cbs': run(
		'moCbs',
		'Two costs: time, and risk, where a step costs 1 and one more into a cell next to a wall. The result is every plan that no other beats in both; the player shows the one with the least risk, which keeps away from the wall.',
		{},
		{ shape: 'pareto', opens: 'Along a wall' }
	),
	rendezvous: run(
		'rendezvous',
		`Every second step, the agents must be able to talk: each within ${RANGE} steps of another, so that a message reaches all of them. They move as a group, and the plan costs more than with CBS.`,
		{ interval: 2 },
		{ shape: 'rendezvous' }
	),
	'pibt-star-t': run(
		'pibtTurns',
		'The agents face east at the start and need a step for each quarter turn, so a step without a move is often a turn. Like PIBT, it never gets both agents home on the ring.',
		{},
		{ shape: 'turns' }
	)
};

export const MAPS: { name: string; text: string }[] = [
	{ name: 'One door', text: 'ab.@.cd\n.......\n...@...\nCD.@.AB' },
	{ name: 'Passing place', text: '@@.@@\naB.Ab' },
	{ name: 'Ring', text: 'ab.\nB@.\n...' },
	{ name: 'Make way', text: '@@.@@\na.b.A' },
	{ name: 'Along a wall', text: '.......\nB.....b\na.....A\n@@@@@@@' },
	{ name: 'No solution', text: 'aB.Ab' }
];

/** The map a page opens with. */
export const opening = (run: Run) => MAPS.find((m) => m.name === run.opens) ?? MAPS[0];

/** The costs of a move or a wait on the page of MO-CBS: time, and risk next to walls. */
export function risk(rows: string[]): (from: number, to: number) => [number, number] {
	const width = rows[0].length;
	const nearWall = (v: number) =>
		[
			[1, 0],
			[-1, 0],
			[0, 1],
			[0, -1]
		].some(([dx, dy]) => rows[Math.floor(v / width) + dy]?.[(v % width) + dx] === '@');
	// A wait costs in both: with a free one, MO-CBS of mapf-search 0.6.5 does not always finish
	// (sunsided/mapf-search#64).
	return (from, to) => [1, 1 + (from !== to && nearWall(to) ? 1 : 0)];
}

/** Which cells can talk on the page of rendezvous planning: free cells within RANGE steps. */
export function talk(rows: string[]): {
	type: 'edges';
	vertexCount: number;
	edges: [number, number][];
	directed: false;
} {
	const width = rows[0].length;
	const cells = rows.join('');
	const free = [...cells].flatMap((c, v) => (c === '.' ? [v] : []));
	const steps = (a: number, b: number) =>
		Math.abs((a % width) - (b % width)) + Math.abs(Math.floor(a / width) - Math.floor(b / width));
	const edges = free.flatMap((a) =>
		free.filter((b) => a < b && steps(a, b) <= RANGE).map((b): [number, number] => [a, b])
	);
	return { type: 'edges', vertexCount: cells.length, edges, directed: false };
}

/** The program that does what the page does, to copy. Throws on a map that does not parse. */
export function program({ solver, shape, options }: Run, text: string): string {
	const { instance } = parseMap(text);
	const rows = instance.graph.rows.map((r) => `\t\t\t'${r}'`).join(',\n');
	const agent = ({ start, goal }: { start: number; goal: number }) =>
		`\t\t{ start: ${start}, goal: ${goal} }`;
	const own = instance.agents.filter((a) => a.start !== a.goal);
	const others = instance.agents.filter((a) => a.start === a.goal);
	const pool = own.map((a) => a.goal).join(', ');
	const agents =
		{
			tasks: `agents: [\n${instance.agents
				.map((a) => `\t\t{ start: ${a.start}, goals: [${a.start === a.goal ? a.start : pool}] }`)
				.join(',\n')}\n\t]`,
			unassigned: `assigned: [\n${own.map(agent).join(',\n')}\n\t],\n\tunassigned: [${others.map((a) => a.start).join(', ')}]`
		}[shape as string] ?? `agents: [\n${instance.agents.map(agent).join(',\n')}\n\t]`;
	const opts = Object.entries(options)
		.map(([k, v]) => `${k}: ${typeof v === 'string' ? `'${v}'` : v}`)
		.join(', ');
	const width = 'const width = instance.graph.rows[0].length;\n';
	const [imports, call] = {
		plain: [
			solver,
			`const result = ${solver}(instance, { ${opts} });
console.log(result.status, result.solution?.paths);`
		],
		alone: [
			'ConstraintSet, conflicts, spaceTimeAstar',
			`// Each agent on its own, without constraints.
const paths = instance.agents.map((agent) =>
	spaceTimeAstar(instance.graph, agent, new ConstraintSet())
);
console.log(paths, conflicts(paths));`
		],
		tasks: [
			solver,
			`const result = ${solver}(instance, { ${opts} });
console.log(result.status, result.solution?.paths);`
		],
		unassigned: [
			solver,
			`const result = ${solver}(instance, { ${opts} });
console.log(result.status, result.solution?.assigned.paths, result.solution?.unassigned);`
		],
		pareto: [
			solver,
			`${width}// Time, and risk: a step costs 1, and 1 more into a cell next to a wall.
const nearWall = (v) =>
	[[1, 0], [-1, 0], [0, 1], [0, -1]].some(
		([dx, dy]) => instance.graph.rows[Math.floor(v / width) + dy]?.[(v % width) + dx] === '@'
	);
const costs = (from, to) => [1, 1 + (from !== to && nearWall(to) ? 1 : 0)];
const result = ${solver}(instance, costs, { ${opts} });
console.log(result.status, result.front.map((plan) => plan.cost));`
		],
		rendezvous: [
			solver,
			`${width}// Free cells within ${RANGE} steps can talk.
const cells = instance.graph.rows.join('');
const free = [...cells].flatMap((c, v) => (c === '.' ? [v] : []));
const steps = (a, b) =>
	Math.abs((a % width) - (b % width)) + Math.abs(Math.floor(a / width) - Math.floor(b / width));
const edges = free.flatMap((a) => free.filter((b) => a < b && steps(a, b) <= ${RANGE}).map((b) => [a, b]));
const comm = { type: 'edges', vertexCount: cells.length, edges, directed: false };
const result = ${solver}(instance, { comm, ${opts} });
console.log(result.status, result.solution?.paths);`
		],
		turns: [
			solver,
			`// Every agent faces east (0) at the start.
const result = ${solver}(instance, { headings: instance.agents.map(() => 0), ${opts} });
console.log(result.status, result.solution?.paths, result.headings);`
		]
	}[shape];
	return `// npm install @sunsided/mapf-search
import { ${imports} } from '@sunsided/mapf-search';

const instance = {
	graph: {
		type: 'grid',
		rows: [
${rows}
		]
	},
	// Cells count row by row: y * width + x.
	${agents}
};
${call}`;
}
