// Runs an optimizer of the crate, compiled to WebAssembly. The build uses this for the run a
// page opens with, and worker.ts for the reader's own runs. Nothing else may import it: the
// module is about 770 kB compressed.

import * as evo from '@sunsided/evolutionary-planning';
import type { PopulationFrame, Trace } from '../traces/types.ts';
import type { Problem, Run } from './runs.ts';

export interface Outcome {
	trace: Trace;
	summary: string;
}

/** The most frames: an optimizer with many short generations shows several in one. */
const FRAMES = 80;
/** The most candidates a frame shows, the last ones. */
const POINTS = 150;
/** The points per side of the map of the cost, and its levels. */
const SIDE = 40;
const LEVELS = 8;

const n = (x: number) => x.toLocaleString('en-US');
const cost = (c: number) =>
	c !== 0 && Math.abs(c) < 1e-3 ? c.toExponential(1) : n(+c.toPrecision(3));
const round = ([x, y]: number[]): [number, number] => [+x.toFixed(3), +y.toFixed(3)];

const STOPS: Record<string, string> = {
	budget: 'at the limit of evaluations',
	stagnation: 'when it made no more progress',
	tolFun: 'when the costs of its candidates were all the same',
	tolX: 'when its steps became tiny',
	tolXUp: 'when its steps grew too large',
	equalFunValues: 'when its candidates all had the same cost',
	conditionCov: 'when its covariance became too stretched',
	noEffectAxis: 'when its steps no longer changed the mean',
	noEffectCoord: 'when its steps no longer changed the mean'
};

/** The cost over the box, as levels on a logarithmic scale. */
function levels(f: (x: number[]) => number, { lower, upper }: Problem): number[] {
	const at = (i: number, lo: number, hi: number) => lo + ((hi - lo) * (i + 0.5)) / SIDE;
	const logs = Array.from({ length: SIDE * SIDE }, (_, k) =>
		Math.log1p(
			f([at(k % SIDE, lower[0], upper[0]), at(SIDE - 1 - Math.floor(k / SIDE), lower[1], upper[1])])
		)
	);
	const lo = Math.min(...logs);
	const span = Math.max(...logs) - lo || 1;
	return logs.map((v) => Math.min(LEVELS - 1, Math.floor(((v - lo) / span) * LEVELS)));
}

export function solve(run: Run, p: Problem, seed: number): Outcome {
	const f = evo[p.cost];
	const box = { lower: p.lower, upper: p.upper };
	const seen: number[][] = [];
	let best = { x: p.start as number[], c: Infinity };
	// The package calls the objective once per candidate, in order, and reports the end of each
	// generation after its last candidate: that is what splits the candidates into generations.
	const marks: {
		end: number;
		generation: number;
		best: [number, number];
		cost: number;
		restart?: string;
	}[] = [];
	let restart: string | undefined;
	const objective = (x: number[]) => {
		const c = f(x);
		seen.push(x);
		if (c < best.c) best = { x, c };
		return c;
	};
	const onEvent = (e: evo.Event) => {
		if (e.type === 'restart') restart = `restart ${e.restart} with ${e.population} per generation`;
		if (e.type !== 'generation') return;
		marks.push({
			end: seen.length,
			generation: e.stats.generations,
			best: round(best.x),
			cost: best.c,
			restart
		});
		restart = undefined;
	};
	const options = { ...run.options, seed, onEvent };
	const call = evo[run.optimizer as keyof typeof evo] as unknown as (
		...args: unknown[]
	) => evo.Outcome<number[]>;
	const result = {
		start: () => call(objective, p.start, { sigma: p.sigma, ...options }),
		bounds: () =>
			call(objective, box, run.optimizer === 'ipopCmaEs' ? { bounds: box, ...options } : options),
		space: () => call({ type: 'real', ...box }, objective, options)
	}[run.from]();
	if (seen.length > (marks.at(-1)?.end ?? 0))
		marks.push({
			end: seen.length,
			generation: result.stats.generations,
			best: round(best.x),
			cost: best.c,
			restart
		});

	const every = Math.ceil(marks.length / FRAMES);
	const frames: PopulationFrame[] = [];
	let from = 0;
	let restarts: string[] = [];
	marks.forEach((m, i) => {
		if (m.restart) restarts.push(m.restart);
		if ((i + 1) % every && i !== marks.length - 1) return;
		const note = [
			`Generation ${n(m.generation)}`,
			`${n(m.end)} evaluations`,
			`best cost ${cost(m.cost)}`,
			...restarts
		];
		frames.push({
			points: seen.slice(from, m.end).slice(-POINTS).map(round),
			best: m.best,
			note: note.join(' · ')
		});
		from = m.end;
		restarts = [];
	});

	const at = round(best.x).join(', ');
	return {
		trace: {
			scene: { kind: 'population', ...box, levels: levels(f, p), side: SIDE, optimum: p.optimum },
			frames,
			legend: `${p.name}, over the box the optimizers search.`
		},
		summary: `Best cost ${cost(result.best?.cost ?? best.c)} at (${at}) after ${n(result.stats.evaluations)} evaluations; it stopped ${STOPS[result.stop] ?? result.stop}.`
	};
}
