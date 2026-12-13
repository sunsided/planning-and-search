import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import * as hs from '@sunsided/heuristic-search';
import crates from '../src/lib/data/crates.json' with { type: 'json' };
import { GRIDS, RUNS, opening, program } from '../src/lib/search/grids.ts';
import { solve } from '../src/lib/search/solve.ts';

const released = crates.find((c) => c.name === 'heuristic-search')!.algorithms;
const costOf = (summary: string) => Number(/cost ([\d,.]+)/.exec(summary)?.[1].replace(/,/g, ''));
const expansionsOf = (summary: string) =>
	Number(/after ([\d,]+) expansion/.exec(summary)?.[1].replace(/,/g, ''));

test('every run belongs to a released heuristic-search algorithm and stays small', () => {
	for (const [slug, run] of Object.entries(RUNS)) {
		assert.ok(released.includes(slug), slug);
		for (const g of GRIDS) {
			const { trace, summary } = solve(run, g);
			assert.equal(trace.scene.kind, 'grid');
			assert.ok(
				trace.frames.length > 1 && trace.frames.length <= 125,
				`${slug} on ${g.name} frames`
			);
			assert.ok(JSON.stringify(trace).length < 40_000, `${slug} on ${g.name} trace size`);
			assert.ok(summary.endsWith('.'), slug);
		}
		assert.match(
			solve(run, opening(run)).summary,
			/^(A path|One trial|The last of)/,
			`${slug} finds a path where it opens`
		);
	}
});

test('the searches keep their promises on every grid', () => {
	for (const g of GRIDS) {
		const best = costOf(solve(RUNS['dijkstras-algorithm'], g).summary);
		const cost = (slug: string) => costOf(solve(RUNS[slug], g).summary);
		for (const slug of [
			'a-star',
			'fringe-search',
			'ida-star',
			'rbfs',
			'sma-star',
			'lazysp',
			'nbs',
			'mm',
			'dibbs',
			'bae-star',
			'bidirectional-dijkstra',
			'ara-star',
			'ana-star',
			'beam-stack-search'
		])
			assert.equal(cost(slug), best, `${slug} on ${g.name} is optimal`);
		for (const [slug, w] of [
			['weighted-a-star', 3],
			['focal-search', 2],
			['ees', 2],
			['dps', 2],
			['mha-star', 4]
		] as const)
			assert.ok(cost(slug) <= w * best, `${slug} on ${g.name} keeps its bound`);
	}
	// On the grid a page opens with, A* expands fewer cells than Dijkstra, and greedy search
	// finds a worse path.
	const mud = GRIDS[0];
	assert.ok(
		expansionsOf(solve(RUNS['a-star'], mud).summary) <
			expansionsOf(solve(RUNS['dijkstras-algorithm'], mud).summary)
	);
	assert.ok(
		costOf(solve(RUNS['greedy-best-first-search'], mud).summary) >
			costOf(solve(RUNS['a-star'], mud).summary)
	);
});

test('the heuristics and the searches of the package grid keep what their hints promise', () => {
	// The summaries of those searches end with "A* on the same grid: cost …, after …".
	const astar = (summary: string) => summary.slice(summary.indexOf('A* on the same grid'));
	for (const g of GRIDS) {
		const run = (slug: string) => solve(RUNS[slug], g).summary;
		const alt = run('alt');
		assert.equal(costOf(alt), costOf(run('a-star')), `ALT on ${g.name} is optimal`);
		assert.ok(expansionsOf(alt) < expansionsOf(run('a-star')), `ALT on ${g.name} expands less`);
		assert.ok(costOf(run('octile-distance')) <= costOf(run('a-star')), g.name);
		const jps = run('jump-point-search');
		assert.equal(costOf(jps), costOf(astar(jps)), `JPS on ${g.name} is optimal`);
		assert.ok(expansionsOf(jps) < expansionsOf(astar(jps)), `JPS on ${g.name} expands less`);
		for (const slug of ['theta-star', 'lazy-theta-star']) {
			const s = run(slug);
			assert.ok(costOf(s) <= costOf(astar(s)), `${slug} on ${g.name} is no longer`);
		}
	}
});

test('the programs of the pages run and find what the page shows', () => {
	for (const [slug, run] of Object.entries(RUNS)) {
		const g = opening(run);
		const body = program(run, g).replace(/^import \{([^}]+)\} from .*$/m, 'const {$1} = lib;');
		let result: { solution?: { cost: number }; stats: hs.Stats } | undefined;
		new Function('lib', 'console', body)(hs, { log: (r: typeof result) => (result = r) });
		const { summary } = solve(run, g);
		// The summary rounds to hundredths.
		assert.equal(Math.round(result!.solution!.cost * 100) / 100, costOf(summary), slug);
		// The frames count the calls of successors; they show the search only while the
		// package makes one call per expansion. An agent's frames show its moves instead.
		if (/expansion/.test(summary))
			assert.equal(result!.stats.expanded, expansionsOf(summary), slug);
	}
});

test('the agents learn as their hints say', () => {
	const trials = (summary: string) => Number(/of (\d+) trials/.exec(summary)?.[1] ?? 1);
	const done = (summary: string) => summary.includes('nothing more to learn');
	for (const g of GRIDS) {
		const run = (slug: string) => solve(RUNS[slug], g).summary;
		const lss = run('lss-lrta-star');
		const lrta = run('lrta-star');
		assert.ok(done(lss), `LSS-LRTA* on ${g.name} learns all`);
		assert.ok(trials(lss) < trials(lrta), `LSS-LRTA* on ${g.name} needs fewer trials`);
		assert.match(run('rta-star'), /^One trial/);
	}
	const best = costOf(solve(RUNS['a-star'], GRIDS[0]).summary);
	assert.equal(costOf(solve(RUNS['lrta-star'], GRIDS[0]).summary), best, 'LRTA* settles on Mud');
	for (const g of GRIDS) {
		const s = solve(RUNS['real-time-d-star'], g).summary;
		const unlimited = Number(/without a limit: cost ([\d.]+)/.exec(s)![1]);
		assert.ok(costOf(s) >= unlimited, `Real-Time D* on ${g.name}`);
	}
	const rooms = solve(RUNS['real-time-d-star'], GRIDS[1]).summary;
	assert.ok(costOf(rooms) > Number(/without a limit: cost ([\d.]+)/.exec(rooms)![1]));
	const lhb = solve(RUNS['limited-horizon-bellman-update'], GRIDS[0]).summary;
	assert.ok(done(lhb) && costOf(lhb) > best, 'LHB with GBFS stays on a costly path on Mud');
});
