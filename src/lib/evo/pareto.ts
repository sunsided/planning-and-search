// Runs a multi-objective algorithm of the crate, compiled to WebAssembly, on a ZDT problem. Like
// solve.ts, only the build and worker.ts may import it.

import * as evo from '@sunsided/evolutionary-planning';
import type { ParetoFrame } from '../traces/types.ts';
import { DIVISIONS, LIMIT, VALUES, type FrontProblem, type FrontRun } from './fronts.ts';
import type { Outcome } from './solve.ts';

/** The most frames, and the most candidates a frame shows, the last ones. */
const FRAMES = 80;
const POINTS = 100;
/** A frame draws one compromise per this share of the first cost; the view is 100 wide. */
const BINS = 60;
/** The top of the view, and the corner the hypervolume is measured from. */
const TOP = 2;
const REFERENCE = [1.1, 1.1];

const n = (x: number) => x.toLocaleString('en-US');
const round = ([a, b]: number[], digits = 3): [number, number] => [
	+a.toFixed(digits),
	+b.toFixed(digits)
];
/** Enough for the view, which is 100 wide. */
const coarse = (point: number[]) => round(point, 2);
const hypervolume = (points: number[][]) =>
	evo.hypervolume(
		points.filter(([a, b]) => a < REFERENCE[0] && b < REFERENCE[1]),
		REFERENCE
	);
const STOPS: Record<string, string> = { budget: 'at the limit of evaluations' };

/** The true front: samples of its second cost, without those another sample dominates. */
function ideal(p: FrontProblem, count: number): [number, number][][] {
	const samples = Array.from({ length: count + 1 }, (_, i) => [
		i / count,
		evo.zdtFront(p.zdt, i / count)
	]);
	const pieces: [number, number][][] = [];
	let previous = -1;
	for (const i of evo.nonDominated(samples).sort((a, b) => a - b)) {
		if (!pieces.length || i !== previous + 1) pieces.push([]);
		pieces.at(-1)!.push(round(samples[i]));
		previous = i;
	}
	return pieces;
}

export function trade(run: FrontRun, p: FrontProblem, seed: number): Outcome {
	const seen: number[][] = [];
	// The package evaluates the candidates of a generation in order, then reports its end.
	const marks: { end: number; generation: number }[] = [];
	const evaluate = (x: number[]) => {
		const costs = evo.zdt(p.zdt, x);
		seen.push(costs);
		return costs;
	};
	const onEvent = (e: evo.Event) => {
		if (e.type === 'generation') marks.push({ end: seen.length, generation: e.stats.generations });
	};
	const directions = run.setting === 'objectives' ? 2 : evo.dasDennis(2, DIVISIONS);
	const call = evo[run.algorithm] as (...args: unknown[]) => evo.MultiOutcome<number[]>;
	const result = call(
		{ type: 'real', lower: Array(VALUES).fill(0), upper: Array(VALUES).fill(1) },
		evaluate,
		{ [run.setting]: directions, maxEvaluations: LIMIT, seed, onEvent }
	);
	if (seen.length > (marks.at(-1)?.end ?? 0))
		marks.push({ end: seen.length, generation: result.stats.generations });

	const every = Math.ceil(marks.length / FRAMES);
	const frames: ParetoFrame[] = [];
	let front: number[][] = [];
	let merged = 0;
	let from = 0;
	marks.forEach((m, i) => {
		if ((i + 1) % every && i !== marks.length - 1) return;
		const pool = [...front, ...seen.slice(merged, m.end)];
		front = evo
			.nonDominated(pool)
			.map((k) => pool[k])
			.sort((a, b) => a[0] - b[0]);
		merged = m.end;
		const note = [
			`Generation ${n(m.generation)}`,
			`${n(m.end)} evaluations`,
			`${n(front.length)} best compromises so far`,
			`hypervolume ${hypervolume(front).toFixed(3)}`
		];
		frames.push({
			points: seen.slice(from, m.end).slice(-POINTS).map(coarse),
			front: front
				.filter((c, k) => k === 0 || Math.floor(c[0] * BINS) > Math.floor(front[k - 1][0] * BINS))
				.map(coarse),
			note: note.join(' · ')
		});
		from = m.end;
	});

	const best = hypervolume(ideal(p, 2_000).flat());
	const final = result.front.map((e) => e.objectives);
	return {
		trace: {
			scene: { kind: 'pareto', lower: [0, p.bottom], upper: [1, TOP], ideal: ideal(p, 200) },
			frames,
			legend: `${p.name} with ${VALUES} values: the first cost across, the second up. Candidates above the top are drawn on its edge.`
		},
		summary: `Its front holds ${n(final.length)} compromises with a hypervolume of ${hypervolume(final).toFixed(3)}, of at most ${best.toFixed(3)}, after ${n(result.stats.evaluations)} evaluations; it stopped ${STOPS[result.stop] ?? result.stop}.`
	};
}
