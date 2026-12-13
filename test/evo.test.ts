import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import * as evo from '@sunsided/evolutionary-planning';
import { ALGORITHMS } from '../src/lib/algorithms.ts';
import { CONTROL, LAYOUTS, SHIELD, program as driveProgram } from '../src/lib/evo/control.ts';
import { drive } from '../src/lib/evo/drive.ts';
import { illuminate, plan, regress, route, tour, tune } from '../src/lib/evo/evolve.ts';
import { FRONTS, PARETO, program as tradeProgram } from '../src/lib/evo/fronts.ts';
import { GRIDS, PATH, TOUR, TOURS, pathProgram, tourProgram } from '../src/lib/evo/graphs.ts';
import { trade } from '../src/lib/evo/pareto.ts';
import {
	BINS,
	BUDGETS,
	ELITES,
	GP,
	NICHES,
	PROGRAMMER,
	SAS,
	TARGETS,
	TASKS,
	elitesProgram,
	gpProgram,
	programmerProgram,
	sas,
	sasProgram
} from '../src/lib/evo/programs.ts';
import { PROBLEMS, RUNS, program } from '../src/lib/evo/runs.ts';
import { solve } from '../src/lib/evo/solve.ts';
import type { ArchiveFrame, ChartFrame, ParetoFrame } from '../src/lib/traces/types.ts';

test('every run belongs to an evolutionary-planning algorithm and opens with a short trace', () => {
	for (const [slug, run] of Object.entries(RUNS)) {
		const a = ALGORITHMS.find((x) => x.slug === slug);
		assert.ok(
			a?.implementations.some((i) => i.crate === 'evolutionary-planning'),
			slug
		);
		for (const p of PROBLEMS) {
			const { trace, summary } = solve(run, p, 1);
			assert.ok(trace.scene.kind === 'population', slug);
			assert.ok(trace.frames.length > 1 && trace.frames.length <= 80, `${slug} frames`);
			assert.ok(JSON.stringify(trace).length < 60_000, `${slug} trace size`);
			assert.match(summary, /^Best cost .* after [\d,]+ evaluations; it stopped /, slug);
			const costs = trace.frames.map((f) =>
				Number(/best cost ([^ ]+)/.exec(f.note)![1].replace(/,/g, ''))
			);
			assert.deepEqual(
				costs,
				[...costs].sort((x, y) => y - x),
				`${slug} on ${p.name}: best cost rises`
			);
			assert.match(program(run, p, 1), new RegExp(`import \\{ ${run.optimizer}, ${p.cost} \\}`));
		}
	}
});

test('the runs show what the hints promise', () => {
	const [rosenbrock, rastrigin] = PROBLEMS;
	const best = (slug: string, p = rosenbrock) =>
		Number(/Best cost ([^ ]+)/.exec(solve(RUNS[slug], p, 1).summary)![1]);
	assert.ok(best('cma-es') < 1e-9, 'CMA-ES reaches the end of the valley');
	assert.ok(best('cma-es', rastrigin) > 0.5, 'CMA-ES settles in a local optimum of Rastrigin');
	assert.ok(best('1-plus1-es', rastrigin) > 0.5, 'the (1+1)-ES gets stuck on Rastrigin');
	const notes = solve(RUNS['ipop-cma-es'], rastrigin, 1)
		.trace.frames.map((f) => f.note)
		.join(' ');
	assert.match(notes, /restart 1 with 12 per generation.*restart 2 with 24/);
	assert.deepEqual(solve(RUNS.es, rosenbrock, 7), solve(RUNS.es, rosenbrock, 7), 'a seed repeats');
	const without = (slug: string) => {
		const { memetic, ...options } = RUNS[slug].options;
		assert.ok(memetic, slug);
		return { ...RUNS[slug], options };
	};
	for (const p of PROBLEMS)
		for (const slug of ['memetic-algorithm', 'hygleam']) {
			const plain = Number(/Best cost ([^ ]+)/.exec(solve(without(slug), p, 1).summary)![1]);
			assert.ok(best(slug, p) * 5 < plain, `${slug} gets far closer on ${p.name}`);
		}
});

