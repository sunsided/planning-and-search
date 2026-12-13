// Runs the genetic algorithm of the crate, compiled to WebAssembly, on paths in a grid, tours of
// cities, programs and plans, and its MAP-Elites and evolutionary programmer. Like solve.ts,
// only the build and worker.ts may import it.

import * as evo from '@sunsided/evolutionary-planning';
import type { ArchiveFrame, ChartFrame, GridFrame, TourFrame } from '../traces/types.ts';
import type { Cities, Grid, GraphRun } from './graphs.ts';
import {
	BINS,
	DIMENSIONS,
	EVALUATIONS,
	PLANNERS,
	SPACE,
	XS,
	descriptor,
	error,
	evaluate,
	problems,
	sas,
	show,
	type Budget,
	type Niche,
	type Target,
	type Task
} from './programs.ts';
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

/** Frames of MAP-Elites, and the levels of cost they tell apart. */
const MAP_FRAMES = 40;
const LEVELS = 8;

/**
 * Runs MAP-Elites and keeps a copy of its map: a child takes a cell that is empty or whose elite
 * costs more, which is the package's rule, so the copy is the package's map at every point.
 */
export function illuminate(run: GraphRun, niche: Niche, seed: number): Outcome {
	const f = evo[niche.cost];
	const b = niche.bound;
	const bin = (v: number) =>
		Math.min(BINS - 1, Math.max(0, Math.floor(((v + b) / (2 * b)) * BINS)));
	const map = new Map<number, number>();
	const snapshots: { evaluations: number; map: Map<number, number> }[] = [];
	const total = run.options.maxEvaluations as number;
	let evaluations = 0;
	const result = evo.mapElites(
		{ type: 'real', lower: Array(DIMENSIONS).fill(-b), upper: Array(DIMENSIONS).fill(b) },
		(x: number[]) => {
			const cost = f(x);
			const d = descriptor(x);
			const cell = bin(d[0]) * BINS + bin(d[1]);
			if (!(map.get(cell)! <= cost)) map.set(cell, cost);
			if (++evaluations % (total / MAP_FRAMES) === 0)
				snapshots.push({ evaluations, map: new Map(map) });
			return { cost, descriptor: d };
		},
		{ ...run.options, grid: { lower: [-b, -b], upper: [b, b], bins: [BINS, BINS] }, seed }
	);
	const costs = [...snapshots.flatMap((s) => [...s.map.values()]), ...map.values()];
	const low = Math.min(...costs);
	const span = Math.log1p(Math.max(...costs) - low) || 1;
	const level = (c: number) => 1 + Math.round((LEVELS - 1) * (1 - Math.log1p(c - low) / span));
	const best = (m: Map<number, number>) => Math.min(...m.values());
	const frames: ArchiveFrame[] = snapshots.map((s) => ({
		levels: Array.from({ length: BINS * BINS }, (_, c) =>
			s.map.has(c) ? level(s.map.get(c)!) : 0
		).join(''),
		note: `${n(s.evaluations)} evaluations · ${s.map.size} of ${BINS * BINS} cells · cheapest elite ${n(+best(s.map).toPrecision(3))}`
	}));
	const sorted = result.elites.map((e) => e.cost).sort((x, y) => x - y);
	return {
		trace: {
			scene: { kind: 'archive', bins: BINS, lower: [-b, -b], upper: [b, b] },
			frames,
			legend: `${niche.name} of ${DIMENSIONS} values: across, the mean of the first three; up, the mean of the last three.`,
			key: [['cost', 'cost of the cell’s elite, high to low']]
		},
		summary: `${result.elites.length} of ${BINS * BINS} cells reached after ${n(result.stats.evaluations)} evaluations. The cheapest elite costs ${n(+sorted[0].toPrecision(3))}, the median one ${n(+sorted[sorted.length >> 1].toPrecision(3))}.`
	};
}

/** The range of a chart around some values, with a margin. */
const around = (values: number[], margin = 0.1): [number, number] => {
	const lo = Math.min(...values);
	const hi = Math.max(...values);
	const m = (hi - lo || 1) * margin;
	return [+(lo - m).toFixed(3), +(hi + m).toFixed(3)];
};

export function regress(run: GraphRun, target: Target, seed: number): Outcome {
	const { shown, result, best } = generations<number[]>(
		run,
		SPACE,
		(program) => error(program, target),
		seed
	);
	const [lo, hi] = around(XS.map(target.f), 0.25);
	const curve = Array.from({ length: 41 }, (_, i) => -1 + i / 20);
	const frames: ChartFrame[] = shown.map((m) => ({
		line: curve.map((x): [number, number] => [
			x,
			+Math.max(lo, Math.min(hi, evaluate(m.best, x))).toFixed(3)
		]),
		text: [show(m.best)],
		note: `Generation ${n(m.generation)} · ${n(m.end)} evaluations · error ${n(+m.cost.toFixed(3))}`
	}));
	const exact = best.cost < 1e-9;
	return {
		trace: {
			scene: {
				kind: 'chart',
				lower: [-1, lo],
				upper: [1, hi],
				labels: ['x', 'value'],
				points: XS.map((x): [number, number] => [x, +target.f(x).toFixed(4)])
			},
			frames,
			legend: `${target.name}: the 21 points of ${target.formula} from -1 to 1.`,
			key: [
				['city', 'point to match'],
				['plan', 'best program so far']
			]
		},
		summary: exact
			? `Found a program through all 21 points after ${n(result.stats.evaluations)} evaluations, with ${best.genome!.length} symbols.`
			: `Best error ${n(+best.cost.toFixed(3))} after ${n(result.stats.evaluations)} evaluations, with ${best.genome!.length} symbols.`
	};
}

