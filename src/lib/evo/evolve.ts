// Runs the genetic algorithm of the crate, compiled to WebAssembly, on paths in a grid and on
// tours of cities. Like solve.ts, only the build and worker.ts may import it.

import * as evo from '@sunsided/evolutionary-planning';
import type { GridFrame, TourFrame } from '../traces/types.ts';
import type { Cities, Grid, GraphRun } from './graphs.ts';
import type { Outcome } from './solve.ts';

/** The most frames: several generations share one if there are more. */
const FRAMES = 80;

const n = (x: number) => x.toLocaleString('en-US');
const STOPS: Record<string, string> = {
	budget: 'at the limit of evaluations',
	stagnation: 'when it made no more progress'
};

/**
 * Runs the algorithm and splits its candidates into generations: the package evaluates the
 * candidates of a generation in order, then reports its end.
 */
function generations<G>(run: GraphRun, space: object, cost: (genome: G) => number, seed: number) {
	const seen: G[] = [];
	let best = { genome: undefined as G | undefined, cost: Infinity };
	const marks: { end: number; generation: number; best: G; cost: number }[] = [];
	const result = evo.geneticAlgorithm(
		space as evo.Space,
		(genome: G) => {
			const c = cost(genome);
			seen.push(genome);
			if (c < best.cost) best = { genome, cost: c };
			return c;
		},
		{
			...run.options,
			seed,
			onEvent: (e: evo.Event) => {
				if (e.type === 'generation')
					marks.push({
						end: seen.length,
						generation: e.stats.generations,
						best: best.genome!,
						cost: best.cost
					});
			}
		}
	) as unknown as evo.Outcome<G>;
	if (seen.length > (marks.at(-1)?.end ?? 0))
		marks.push({
			end: seen.length,
			generation: result.stats.generations,
			best: best.genome!,
			cost: best.cost
		});
	const every = Math.ceil(marks.length / FRAMES);
	const shown = marks.filter((_, i) => (i + 1) % every === 0 || i === marks.length - 1);
	return { seen, shown, result, best };
}

export function route(run: GraphRun, grid: Grid, seed: number): Outcome {
	const graph = { type: 'grid' as const, rows: grid.rows };
	const problem = { graph, start: grid.start, goal: grid.goal };
	const { seen, shown, result, best } = generations<number[]>(
		run,
		{ type: 'path', ...problem },
		(path) => evo.pathCost(graph, path) ?? Infinity,
		seed
	);
	const shortest = evo.shortestPath(problem)!.cost;
	const width = grid.rows[0].length;
	let from = 0;
	const frames: GridFrame[] = shown.map((m) => {
		const cells = new Set(seen.slice(from, m.end).flat());
		from = m.end;
		return {
			open: [...cells],
			closed: [],
			current: null,
			path: m.best,
			note: `Generation ${n(m.generation)} · ${n(m.end)} evaluations · best cost ${n(m.cost)}`
		};
	});
	return {
		trace: {
			scene: {
				kind: 'grid',
				width,
				height: grid.rows.length,
				walls: [...grid.rows.join('')].flatMap((c, i) => (c === '@' ? [i] : [])),
				costs: [],
				start: grid.start,
				goal: grid.goal
			},
			frames,
			legend: `${grid.name}, 4-connected: from the dot to the ring.`,
			key: [
				['open', 'on a path of the generation'],
				['path', 'best path so far'],
				['wall', 'wall']
			]
		},
		summary: `Best path cost ${n(best.cost)} after ${n(result.stats.evaluations)} evaluations; the shortest costs ${n(shortest)}. It stopped ${STOPS[result.stop] ?? result.stop}.`
	};
}

export function tour(run: GraphRun, cities: Cities, seed: number): Outcome {
	const t = cities.circle ? evo.Tour.circle(cities.circle) : new evo.Tour(cities.points!);
	try {
		const points = t.cities.map(([x, y]): [number, number] => [+x.toFixed(3), +y.toFixed(3)]);
		const { shown, result, best } = generations<number[]>(
			run,
			{ type: 'permutation', length: points.length },
			(order) => t.length(order),
			seed
		);
		const length = (c: number) => n(+c.toFixed(3));
		const frames: TourFrame[] = shown.map((m) => ({
			order: m.best,
			note: `Generation ${n(m.generation)} · ${n(m.end)} evaluations · best length ${length(m.cost)}`
		}));
		const optimum = cities.circle
			? `; the shortest is ${length(evo.Tour.circleOptimum(cities.circle))}`
			: '';
		return {
			trace: {
				scene: { kind: 'tour', cities: points },
				frames,
				legend: `${cities.name}: ${points.length} cities; a tour visits each once and returns.`
			},
			summary: `Best tour length ${length(best.cost)} after ${n(result.stats.evaluations)} evaluations${optimum}. It stopped ${STOPS[result.stop] ?? result.stop}.`
		};
	} finally {
		t.free();
	}
}