const quiet = { log() {} };
/** Runs a program of the page, with the package in place of its import line. */
function execute(code: string) {
	const body = code.replace(/^import \{([^}]+)\} from .*$/m, 'const {$1} = lib;');
	new Function('lib', 'console', body)(evo, quiet);
}

test('every MPPI run belongs to an evolutionary-planning algorithm and opens with a short trace', () => {
	for (const [slug, run] of Object.entries(CONTROL)) {
		const a = ALGORITHMS.find((x) => x.slug === slug);
		assert.ok(
			a?.implementations.some((i) => i.crate === 'evolutionary-planning'),
			slug
		);
		const { trace, summary } = drive(run, LAYOUTS[0], 1);
		assert.ok(trace.scene.kind === 'control', slug);
		assert.ok(trace.frames.length > 1 && trace.frames.length <= 80, `${slug} frames`);
		assert.ok(JSON.stringify(trace).length < 100_000, `${slug} trace size`);
		assert.match(summary, /Closest to an obstacle: .* Control change: \d+\.$/, slug);
	}
});

test('the programs of the pages run', () => {
	for (const run of Object.values(RUNS)) execute(program(run, PROBLEMS[0], 1));
	for (const mode of ['plain', 'risk', 'ambiguity', 'shield', 'rhea', 'stl'])
		execute(
			driveProgram(
				Object.values(CONTROL).find((r) => r.mode === mode)!,
				LAYOUTS[0],
				1
			)
		);
});

test('the robot shows what the MPPI hints promise', () => {
	const on = (slug: string, layout = 0) => {
		const { summary } = drive(CONTROL[slug], LAYOUTS[layout], 1);
		const number = (re: RegExp) => Number(re.exec(summary)?.[1] ?? NaN);
		return {
			reached: summary.startsWith('Reached'),
			steps: number(/after (\d+) steps/),
			closest: number(/obstacle: (-?\d+(?:\.\d+)?)/),
			change: number(/Control change: (\d+)/)
		};
	};
	const mppi = on('mppi');
	assert.ok(mppi.reached);
	for (const slug of ['lp-mppi', 'colored-noise-mppi'])
		assert.ok(on(slug).change * 3 < mppi.change, `${slug} steers more smoothly`);
	assert.ok(on('dial-mpc').steps < mppi.steps, 'DIAL-MPC arrives sooner');
	assert.ok(on('ra-mppi').closest > mppi.closest, 'RA-MPPI keeps more distance');
	assert.ok(on('dr2-mppi').closest > on('ra-mppi').closest, 'DR²-MPPI keeps more still');
	assert.equal(on('ra-mppi', 2).reached, false, 'RA-MPPI does not risk the gap');
	for (const layout of [0, 1, 2])
		assert.ok(
			on('shield-mppi', layout).closest >= SHIELD.margin - 0.01,
			'Shield-MPPI keeps its margin'
		);
});

test('every multi-objective run belongs to an evolutionary-planning algorithm and nears the front', () => {
	for (const [slug, run] of Object.entries(PARETO)) {
		const a = ALGORITHMS.find((x) => x.slug === slug);
		assert.ok(
			a?.implementations.some((i) => i.crate === 'evolutionary-planning'),
			slug
		);
		for (const p of FRONTS) {
			const { trace, summary } = trade(run, p, 1);
			assert.ok(trace.scene.kind === 'pareto', slug);
			assert.ok(trace.frames.length > 1 && trace.frames.length <= 80, `${slug} frames`);
			assert.ok(JSON.stringify(trace).length < 100_000, `${slug} trace size`);
			const volumes = trace.frames.map((f) => Number(/hypervolume ([\d.]+)/.exec(f.note)![1]));
			assert.deepEqual(
				volumes,
				[...volumes].sort((x, y) => x - y),
				`${slug} on ${p.name}: hypervolume falls`
			);
			const [, got, most] =
				/hypervolume of ([\d.]+), of at most ([\d.]+), after [\d,]+ evaluations; it stopped /
					.exec(summary)!
					.map(Number);
			assert.ok(got > 0.85 * most && got <= most, `${slug} on ${p.name}: ${summary}`);
			execute(tradeProgram(run, p, 1));
		}
	}
});

