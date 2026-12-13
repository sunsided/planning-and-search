// The genetic algorithm of the npm package @sunsided/evolutionary-planning on paths in a grid,
// for the page of GA path planning, and on tours of cities, for the page of the genetic
// algorithm. Plain code, without the package: the page imports it.

import { random } from './control.ts';
import { literal } from '../literal.ts';

export interface GraphRun {
	options: Record<string, unknown>;
	/** What to look for; inline rich text. */
	hint: string;
}

/** A grid of `.` (free) and `@` (blocked), 4-connected, from start to goal. */
export interface Grid {
	name: string;
	rows: string[];
	/** Cells, counted row by row. */
	start: number;
	goal: number;
}

/** The cities of a tour: a circle of the package, or points of their own. */
export interface Cities {
	name: string;
	circle?: number;
	points?: [number, number][];
}

/** The first is the one a page opens with. */
export const GRIDS: Grid[] = [
	{
		name: 'Rooms',
		rows: [
			'.....@.....@....',
			'.....@.....@....',
			'...........@....',
			'.....@..........',
			'@.@@@@@@.@@@@.@@',
			'.....@.....@....',
			'.....@..........',
			'...........@....',
			'.....@.....@....',
			'.....@.....@....'
		],
		start: 0,
		goal: 159
	},
	{
		name: 'Wall',
		rows: [
			'................',
			'................',
			'.......@........',
			'.......@........',
			'.......@........',
			'.......@........',
			'.......@........',
			'.......@........',
			'................',
			'................'
		],
		start: 80,
		goal: 95
	},
	{
		name: 'Maze',
		rows: [
			'......@.........',
			'.@@@@.@.@@@@@@@.',
			'.@....@.@.......',
			'.@.@@@@.@.@@@@@@',
			'.@......@.@.....',
			'.@@@@@@@@.@.@@@.',
			'..........@...@.',
			'@@@@@@@.@@@@@.@.',
			'..............@.',
			'.@@@@@@@@@@@@@@.'
		],
		start: 0,
		goal: 159
	}
];

const scatter = (count: number, seed: number, around: [number, number][] = [[0.5, 0.5]]) => {
	const next = random(seed);
	const spread = around.length > 1 ? 0.12 : 0.5;
	return Array.from({ length: count }, (_, i): [number, number] => {
		const [x, y] = around[i % around.length];
		return [
			+(x + (next() * 2 - 1) * spread).toFixed(3),
			+(y + (next() * 2 - 1) * spread).toFixed(3)
		];
	});
};

/** The first is the one a page opens with. */
export const TOURS: Cities[] = [
	{ name: 'Circle', circle: 24 },
	{ name: 'Scattered', points: scatter(30, 7) },
	{
		name: 'Clusters',
		points: scatter(30, 3, [
			[0.2, 0.25],
			[0.75, 0.3],
			[0.45, 0.8]
		])
	}
];

export const PATH: GraphRun = {
	options: { populationSize: 50, maxEvaluations: 2_000 },
	hint: 'The first paths are random walks without loops, far longer than needed. Crossover joins two paths where they share a cell, and mutation reroutes a stretch; the best path straightens out, often until it is as short as the shortest one.'
};

export const TOUR: GraphRun = {
	options: {
		populationSize: 50,
		maxEvaluations: 10_000,
		crossover: { type: 'edgeRecombination' },
		scheme: 'steadyStateIfBetter'
	},
	hint: 'The same algorithm on orders of cities. Edge recombination keeps the roads that both parents use, and two children at a time replace the worst members if they are better. The crossings of the first tours untangle; on the circle it finds the shortest tour, around the circle.'
};

/** The program that does what the page does, to copy. */
export function pathProgram(run: GraphRun, grid: Grid, seed: number): string {
	const rows = grid.rows.map((r) => `\t'${r}'`).join(',\n');
	return `// npm install @sunsided/evolutionary-planning
import { geneticAlgorithm, pathCost, shortestPath } from '@sunsided/evolutionary-planning';

const graph = { type: 'grid', rows: [
${rows}
] };
const problem = { graph, start: ${grid.start}, goal: ${grid.goal} };
const result = geneticAlgorithm({ type: 'path', ...problem }, (path) => pathCost(graph, path), ${literal({ ...run.options, seed })});
console.log(result.best.genome, result.best.cost, shortestPath(problem).cost);`;
}

export function tourProgram(run: GraphRun, cities: Cities, seed: number): string {
	const tour = cities.circle
		? `Tour.circle(${cities.circle})`
		: `new Tour(${JSON.stringify(cities.points).replace(/,/g, ', ')})`;
	return `// npm install @sunsided/evolutionary-planning
import { Tour, geneticAlgorithm } from '@sunsided/evolutionary-planning';

const tour = ${tour};
const space = { type: 'permutation', length: tour.cities.length };
const result = geneticAlgorithm(space, (order) => tour.length(order), ${literal({ ...run.options, seed })});
console.log(result.best.genome, result.best.cost);
tour.free();`;
}
