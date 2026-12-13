// Which search of the npm package @sunsided/heuristic-search an algorithm page runs, and the
// grids it runs on. The package searches a graph whose edges come from a function, so the
// page sees each expansion as a call of that function: the order is the package's own. Plain
// code, without the package: the page imports it.

import { literal } from '../literal.ts';

export interface Grid {
	name: string;
	/** `#` is a wall, `~` mud that costs MUD to enter, `S` the start and `G` the goal. */
	rows: string[];
}

export const MUD = 4;

/** The first is the one a page opens with, unless a run names another. */
export const GRIDS: Grid[] = [
	{
		name: 'Mud',
		rows: [
			'................',
			'..S.....~.......',
			'........~.......',
			'....#####~~..G..',
			'........~.......',
			'........~.......',
			'................',
			'................'
		]
	},
	{
		name: 'Rooms',
		rows: [
			'...#......#.....',
			'.S.#......#.....',
			'...#..#...#..G..',
			'......#.........',
			'...#..#...#.....',
			'####..######.###',
			'................',
			'................'
		]
	},
	{
		name: 'Small',
		rows: ['............', '.....#......', '..S..#.G....', '.....#......', '............']
	}
];

/** The functions of the package that a page can run. Each takes a problem and options. */
export type Call =
	| 'bfs'
	| 'dijkstra'
	| 'aStar'
	| 'weightedAStar'
	| 'gbfs'
	| 'fringeSearch'
	| 'dfs'
	| 'depthLimitedDfs'
	| 'iddfs'
	| 'idaStar'
	| 'idaStarTt'
	| 'rbfs'
	| 'smaStar'
	| 'beamSearch'
	| 'beamStackSearch'
	| 'araStar'
	| 'anaStar'
	| 'focalSearch'
	| 'ees'
	| 'dps'
	| 'mhaStar'
	| 'lazySp'
	| 'bidirectionalBfs'
	| 'bidirectionalDijkstra'
	| 'nbs'
	| 'dibbs'
	| 'baeStar'
	| 'mm';

export interface SearchRun {
	call: Call;
	/** Options of the call that are data. */
	options: Record<string, unknown>;
	/**
	 * Options of the call that are functions, as JavaScript source over `h` (the distance to
	 * the goal) and `cost` (of entering a cell). The page runs the same text it shows.
	 */
	functions?: Record<string, string>;
	/** What to look for; inline rich text. */
	hint: string;
	/** The name of the grid the page opens with. Default: the first. */
	opens?: string;
}

/** The searches from both ends: the graph needs `predecessors`. */
export const BIDIRECTIONAL = new Set<Call>([
	'bidirectionalBfs',
	'bidirectionalDijkstra',
	'nbs',
	'dibbs',
	'baeStar',
	'mm'
]);
/** The searches that ignore a heuristic, so the page passes none. */
const BLIND = new Set<Call>([
	'bfs',
	'dijkstra',
	'dfs',
	'depthLimitedDfs',
	'iddfs',
	'bidirectionalBfs',
	'bidirectionalDijkstra'
]);
export const informed = (call: Call) => !BLIND.has(call);
/** The searches that start again from the start, with nothing kept but a bound. */
export const RESTARTS = new Set<Call>(['iddfs', 'idaStar', 'idaStarTt', 'lazySp']);

/** A safety net for the reader's runs: the most expansions of any run. */
export const LIMIT = 50_000;