test('the multi-objective runs show what the hints promise', () => {
	const [zdt1, , zdt3] = FRONTS;
	const { trace } = trade(PARETO['nsga-ii'], zdt1, 1);
	const ends = (trace.frames.at(-1) as ParetoFrame).front.map(([a]) => a);
	assert.ok(
		Math.min(...ends) < 0.05 && Math.max(...ends) > 0.95,
		'NSGA-II spreads along the front'
	);
	const volume = (slug: string) =>
		Number(/hypervolume of ([\d.]+)/.exec(trade(PARETO[slug], zdt1, 1).summary)![1]);
	assert.ok(Math.abs(volume('nsga-iii') - volume('nsga-ii')) < 0.02, 'NSGA-III moves like NSGA-II');
	const held = Number(/holds (\d+) compromises/.exec(trade(PARETO['moea-d'], zdt3, 1).summary)![1]);
	assert.ok(held < 50, 'weights that point into a gap of ZDT3 share a point');
	assert.deepEqual(
		trade(PARETO['nsga-ii'], zdt3, 7),
		trade(PARETO['nsga-ii'], zdt3, 7),
		'a seed repeats'
	);
});

test('the genetic algorithm walks paths and tours with short traces that never get worse', () => {
	const cases = [
		...GRIDS.map((g) => ({
			name: g.name,
			run: () => route(PATH, g, 1),
			code: pathProgram(PATH, g, 1)
		})),
		...TOURS.map((c) => ({
			name: c.name,
			run: () => tour(TOUR, c, 1),
			code: tourProgram(TOUR, c, 1)
		}))
	];
	for (const { name, run, code } of cases) {
		const { trace, summary } = run();
		assert.ok(trace.frames.length > 1 && trace.frames.length <= 80, `${name} frames`);
		assert.ok(JSON.stringify(trace).length < 60_000, `${name} trace size`);
		const costs = trace.frames.map((f) =>
			Number(/best (?:cost|length) ([\d.,]+)/.exec(f.note)![1].replace(/,/g, ''))
		);
		assert.deepEqual(
			costs,
			[...costs].sort((x, y) => y - x),
			`${name}: the best gets worse`
		);
		assert.match(summary, /^Best (path cost|tour length) [\d.]+ after [\d,]+ evaluations/, name);
		execute(code);
	}
});

test('the paths and tours show what the hints promise', () => {
	for (const g of GRIDS) {
		const [, got, shortest] = /cost (\d+) .* costs (\d+)/
			.exec(route(PATH, g, 1).summary)!
			.map(Number);
		assert.ok(got >= shortest, `${g.name}: no path is shorter than the shortest`);
	}
	assert.match(
		route(PATH, GRIDS[0], 1).summary,
		/cost (\d+) .* costs \1\./,
		'it finds the shortest path in the rooms'
	);
	assert.match(
		tour(TOUR, TOURS[0], 1).summary,
		/length ([\d.]+) .* shortest is \1\./,
		'it goes around the circle'
	);
	assert.deepEqual(tour(TOUR, TOURS[1], 7), tour(TOUR, TOURS[1], 7), 'a seed repeats');
});

