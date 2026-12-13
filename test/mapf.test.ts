import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import * as mapf from '@sunsided/mapf-search';
import { ALGORITHMS } from '../src/lib/algorithms.ts';
import { parseMap } from '../src/lib/mapf/map.ts';
import { MAPS, RUNS, opening, program } from '../src/lib/mapf/runs.ts';
import { solve } from '../src/lib/mapf/solve.ts';

test('a text map gives the walls, the agents in order, and goals that default to the start', () => {
	const { scene, instance } = parseMap('b.@\naB.');
	assert.deepEqual(scene.walls, [2]);
	assert.deepEqual(scene.agents, [
		{ name: 'a', start: 3, goal: 3 },
		{ name: 'b', start: 0, goal: 4 }
	]);
	assert.deepEqual(instance.graph.rows, ['..@', '...']);
	for (const [map, message] of [
		['', /empty/],
		['a.\n.', /Row 2/],
		['aa', /twice/],
		['a#', /not a map character/],
		['.A', /no agent "a"/],
		['..', /no agent/],
		['abcdefghi', /At most 8/],
		[`a${'.'.repeat(24)}`, /at most 24/]
	] as const)
		assert.throws(() => parseMap(map), message);
});

test('every run belongs to a mapf-search algorithm and opens with a plan free of conflicts', () => {
	for (const [slug, run] of Object.entries(RUNS)) {
		const a = ALGORITHMS.find((x) => x.slug === slug);
		assert.ok(
			a?.implementations.some((i) => i.crate === 'mapf-search'),
			slug
		);
		const { trace } = solve(run, opening(run).text);
		assert.ok(trace?.scene.kind === 'mapf', `${slug} finds no plan`);
		const goals = trace.scene.agents.map((a) => a.goal);
		const at = trace.frames.map((f) => ('at' in f ? f.at : []));
		assert.deepEqual(at.at(-1), goals, slug);
		const conflict = mapf.firstConflict(goals.map((_, i) => at.map((p) => p[i])));
		// Space-time A* plans each agent on its own: its paths are meant to collide.
		if (run.shape === 'alone') assert.ok(conflict, slug);
		else assert.equal(conflict, undefined, slug);
	}
});

test('the programs of the pages run', () => {
	for (const run of Object.values(RUNS)) {
		const body = program(run, opening(run).text).replace(
			/^import \{([^}]+)\} from .*$/m,
			'const {$1} = lib;'
		);
		new Function('lib', 'console', body)(mapf, { log() {} });
	}
});

test('the maps show what the hints promise', () => {
	const on = (slug: string, name: string) =>
		solve(RUNS[slug], MAPS.find((m) => m.name === name)!.text);
	assert.equal(on('pibt', 'Ring').trace, null);
	assert.ok(on('lacam', 'Ring').trace);
	assert.match(on('lacam', 'No solution').summary, /no plan exists/);
	const cost = (slug: string) => Number(/costs (\d+)/.exec(on(slug, 'One door').summary)![1]);
	assert.ok(cost('lacam-star') <= cost('lacam'));
	assert.match(on('space-time-a-star', 'One door').summary, /collide 4 times/);
	assert.ok(cost('cbs-ta') < cost('cbs'), 'CBS-TA swaps goals for a cheaper plan');
	assert.ok(on('cbs-ta', 'No solution').trace, 'swapping goals solves the map without a solution');
	const b = on('focbs', 'Make way').trace!;
	assert.ok(b.scene.kind === 'mapf');
	assert.notEqual(b.scene.agents[1].goal, b.scene.agents[1].start, 'b stays in the niche');
	assert.match(on('mo-cbs', 'Along a wall').summary, /2 plans that no other beats/);
	assert.ok(cost('rendezvous') > cost('cbs'), 'agents that must talk move as a group');
	assert.equal(on('pibt-star-t', 'Ring').trace, null);
});
