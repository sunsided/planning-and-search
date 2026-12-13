// Steers the robot of control.ts with MPPI of the crate, compiled to WebAssembly, or with its
// rolling horizon evolution or its STL shield. Like solve.ts, only the build and worker.ts may
// import it.

import * as evo from '@sunsided/evolutionary-planning';
import type { ControlFrame, Trace } from '../traces/types.ts';
import {
	ACCEL,
	AMBIGUITY,
	BASE,
	GOAL,
	HEADINGS,
	MAX_STEPS,
	RADIUS,
	RISK,
	RISK_MARGIN,
	SHIELD,
	SIZE,
	START,
	STEPS,
	arrived,
	clearance,
	cost,
	distance,
	follow,
	formula,
	move,
	push,
	random,
	rollout,
	signals,
	steer,
	stepCost,
	type ControlRun,
	type Layout,
	type Point,
	type State
} from './control.ts';
import type { Outcome } from './solve.ts';

/** The most frames, the sampled plans a frame shows, and every how many steps of one it keeps. */
const FRAMES = 80;
const SAMPLES = 6;
const EVERY = 2;

const n = (x: number, digits = 2) => x.toLocaleString('en-US', { maximumFractionDigits: digits });
const point = ([x, y]: number[]): Point => [+x.toFixed(2), +y.toFixed(2)];
/** A plan's positions, every EVERY-th one and the last. */
const thin = (states: State[]) =>
	states.filter((_, k) => k % EVERY === EVERY - 1 || k === states.length - 1).map(point);

/** What a controller does in a step: the controls now, and what to draw and say about it. */
interface Decision {
	first: number[];
	plan: State[];
	samples: State[][];
	note: string;
}

/** The controller of a run, deciding from the state it is given. */
function controller(run: ControlRun, layout: Layout, seed: number) {
	const { obstacles } = layout;
	if (run.mode === 'rhea') {
		const rhea = new evo.RollingHorizon<number[]>(
			{ type: 'real', lower: [-ACCEL, -ACCEL], upper: [ACCEL, ACCEL] },
			{ ...run.options, seed }
		);
		const horizon = (run.options.horizon as number) ?? STEPS;
		return {
			decide(state: State): Decision {
				// The package rolls out one plan after the other, a step per call.
				const samples: State[][] = Array.from({ length: SAMPLES }, () => []);
				let calls = 0;
				const d = rhea.plan((s: State, [ax, ay]: number[]) => {
					const next = move(s, ax, ay);
					samples[Math.floor(calls++ / horizon)]?.push(next);
					return { state: next, cost: stepCost(obstacles, next), done: false };
				}, state);
				return {
					first: d.action,
					plan: rollout(state, d.plan.flat()),
					samples,
					note: `best plan cost ${n(d.cost)}`
				};
			},
			free: () => rhea.free()
		};
	}
	if (run.mode === 'stl') {
		return {
			decide(state: State): Decision {
				const paths = HEADINGS.map((v) => follow(state, v));
				const pick = evo.stlShield(formula(distance(state)), paths, (p) => signals(obstacles, p))!;
				return {
					first: steer(state, HEADINGS[pick.index]),
					plan: paths[pick.index],
					samples: paths.filter((_, i) => i % 2 === 0),
					note: `robustness ${n(pick.robustness)}`
				};
			},
			free() {}
		};
	}
	const mppi = new evo.Mppi({ ...BASE, ...run.options, seed } as evo.MppiOptions);
	let state: State = [...START];
	// The first candidates of each update, as the package evaluates them.
	let sampled: State[][] = [];
	const nominal = (plan: number[]) => {
		if (sampled.length < SAMPLES) sampled.push(rollout(state, plan));
		return cost(obstacles, state, plan);
	};
	let risky: evo.RiskAverse | undefined;
	let objective = nominal;
	if (run.mode === 'risk' || run.mode === 'ambiguity') {
		risky = new evo.RiskAverse(
			nominal,
			(plan, next) => {
				let s = state;
				return Array.from({ length: plan.length / 2 }, (_, k) => {
					s = move(s, plan[2 * k], plan[2 * k + 1], push(next));
					return Math.max(0, RISK_MARGIN - clearance(obstacles, s[0], s[1]));
				});
			},
			{
				...(RISK as evo.RiskAverseOptions),
				...(run.mode === 'ambiguity' ? { ambiguity: AMBIGUITY } : {}),
				seed
			}
		);
		objective = (plan) => risky!.evaluate(plan);
	}
	const margins = (plan: number[]) => [
		clearance(obstacles, state[0], state[1]) - SHIELD.margin,
		...rollout(state, plan).map(([x, y]) => clearance(obstacles, x, y) - SHIELD.margin)
	];
	return {
		decide(now: State): Decision {
			state = now;
			sampled = [];
			const plan = mppi.replan(objective);
			let first = plan.first;
			let controls = plan.controls;
			if (run.mode === 'shield') {
				mppi.repair((p) => evo.barrierViolation(margins(p), SHIELD.decay), SHIELD.repair);
				controls = mppi.nominal;
				first = controls.slice(0, 2);
			}
			return {
				first,
				plan: rollout(state, controls),
				samples: sampled,
				note: `${Math.round(plan.effectiveSamples)} samples count`
			};
		},
		free() {
			mppi.free();
			risky?.free();
		}
	};
}

export function drive(run: ControlRun, layout: Layout, seed: number): Outcome {
	const { obstacles } = layout;
	const control = controller(run, layout, seed);
	const pushes = random(seed);
	let state: State = [...START];
	const path: Point[] = [point(state)];
	const frames: ControlFrame[] = [];
	let closest = Infinity;
	let touches = 0;
	let change = 0;
	let last = [0, 0];
	let step = 0;
	try {
		while (step < MAX_STEPS && !arrived(state)) {
			const d = control.decide(state);
			const first = d.first;
			state = move(state, first[0], first[1], push(pushes));
			path.push(point(state));
			change += Math.hypot(first[0] - last[0], first[1] - last[1]);
			last = first;
			const h = clearance(obstacles, state[0], state[1]);
			closest = Math.min(closest, h);
			if (h < 0) touches++;
			step++;
			frames.push({
				step: step - 1,
				samples: d.samples.map(thin),
				plan: thin(d.plan),
				note: [
					`Step ${step}`,
					`${n(step * 0.1, 1)} s`,
					`${n(distance(state))} to the goal`,
					`${n(h)} from the nearest obstacle`,
					d.note
				].join(' · ')
			});
		}
	} finally {
		control.free();
	}

	const every = Math.ceil(frames.length / FRAMES);
	const kept = frames.filter((_, i) => i % every === 0 || i === frames.length - 1);
	const outcome = arrived(state)
		? `Reached the goal after ${step} steps (${n(step * 0.1, 1)} s)`
		: `Did not reach the goal in ${n(MAX_STEPS * 0.1, 1)} s; it ended ${n(distance(state))} from it`;
	const touched = touches
		? `, touching an obstacle in ${touches} step${touches === 1 ? '' : 's'}`
		: '';
	return {
		trace: {
			scene: {
				kind: 'control',
				size: SIZE,
				obstacles,
				radius: RADIUS,
				goal: GOAL,
				path
			},
			frames: kept,
			legend: `${layout.name}: the robot drives from the left to the goal on the right, pushed at random.`
		} satisfies Trace,
		summary: `${outcome}. Closest to an obstacle: ${n(closest)}${touched}. Control change: ${n(change, 0)}.`
	};
}