const SCHEMES = {
	generational: 'generational',
	steadyState: 'steady state',
	steadyStateIfBetter: 'steady state if better'
};

/** The settings of a planner, in three lines. */
function settings(p: evo.Planner): string[] {
	const s = p.selection;
	const selection = {
		tournament: `a tournament of ${'size' in s ? s.size : ''}`,
		truncation: `the best ${'fraction' in s ? Math.round(s.fraction * 100) : ''} %`,
		roulette: 'roulette',
		ranking: `ranking, pressure ${'pressure' in s ? s.pressure : ''}`
	}[s.type];
	return [
		`selection: ${selection} · elitism ${p.elitism}`,
		`crossover ${p.crossoverRate} · mutation ${p.mutationRate}`,
		`population ${p.populationSize} · detour search ${p.maxExpansions} · ${SCHEMES[p.scheme]}`
	];
}

/**
 * Runs the evolutionary programmer with more and more planners. Its meta-GA starts the same way
 * at every budget, so each run goes on where the one before stopped.
 */
export function tune(run: GraphRun, budget: Budget, seed: number): Outcome {
	const grids = problems();
	const runs: { planners: number; planner: evo.Planner; score: number }[] = [];
	for (let planners = PLANNERS.step; planners <= PLANNERS.last; planners += PLANNERS.step)
		runs.push({
			planners,
			...evo.evolvePlanner(grids, {
				...(run.options as { populationSize: number }),
				planners,
				evaluations: budget.evaluations,
				seed
			})
		});
	const pct = (score: number) => +(score * 100).toFixed(1);
	const line = runs.map((r): [number, number] => [r.planners, pct(r.score)]);
	const frames: ChartFrame[] = runs.map((r, i) => ({
		line: line.slice(0, i + 1),
		text: settings(r.planner),
		note: `${r.planners} planners tried · the best finds paths ${n(pct(r.score))} % longer than the shortest`
	}));
	const last = runs.at(-1)!;
	return {
		trace: {
			scene: {
				kind: 'chart',
				lower: [0, 0],
				upper: [PLANNERS.last, Math.max(1, ...line.map(([, y]) => Math.ceil(y * 1.15)))],
				labels: ['planners tried', '% longer than the shortest'],
				points: []
			},
			frames,
			legend: `The three grids of GA path planning, with ${budget.evaluations} paths per planner and grid.`,
			key: [['plan', 'best planner so far']]
		},
		summary: `After ${last.planners} planners, the best finds paths ${n(pct(last.score))} % longer than the shortest on average, with ${budget.evaluations} paths per grid.`
	};
}

/** Runs the genetic algorithm on a SAS+ task with more and more evaluations. */
export function plan(run: GraphRun, task: Task, seed: number): Outcome {
	const text = sas(task);
	const frames: ChartFrame[] = [];
	const line: [number, number][] = [];
	let last: evo.PlanOutcome | undefined;
	for (let e = EVALUATIONS.step; e <= EVALUATIONS.last; e += EVALUATIONS.step) {
		last = evo.evolvePlan(text, { ...run.options, maxEvaluations: e, seed });
		if (last.plan) line.push([e, last.cost!]);
		frames.push({
			line: [...line],
			text: last.plan ? last.plan.map((s) => s.name) : [],
			note: last.plan
				? `${n(e)} evaluations · plan cost ${last.cost} in ${last.plan.length} steps`
				: `${n(e)} evaluations · no plan reaches the goal yet`
		});
	}
	const costs = line.map(([, c]) => c);
	return {
		trace: {
			scene: {
				kind: 'chart',
				lower: [0, 0],
				upper: [EVALUATIONS.last, Math.max(1, ...costs.map((c) => Math.ceil(c * 1.15)))],
				labels: ['evaluations', 'plan cost'],
				points: []
			},
			frames,
			legend: `${task.name}: a truck at ${task.places[0]} carries ${task.parcels.map(([a, b], i) => `p${i + 1} from ${task.places[a]} to ${task.places[b]}`).join(', ')}. Roads and their costs: ${task.roads.map(([a, b, c]) => `${task.places[a]}–${task.places[b]} ${c}`).join(', ')}; loading and unloading cost 1.`,
			key: [['plan', 'cheapest plan so far']]
		},
		summary: last?.plan
			? `Plan cost ${last.cost} in ${last.plan.length} steps after ${n(EVALUATIONS.last)} evaluations.`
			: `No plan reached the goal in ${n(EVALUATIONS.last)} evaluations.`
	};
}
