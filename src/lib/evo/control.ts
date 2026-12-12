// A robot for the MPPI pages to steer: a disc that accelerates in two directions, crosses a
// square of 10 by 10 from the left to a goal on the right, and is pushed at random on the way.
// Plain code without the package, so that the page can show the layouts and the program
// without loading it.

export type Point = [number, number];
/** Robot state: position and velocity. */
export type State = [x: number, y: number, vx: number, vy: number];
/** An obstacle: centre and radius. */
export type Disc = [x: number, y: number, r: number];

export const SIZE = 10;
export const DT = 0.1;
/** Steps of a plan, and the most steps of a run. */
export const STEPS = 20;
export const MAX_STEPS = 140;
export const RADIUS = 0.3;
export const START: State = [1, 5, 0, 0];
export const GOAL: Point = [9, 5];
/** The largest acceleration per direction, and the largest random push. */
export const ACCEL = 3;
export const PUSH = 1;
const SPEED = 2.5;

export interface Layout {
	name: string;
	obstacles: Disc[];
}

/** The first is the one a page opens with. */
export const LAYOUTS: Layout[] = [
	{ name: 'Pillar', obstacles: [[5, 5, 1.2]] },
	{
		name: 'Slalom',
		obstacles: [
			[3.5, 4, 0.9],
			[5.5, 6.2, 0.9],
			[7.2, 4.2, 0.8]
		]
	},
	{
		name: 'Gap',
		obstacles: [
			[5, 3.4, 1.1],
			[5, 6.6, 1.1]
		]
	}
];

/** One step of the robot; `push` is a random acceleration on top of the control. */
export function move([x, y, vx, vy]: State, ax: number, ay: number, push: Point = [0, 0]): State {
	const ux = vx + (ax + push[0]) * DT;
	const uy = vy + (ay + push[1]) * DT;
	return [x + ux * DT, y + uy * DT, ux, uy];
}

/** The distance from the robot's edge to the nearest obstacle; below 0 it touches one. */
export const clearance = (obstacles: Disc[], x: number, y: number) =>
	Math.min(...obstacles.map(([cx, cy, r]) => Math.hypot(x - cx, y - cy) - r - RADIUS));

export const distance = ([x, y]: number[]) => Math.hypot(x - GOAL[0], y - GOAL[1]);

/** Where a plan leads from `state`: one position per step. */
export function rollout(state: State, plan: number[]): State[] {
	const out: State[] = [];
	for (let k = 0; k < plan.length / 2; k++)
		out.push((state = move(state, plan[2 * k], plan[2 * k + 1])));
	return out;
}

/**
 * The cost of a plan: the distance to the goal at every step and at the end, a steep price for
 * touching an obstacle, and smaller ones for speeding and for leaving the square.
 */
export function cost(obstacles: Disc[], state: State, plan: number[]): number {
	let c = 0;
	let s = state;
	for (let k = 0; k < plan.length / 2; k++) {
		s = move(s, plan[2 * k], plan[2 * k + 1]);
		const h = clearance(obstacles, s[0], s[1]);
		const v = Math.hypot(s[2], s[3]);
		c += DT * distance(s);
		if (h < 0) c += DT * 1000 * (1 - h);
		if (v > SPEED) c += DT * 20 * (v - SPEED) ** 2;
		if (s[0] < 0 || s[0] > SIZE || s[1] < 0 || s[1] > SIZE) c += DT * 100;
	}
	return c + 3 * distance(s);
}

/** Whether the robot has arrived: near the goal and slow. */
export const arrived = (s: State) => distance(s) < 0.3 && Math.hypot(s[2], s[3]) < 0.8;

