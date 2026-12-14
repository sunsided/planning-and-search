import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import * as lib from '@sunsided/game-tree-search';
import { ALGORITHMS } from '../src/lib/algorithms.ts';
import { GAMES, RUNS, SIMULATIONS, opening, program, settingsOf } from '../src/lib/games/games.ts';
import { solve } from '../src/lib/games/solve.ts';
import type { TreeFrame, TreeScene } from '../src/lib/traces/types.ts';

const play = (slug: string, name?: string, seed = 1) => {
	const run = RUNS[slug];
	const setting = settingsOf(run).find((s) => s.name === name) ?? opening(run);
	const { trace, summary } = solve(run, setting, seed);
	return { scene: trace.scene as TreeScene, frames: trace.frames as TreeFrame[], summary };
};
/** The result of the program a page shows, run as it is but for the import. */
const result = (slug: string, name?: string, seed = 1) => {
	const run = RUNS[slug];
	const setting = settingsOf(run).find((s) => s.name === name) ?? opening(run);
	const body = program(run, setting, seed).replace(
		/^import \{([^}]+)\} from .*$/m,
		'const {$1} = lib;'
	);
	let out: any[] = [];
	new Function('lib', 'console', body)(lib, { log: (...x: unknown[]) => (out = x) });
	return out;
};
const marked = (f: TreeFrame, mark: string) => [...f.marks].filter((m) => m === mark).length;

test('every run belongs to a game-tree-search algorithm, and its traces are small and sound', () => {
	for (const [slug, run] of Object.entries(RUNS)) {
		const a = ALGORITHMS.find((x) => x.slug === slug);
		assert.ok(
			a?.implementations.some((i) => i.crate === 'game-tree-search'),
			slug
		);
		assert.ok(!run.opens || settingsOf(run).some((s) => s.name === run.opens), `${slug} opens`);
		for (const s of settingsOf(run)) {
			const at = `${slug} on ${s.name}`;
			const { scene, frames, summary } = play(slug, s.name);
			assert.ok(frames.length > 1 && frames.length <= 130, `${at} frames`);
			assert.ok(JSON.stringify({ scene, frames }).length < 25_000, `${at} trace size`);
			assert.ok(!/undefined|NaN/.test(JSON.stringify(frames) + summary), at);
			for (const f of frames) {
				assert.equal(f.marks.length, scene.nodes.length, at);
				f.path.slice(1).forEach((x, i) => assert.equal(scene.nodes[x].parent, f.path[i], at));
			}
		}
	}
});

test('the frames show what the package counts', () => {
	for (const [slug, run] of Object.entries(RUNS))
		for (const s of settingsOf(run)) {
			const at = `${slug} on ${s.name}`;
			const { scene, frames } = play(slug, s.name);
			const [r] = result(slug, s.name);
			if (run.shows === 'visits') {
				assert.equal(frames.length - 1, r.stats.nodes, at);
				assert.equal(
					frames.filter((f) => f.note.includes('table')).length - (r.stats.tableHits ? 1 : 0),
					r.stats.tableHits,
					at
				);
				continue;
			}
			assert.equal(frames.length - 1, SIMULATIONS, at);
			const labels = new Map(frames.at(-1)!.labels);
			const root = scene.nodes.flatMap((x, i) => (x.parent === 0 ? [Number(labels.get(i))] : []));
			assert.deepEqual(
				root,
				r.root.map((m: { visits: number }) => m.visits).filter((v: number) => v > 0),
				at
			);
		}
});

test('only the runs with a seed depend on one', () => {
	for (const [slug, run] of Object.entries(RUNS)) {
		const runs = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) =>
			JSON.stringify(play(slug, undefined, seed).frames)
		);
		assert.equal(new Set(runs).size > 1, !!run.seeded, slug);
	}
});

test('the runs show what the hints promise', () => {
	for (const { name } of GAMES) {
		const [full] = result('minimax', name);
		assert.deepEqual(play('negamax', name).frames, play('minimax', name).frames);
		for (const slug of [
			'alpha-beta-pruning',
			'principal-variation-search',
			'mtd-f',
			'iterative-deepening-alpha-beta',
			'transposition-table'
		])
			assert.equal(result(slug, name)[0].score, full.score, `${slug} on ${name}`);
		assert.ok(result('alpha-beta-pruning', name)[0].stats.nodes < full.stats.nodes, name);
	}
	assert.ok(marked(play('alpha-beta-pruning').frames.at(-1)!, '.') > 0);
	assert.ok(result('principal-variation-search')[0].stats.researches > 0);
	assert.ok(result('mtd-f')[0].stats.passes > 1);
	assert.ok(result('transposition-table')[0].stats.tableHits > 0);
	assert.equal(result('transposition-table', 'Numbers')[0].stats.tableHits, 0);

	// One move deep, the guarded pawn looks free; with the captures after it, it does not.
	const { start, game } = new Function(
		`${opening(RUNS['quiescence-search']).source}\nreturn { start, game };`
	)();
	assert.equal(lib.alphaBeta({ ...game, noisyMoves: undefined }, start, 1).best, 'capture');
	assert.equal(lib.alphaBeta(game, start, 1).best, 'wait');

	// The batches wait, four at most, and nothing waits at the end.
	const waiting = play('batched-mcts-virtual-loss').frames.map((f) => marked(f, 'w'));
	assert.ok(Math.max(...waiting) > 1 && Math.max(...waiting) <= 4);
	assert.equal(waiting.at(-1), 0);

	// The model plans the race as the rules do, and finds the winning move of Nim.
	for (const name of ['3 steps in 2 turns', '6 steps in 3 turns'])
		assert.equal(result('expectimax', name)[0].best, 'bold');
	assert.equal(result('stochastic-muzero-search')[0].best, 1);
	for (const [stones, take] of [
		[4, 1],
		[5, 2],
		[7, 1]
	])
		assert.equal(result('muzero-search', `Nim, ${stones} stones`)[0].best, take - 1);

	// Self-play draws its move, so it depends on the seed.
	const moves = (f: (seed: number) => unknown) =>
		new Set(Array.from({ length: 30 }, (_, i) => f(i + 1))).size;
	assert.ok(moves((s) => result('alphazero-self-play', undefined, s)[1]) > 1, 'self-play');
});