test("MAP-Elites fills its map from the middle, and the map is the package's", () => {
	for (const niche of NICHES) {
		const { trace, summary } = illuminate(ELITES, niche, 1);
		const frames = trace.frames as ArchiveFrame[];
		assert.ok(JSON.stringify(trace).length < 60_000, `${niche.name} trace size`);
		const filled = frames.map((f) => [...f.levels].filter((l) => l !== '0').length);
		assert.deepEqual(
			filled,
			[...filled].sort((x, y) => x - y),
			`${niche.name}: cells get lost`
		);
		const reached = Number(/^(\d+) of/.exec(summary)![1]);
		assert.equal(filled.at(-1), reached, `${niche.name}: the copy of the map differs`);
		const corner = (f: ArchiveFrame) => f.levels[0];
		assert.ok(
			filled[0] < reached && corner(frames[0]) === '0',
			`${niche.name} starts in the middle`
		);
		const middle = (BINS / 2) * BINS + BINS / 2;
		assert.notEqual(frames[0].levels[middle], '0', `${niche.name}: the middle is reached first`);
		execute(elitesProgram(ELITES, niche, 1));
	}
});

test('genetic programming finds the quartic, and its error never rises', () => {
	for (const target of TARGETS) {
		const { trace } = regress(GP, target, 1);
		assert.ok(JSON.stringify(trace).length < 60_000, `${target.name} trace size`);
		const errors = trace.frames.map((f) => Number(/error ([\d.,]+)/.exec(f.note)![1]));
		assert.deepEqual(
			errors,
			[...errors].sort((x, y) => y - x),
			`${target.name}: error rises`
		);
		execute(gpProgram(GP, target, 1));
	}
	assert.match(regress(GP, TARGETS[0], 1).summary, /^Found a program through all 21 points/);
});

test('the evolutionary programmer and the plan search get better with more budget', () => {
	const best = (frames: ChartFrame[]) => frames.map((f) => f.line.at(-1)?.[1] ?? Infinity);
	for (const budget of BUDGETS) {
		const scores = best(tune(PROGRAMMER, budget, 1).trace.frames as ChartFrame[]);
		assert.deepEqual(
			scores,
			[...scores].sort((x, y) => y - x),
			`${budget.name}: the best gets worse`
		);
	}
	const pct = (i: number) => Number(/([\d.]+) %/.exec(tune(PROGRAMMER, BUDGETS[i], 1).summary)![1]);
	assert.ok(pct(2) < pct(0) && pct(0) < pct(1), 'more paths per grid, better planners');
	execute(programmerProgram(PROGRAMMER, BUDGETS[1], 1));
	// The cheapest plans, worked out by hand.
	const cheapest = { Line: 18, 'Two parcels': 12, Hub: 30 };
	for (const task of TASKS) {
		const { trace, summary } = plan(SAS, task, 1);
		const costs = best(trace.frames as ChartFrame[]);
		assert.deepEqual(
			costs,
			[...costs].sort((x, y) => y - x),
			`${task.name}: the plan gets dearer`
		);
		assert.ok(costs[0] > costs.at(-1)!, `${task.name}: the plan gets cheaper`);
		assert.match(
			summary,
			new RegExp(`^Plan cost ${cheapest[task.name as keyof typeof cheapest]} `),
			task.name
		);
		const steps = (trace.frames.at(-1) as ChartFrame).text;
		// The operators in the order of the task: each name follows a begin_operator line.
		const lines = sas(task).split('\n');
		const names = lines.flatMap((l, k) => (l === 'begin_operator' ? [lines[k + 1]] : []));
		const chain = steps.map((name) => names.indexOf(name));
		assert.ok(evo.decodePlan(sas(task), chain).reachesGoal, `${task.name}: the plan works`);
		execute(sasProgram(SAS, task, 1));
	}
});

test('RHEA and the STL shield reach the goal', () => {
	for (const slug of ['rhea', 'stl-robustness'])
		for (const layout of LAYOUTS)
			assert.match(
				drive(CONTROL[slug], layout, 1).summary,
				/^Reached the goal/,
				`${slug} on ${layout.name}`
			);
});
