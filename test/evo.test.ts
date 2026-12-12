import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { ALGORITHMS } from '../src/lib/algorithms.ts';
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
});