export const RUNS: Record<string, SearchRun> = {
	'breadth-first-search': {
		call: 'bfs',
		options: {},
		hint: 'Cells are expanded in the order they were found, ring after ring around the start. Mud costs more, but breadth-first search counts steps, not costs.'
	},
	'dijkstras-algorithm': {
		call: 'dijkstra',
		options: {},
		hint: 'The cheapest cell from the start is expanded next, so the expanded cells spread out in every direction, more slowly through the mud.'
	},
	'a-star': {
		call: 'aStar',
		options: {},
		hint: 'Cells are expanded by their cost from the start plus the Manhattan distance to the goal. The search heads for the goal and spreads out only where a wall is in the way.'
	},
	'weighted-a-star': {
		call: 'weightedAStar',
		options: { weight: 3 },
		hint: 'The distance to the goal counts three times, so the search runs straight at the goal and expands fewer cells than A*. Its path costs at most three times the cheapest.'
	},
	'greedy-best-first-search': {
		call: 'gbfs',
		options: {},
		hint: 'Only the distance to the goal orders the cells, not the cost so far. The search expands few cells, and its path need not be the cheapest.'
	},
	'fringe-search': {
		call: 'fringeSearch',
		options: {},
		hint: 'A* without a priority queue: the fringe is a list visited in rounds, each with a higher threshold on the cost from the start plus the distance to the goal.'
	},
	dfs: {
		call: 'dfs',
		options: {},
		hint: 'The search follows one way as deep as it can and goes back only where it runs out of cells. It finds a path, not the cheapest.'
	},
	'depth-limited-dfs': {
		call: 'depthLimitedDfs',
		options: { depth: 20 },
		hint: 'Depth-first search that turns back after 20 steps. Without a memory of the cells on other branches, it may expand a cell many times.'
	},
	iddfs: {
		call: 'iddfs',
		options: {},
		opens: 'Small',
		hint: 'Depth-limited searches with a limit of 1, 2, 3, … steps: each starts again from the start, and the first goal it meets is the fewest steps away. The number of paths grows fast with the limit, so the page opens on a small grid; on the others the search stops at the limit of expansions.'
	},
	'ida-star': {
		call: 'idaStar',
		options: {},
		hint: 'Depth-first searches with a rising threshold on the cost from the start plus the distance to the goal. Each starts again from the start and remembers nothing, so it expands cells again in every round.'
	},
	'ida-star-with-transposition-table': {
		call: 'idaStarTt',
		options: { capacity: 64 },
		hint: 'IDA* that remembers the cells it has seen, here up to 64, with the cheapest way there. It skips a cell it reached more cheaply before, and needs fewer expansions than IDA*.'
	},
	rbfs: {
		call: 'rbfs',
		options: {},
		hint: 'A best-first search with memory for one path only: it goes back when another branch looks better, and forgets what lies below. Cells are expanded again when it returns.'
	},
	'sma-star': {
		call: 'smaStar',
		options: { memory: 40 },
		hint: 'A* that keeps at most 40 cells. When memory is full, it drops the worst leaf and keeps its value in the parent, and expands it again if that branch turns out best after all.'
	},
	'beam-search': {
		call: 'beamSearch',
		options: { width: 4 },
		hint: 'Only the 4 best cells of each depth are kept, the others dropped for good. The search is fast, but it can miss every goal.'
	},
	'beam-stack-search': {
		call: 'beamStackSearch',
		options: { width: 4 },
		hint: 'A beam search of width 4 that goes back for the cells it left out. The path appears with the first goal and gets cheaper; when the search is complete, it is the cheapest.'
	},
	'ara-star': {
		call: 'araStar',
		options: { weights: [3, 2, 1.5, 1] },
		hint: 'Weighted A* with the weights 3, 2, 1.5 and 1, one after the other, keeping what it has learned. A first path comes fast, and each weight improves it, until the last finds the cheapest.'
	},
	'ana-star': {
		call: 'anaStar',
		options: {},
		hint: 'An anytime search without a weight to choose: it expands the cell that most promises to improve the best path so far, and ends with the cheapest.'
	},
	'focal-search': {
		call: 'focalSearch',
		options: { weight: 2 },
		functions: { focal: '(s) => h(s)' },
		hint: 'Among the cells whose cost estimate is at most twice the lowest, the search expands the one closest to the goal. The path costs at most twice the cheapest.'
	},
	ees: {
		call: 'ees',
		options: { weight: 2 },
		functions: { costToGo: '(s) => h(s)', distanceToGo: '(s) => h(s)' },
		hint: 'Explicit Estimation Search expands the cell that seems nearest to the goal among those its best guess of the cost allows, within twice the cheapest cost.'
	},
	dps: {
		call: 'dps',
		options: { weight: 2 },
		hint: 'Dynamic Potential Search expands the cell most likely to lead to a path within twice the cheapest cost, as the cheapest cost known so far rises.'
	},
	'mha-star': {
		call: 'mhaStar',
		options: { heuristicWeight: 2, anchorWeight: 2 },
		functions: { heuristics: '[(s) => 3 * h(s)]' },
		hint: 'One admissible heuristic, the distance to the goal, anchors the search; a second one, three times the distance, may lead faster. Expansions take turns between them, and the path costs at most four times the cheapest.'
	},
	lazysp: {
		call: 'lazySp',
		options: {},
		functions: { evaluate: '(from, action, to) => cost(to)' },
		hint: 'The graph says every step costs 1; the true cost, more in the mud, is known only once an edge is evaluated. LazySP plans a path, evaluates its edges, and plans again until every edge of its path is known.'
	},
	'bidirectional-bfs': {
		call: 'bidirectionalBfs',
		options: {},
		hint: 'Breadth-first search from the start and from the goal, one whole layer at a time, always on the side with the smaller frontier, until a new layer meets the other side.'
	},
	'bidirectional-dijkstra': {
		call: 'bidirectionalDijkstra',
		options: {},
		hint: "Dijkstra's algorithm from both ends. The search stops when no path through the cells still open can beat the best one where the two sides met."
	},
	nbs: {
		call: 'nbs',
		options: {},
		hint: 'Near-Optimal Bidirectional Search expands cells in pairs, one from each side, whose lower bound is lowest, so both sides expand alike. It expands at most twice the cells that any search from both ends with these heuristics must.'
	},
	dibbs: {
		call: 'dibbs',
		options: {},
		hint: 'Each side orders its cells by twice the cost so far plus the estimate to the far end, less the estimate back to its own end. That grows where a heuristic was too low, and the side with the lower value expands next.'
	},
	'bae-star': {
		call: 'baeStar',
		options: {},
		hint: 'BAE* orders cells as DIBBS does, by twice the cost so far plus the estimate to the far end, less the estimate back to the own end. Here it differs only in which side expands: the one with fewer cells seen.'
	},
	mm: {
		call: 'mm',
		options: {},
		hint: 'Each side orders its cells by the larger of the estimate through them and twice their cost so far. So neither side expands a cell past half the cheapest cost, and the two meet in the middle.'
	}
};