/** A generator of numbers from 0 to 1 decided by `seed` (mulberry32), for the pushes. */
export function random(seed: number): () => number {
	let a = seed | 0;
	return () => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** A random push of at most PUSH per direction. */
export const push = (next: () => number): Point => [
	(next() - 0.5) * 2 * PUSH,
	(next() - 0.5) * 2 * PUSH
];

export interface ControlRun {
	/** Options of the package's `Mppi`, on top of BASE. */
	options: Record<string, unknown>;
	/** What else the run does: weigh risk, allow for stronger pushes, or repair the plan. */
	mode: 'plain' | 'risk' | 'ambiguity' | 'shield';
	/** What to look for; inline rich text. */
	hint: string;
}

/** The options every MPPI page shares. `persistence: 1` prices changes of the plan, not effort. */
export const BASE = {
	steps: STEPS,
	sigma: [1.5, 1.5],
	samples: 256,
	persistence: 1,
	weightRange: [10, 30],
	bounds: { lower: [-ACCEL, -ACCEL], upper: [ACCEL, ACCEL] }
};

/** How the risk pages weigh risk: the loss is how far a pushed robot comes within RISK_MARGIN. */
export const RISK_MARGIN = 0.3;
export const RISK = {
	scenarios: 8,
	level: 0.9,
	penalty: { type: 'hinge', limit: 0.1, weight: 200 }
};
export const AMBIGUITY = { radius: 0.01, lipschitz: 1, order: 1 };
/** Shield-MPPI keeps this distance, and lets it shrink by at most a fifth per step. */
export const SHIELD = { margin: 0.2, decay: 0.8, repair: { iterations: 200, step: 1 } };

const run = (
	hint: string,
	options: ControlRun['options'] = {},
	mode: ControlRun['mode'] = 'plain'
): ControlRun => ({
	options,
	mode,
	hint
});

export const CONTROL: Record<string, ControlRun> = {
	mppi: run(
		'Every step it simulates 256 noisy versions of its plan, a few of them drawn faint, and averages them by cost. The robot is pushed at random; it keeps only a small distance from the obstacles.'
	),
	'lp-mppi': run(
		'The noise is low-pass filtered, so the sampled plans are smooth curves. Compare the control change in the summary with that of MPPI: it is several times smaller.',
		{ sigma: [0.6, 0.6], noise: { type: 'lowPass', cutoff: 0.2, order: 2 } }
	),
	'colored-noise-mppi': run(
		'The power of the noise falls with its frequency, so the sampled plans are slow curves. Compare the control change in the summary with that of MPPI.',
		{ sigma: [0.6, 0.6], noise: { type: 'colored', exponent: 2 } }
	),
	'dial-mpc': run(
		'Four updates every step, each with less noise than the one before. It usually reaches the goal sooner than MPPI.',
		{ annealing: {} }
	),
	'covo-mpc': run(
		'It estimates the curvature of the cost around its plan and shapes the noise to it, with 256 more evaluations per step.',
		{ curvature: { usage: 'covariance' } }
	),
	'variance-reduced-mppi': run(
		'It samples around the optimum of a quadratic model of the cost. Obstacles make that model a poor fit here: it is slower than MPPI on this robot.',
		{ curvature: { usage: 'proposal', spread: 2 } }
	),
	'svg-mppi': run(
		'Before each update a few particles pick a way around the obstacles, and the samples follow the best one. The pillar can be passed on either side.',
		{ guide: { particles: 4 } }
	),
	dsmppi: run('One fixed set of evenly spread points instead of new random noise every step.', {
		points: 'fixed'
	}),
	'ra-mppi': run(
		'It simulates every plan under 8 random pushes and adds the risk of coming close to an obstacle. It keeps more distance than MPPI, and does not risk the gap.',
		{ samples: 128 },
		'risk'
	),
	'dr2-mppi': run(
		'Like RA-MPPI, but it allows for pushes that differ from the simulated ones. It keeps a little more distance still.',
		{ samples: 128 },
		'ambiguity'
	),
	'shield-mppi': run(
		`After each update it repairs the plan until the distance to the obstacles, less ${SHIELD.margin}, shrinks by at most a fifth per step. It keeps about ${SHIELD.margin} from the obstacles, where MPPI comes closer.`,
		{},
		'shield'
	)
};

/** The program that does what the page does, to copy. */
export function program(r: ControlRun, layout: Layout, seed: number): string {
	const options = JSON.stringify({ ...BASE, ...r.options, seed })
		.replace(/"(\w+)":/g, '$1: ')
		.replace(/,(?=\S)/g, ', ')
		.replace(/"/g, "'");
	const obstacles = JSON.stringify(layout.obstacles).replace(/,/g, ', ');
	const objective = {
		plain: 'cost',
		risk: 'riskAverse',
		ambiguity: 'riskAverse',
		shield: 'cost'
	}[r.mode];
	const risk =
		r.mode === 'risk' || r.mode === 'ambiguity'
			? `
// The risk of a plan: how far the robot, pushed at random, comes within ${RISK_MARGIN} of an obstacle.
const risky = new RiskAverse(
	(plan) => cost(state, plan),
	(plan, random) => {
		let s = state;
		return Array.from({ length: plan.length / 2 }, (_, k) => {
			s = move(s, plan[2 * k], plan[2 * k + 1], [(random() - 0.5) * ${2 * PUSH}, (random() - 0.5) * ${2 * PUSH}]);
			return Math.max(0, ${RISK_MARGIN} - clearance(s));
		});
	},
	${JSON.stringify(
		r.mode === 'ambiguity' ? { ...RISK, ambiguity: AMBIGUITY, seed } : { ...RISK, seed }
	)
		.replace(/"(\w+)":/g, '$1: ')
		.replace(/,(?=\S)/g, ', ')
		.replace(/"/g, "'")}
);
const riskAverse = (plan) => risky.evaluate(plan);
`
			: '';
	const shield =
		r.mode === 'shield'
			? `
	// Repair the plan: the distance to the obstacles, less ${SHIELD.margin}, may shrink by at most a fifth per step.
	controller.repair((plan) => {
		let s = state;
		const margins = [clearance(s) - ${SHIELD.margin}];
		for (let k = 0; k < plan.length / 2; k++) {
			s = move(s, plan[2 * k], plan[2 * k + 1]);
			margins.push(clearance(s) - ${SHIELD.margin});
		}
		return barrierViolation(margins, ${SHIELD.decay});
	}, { iterations: ${SHIELD.repair.iterations}, step: ${SHIELD.repair.step} });
	const first = controller.nominal.slice(0, 2);`
			: '';
	return `// npm install @sunsided/evolutionary-planning
import { Mppi${risk ? ', RiskAverse' : ''}${shield ? ', barrierViolation' : ''} } from '@sunsided/evolutionary-planning';

const obstacles = ${obstacles}; // x, y, radius
const goal = [${GOAL.join(', ')}];
const radius = ${RADIUS};
const dt = ${DT};

// The robot: position and velocity; it accelerates by the controls and a push.
const move = ([x, y, vx, vy], ax, ay, [px, py] = [0, 0]) => {
	const ux = vx + (ax + px) * dt;
	const uy = vy + (ay + py) * dt;
	return [x + ux * dt, y + uy * dt, ux, uy];
};
const clearance = ([x, y]) =>
	Math.min(...obstacles.map(([cx, cy, r]) => Math.hypot(x - cx, y - cy) - r - radius));
const toGoal = ([x, y]) => Math.hypot(x - goal[0], y - goal[1]);

// The cost of a plan of ${STEPS} steps, two controls each: the distance to the goal, and a steep
// price for touching an obstacle. The page also prices speeding and leaving the square.
const cost = (start, plan) => {
	let s = start;
	let c = 0;
	for (let k = 0; k < plan.length / 2; k++) {
		s = move(s, plan[2 * k], plan[2 * k + 1]);
		c += dt * toGoal(s) + (clearance(s) < 0 ? dt * 1000 * (1 - clearance(s)) : 0);
	}
	return c + 3 * toGoal(s);
};

let state = [${START.join(', ')}];
${risk}const controller = new Mppi({ ${options.slice(1, -1)} });
for (let step = 0; step < ${MAX_STEPS} && toGoal(state) > 0.3; step++) {
	const { first: planned } = controller.replan((plan) => ${objective === 'cost' ? 'cost(state, plan)' : 'riskAverse(plan)'});${shield || '\n\tconst first = planned;'}
	const push = [(Math.random() - 0.5) * ${2 * PUSH}, (Math.random() - 0.5) * ${2 * PUSH}];
	state = move(state, first[0], first[1], push);
}
console.log(state);`;
}
