import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import * as cr from '@sunsided/connector-routing';
import { ALGORITHMS } from '../src/lib/algorithms.ts';
import { DIAGRAMS, RUNS, opening, program } from '../src/lib/routing/diagrams.ts';
import { solve } from '../src/lib/routing/solve.ts';
import type { DiagramFrame } from '../src/lib/traces/types.ts';

const frames = (slug: string, name?: string) =>
	solve(RUNS[slug], DIAGRAMS.find((d) => d.name === name) ?? opening(RUNS[slug])).trace
		.frames as DiagramFrame[];
const line = (points: [number, number][]) => points.map(([x, y]) => ({ x, y }));

test('every run belongs to a connector-routing algorithm, and no route enters a box', () => {
	for (const [slug, run] of Object.entries(RUNS)) {
		const a = ALGORITHMS.find((x) => x.slug === slug);
		assert.ok(
			a?.implementations.some((i) => i.crate === 'connector-routing'),
			slug
		);
		for (const d of DIAGRAMS) {
			const { trace, summary } = solve(run, d);
			assert.ok(trace.scene.kind === 'diagram', slug);
			assert.ok(trace.frames.length > 1 && trace.frames.length <= 20, `${slug} frames`);
			assert.ok(JSON.stringify(trace).length < 20_000, `${slug} trace size`);
			assert.ok(summary.endsWith('.'), slug);
			const check =
				run.stage === 'sleeve' || run.stage === 'polyline' ? cr.checkPolyline : cr.checkOrthogonal;
			for (const f of trace.frames as DiagramFrame[])
				for (const r of f.routes)
					assert.equal(
						check(line(r.points), d.boxes),
						undefined,
						`${slug} on ${d.name}: ${f.note}`
					);
		}
	}
});

test('the programs of the pages run', () => {
	for (const run of Object.values(RUNS)) {
		const body = program(run, opening(run)).replace(
			/^import \{([^}]+)\} from .*$/m,
			'const {$1} = lib;'
		);
		new Function('lib', 'console', body)(cr, { log() {} });
	}
});

test('the diagrams show what the hints promise', () => {
	const number = (text: string, re: RegExp) => Number(re.exec(text)![1].replace(/,/g, ''));
	const summary = (slug: string, name?: string) =>
		solve(RUNS[slug], DIAGRAMS.find((d) => d.name === name) ?? opening(RUNS[slug])).summary;

	// The 1-bend search can miss the best route, but never beats it.
	for (const d of DIAGRAMS) {
		const s = summary('1-bend-visibility-graph', d.name);
		assert.ok(number(s, /length ([\d,]+)/) >= number(s, /full search: length ([\d,]+)/), d.name);
	}
	// Rounds of rerouting end with room in every channel.
	const notes = frames('pathfinder').map((f) => f.note);
	assert.ok(number(notes[0], /overuse (\d+)/) > 0, 'routed on their own, they crowd the corridor');
	assert.match(notes.at(-1)!, /overuse 0/);
	assert.ok(notes.length > 2, 'it takes more than one round');
	// Crossing reduction removes crossings on the tangle.
	const [before, after] = frames('crossing-reduction', 'Tangle').map((f) => f.crossings.length);
	assert.ok(after < before);
	// Nudging leaves nothing on top of each other; VPSC moves the routes less.
	const moved = (slug: string) => number(summary(slug), /moved ([\d,]+)/);
	assert.match(summary('nudging'), /^0 pairs/);
	assert.ok(moved('vpsc') < moved('nudging'));
	// The improvement of hyperedges never makes a tree longer.
	for (const d of DIAGRAMS) {
		const [built, improved] = frames('orthogonal-hyperedge-routing', d.name).map((f) =>
			number(f.note, /length ([\d,]+)/)
		);
		assert.ok(improved <= built, d.name);
	}
	// Routes at any angle are shorter than orthogonal ones.
	const sleeve = summary('sleeve-routing');
	assert.ok(number(sleeve, /length ([\d,]+)/) < number(sleeve, /against ([\d,]+)/));
	// The added box blocks routes, and only those are routed again.
	assert.match(summary('incremental-poly-line-routing'), /blocked [1-9]/);
});