/** The grid a page opens with. */
export const opening = (run: SearchRun) => GRIDS.find((g) => g.name === run.opens) ?? GRIDS[0];

/** The program that does what the page does, to copy. */
export function program(run: SearchRun, grid: Grid): string {
	const both = BIDIRECTIONAL.has(run.call);
	const lazy = run.call === 'lazySp';
	const fns = Object.entries(run.functions ?? {}).map(([k, v]) => `${k}: ${v}`);
	const options = literal({ maxExpansions: LIMIT, ...run.options }).replace(
		/ \}$/,
		fns.length ? `, ${fns.join(', ')} }` : ' }'
	);
	const problem = [
		'graph',
		'start',
		'goal',
		...(informed(run.call) ? ['heuristic: h'] : []),
		...(both && informed(run.call) ? ['backwardHeuristic: (s) => distance(s, start)'] : [])
	].join(', ');
	return `// npm install @sunsided/heuristic-search
import { ${run.call} } from '@sunsided/heuristic-search';

// '#' is a wall, '~' mud that costs ${MUD} to enter, S the start and G the goal.
const rows = [
${grid.rows.map((r) => `\t'${r}'`).join(',\n')}
];
const width = rows[0].length;
const cells = rows.join('');
const start = cells.indexOf('S');
const goal = cells.indexOf('G');
const cost = (s) => (cells[s] === '~' ? ${MUD} : 1);
const distance = (a, b) =>
	Math.abs((a % width) - (b % width)) + Math.abs(Math.floor(a / width) - Math.floor(b / width));
const h = (s) => distance(s, goal);
// The cells next to s, right, down, left and up, that are on the grid and not walls.
const neighbors = (s) =>
	[[1, 0], [0, 1], [-1, 0], [0, -1]]
		.map(([dx, dy]) => [(s % width) + dx, Math.floor(s / width) + dy])
		.filter(([x, y]) => x >= 0 && x < width && y >= 0 && y < rows.length)
		.map(([x, y]) => y * width + x)
		.filter((n) => cells[n] !== '#');
${lazy ? '// Lower bounds of the costs: evaluate tells the true ones.\n' : ''}const graph = {
	type: 'implicit',
	successors: (s) => neighbors(s).map((n) => ({ state: n, cost: ${lazy ? '1' : 'cost(n)'} }))${
		both
			? `,
	predecessors: (s) => neighbors(s).map((n) => ({ state: n, cost: cost(s) }))`
			: ''
	}
};
const result = ${run.call}({ ${problem} }, ${options});
console.log(result);`;
}
