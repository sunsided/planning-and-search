import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import * as evo from '@sunsided/evolutionary-planning';
import { ALGORITHMS } from '../src/lib/algorithms.ts';
import { CONTROL, LAYOUTS, SHIELD, program as driveProgram } from '../src/lib/evo/control.ts';
import { drive } from '../src/lib/evo/drive.ts';
import { PROBLEMS, RUNS, program } from '../src/lib/evo/runs.ts';
import { solve } from '../src/lib/evo/solve.ts';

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
	for (const mode of ['plain', 'risk', 'ambiguity', 'shield'])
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
