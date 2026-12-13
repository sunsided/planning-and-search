// The runs of evolutionary-planning that search something other than numbers or paths: MAP-Elites
// over a map of behaviour, genetic programming of formulas, the evolutionary programmer that
// evolves path planners, and the genetic algorithm over plans of a SAS+ task. Plain code without
// the package, so that the page can show the choices and the program without loading it.

import { literal } from '../literal.ts';
import { GRIDS, type GraphRun } from './graphs.ts';

// MAP-Elites

/** A function of DIMENSIONS values, all in `[-bound, bound]`. */
export interface Niche {
	name: string;
	cost: 'rastrigin' | 'rosenbrock' | 'sphere';
	bound: number;
}

export const DIMENSIONS = 6;
export const BINS = 20;

/** The first is the one a page opens with. */
export const NICHES: Niche[] = [
	{ name: 'Rastrigin', cost: 'rastrigin', bound: 5.12 },
	{ name: 'Rosenbrock', cost: 'rosenbrock', bound: 2 },
	{ name: 'Sphere', cost: 'sphere', bound: 5 }
];

/** The behaviour of a candidate: the mean of its first three values, and of its last three. */
export const descriptor = (x: number[]) => [(x[0] + x[1] + x[2]) / 3, (x[3] + x[4] + x[5]) / 3];

export const ELITES: GraphRun = {
	options: { maxEvaluations: 20_000 },
	hint: 'Each cell keeps the cheapest candidate whose means fall into it. Random candidates have means near the middle, so the map starts there; children of the elites at its edge reach further out, and every cell gets darker as its elite improves. The corners need all three values at a bound, and stay empty longest.'
};

export function elitesProgram(run: GraphRun, niche: Niche, seed: number): string {
	const box = `Array(${DIMENSIONS}).fill(${niche.bound})`;
	return `// npm install @sunsided/evolutionary-planning
import { mapElites, ${niche.cost} } from '@sunsided/evolutionary-planning';

// ${DIMENSIONS} values; the behaviour is the mean of the first three and of the last three.
const space = { type: 'real', lower: ${box}.map((b) => -b), upper: ${box} };
const evaluate = (x) => ({
	cost: ${niche.cost}(x),
	descriptor: [(x[0] + x[1] + x[2]) / 3, (x[3] + x[4] + x[5]) / 3]
});
const grid = { lower: [-${niche.bound}, -${niche.bound}], upper: [${niche.bound}, ${niche.bound}], bins: [${BINS}, ${BINS}] };
const result = mapElites(space, evaluate, ${literal({ grid: 0, ...run.options, seed }).replace('grid: 0', 'grid')});
console.log(result.elites.length, result.coverage);`;
}

// Genetic programming

/** The symbols of the programs: three functions of two arguments, and two terminals. */
export const SYMBOLS = ['+', '−', '×', 'x', '1'];
export const ARITIES = [2, 2, 2, 0, 0];
export const SPACE = { type: 'program', arities: ARITIES, minDepth: 1, maxDepth: 6, maxLength: 60 };

/** A formula to find, given at 21 points from -1 to 1. */
export interface Target {
	name: string;
	formula: string;
	/** The same in JavaScript. */
	js: string;
	f: (x: number) => number;
}

/** The first is the one a page opens with. */
export const TARGETS: Target[] = [
	{
		name: 'Quartic',
		formula: 'x⁴ + x³ + x² + x',
		js: 'x ** 4 + x ** 3 + x ** 2 + x',
		f: (x) => x ** 4 + x ** 3 + x ** 2 + x
	},
	{ name: 'Cubic', formula: 'x³ − x', js: 'x ** 3 - x', f: (x) => x ** 3 - x },
	{
		name: 'Quintic',
		formula: 'x⁵ − 2x³ + x',
		js: 'x ** 5 - 2 * x ** 3 + x',
		f: (x) => x ** 5 - 2 * x ** 3 + x
	}
];

export const XS = Array.from({ length: 21 }, (_, i) => +(-1 + i / 10).toFixed(1));

/** The value of a program, given in prefix order, at `x`. */
export function evaluate(program: number[], x: number): number {
	let i = 0;
	const next = (): number => {
		switch (program[i++]) {
			case 0:
				return next() + next();
			case 1:
				return next() - next();
			case 2:
				return next() * next();
			case 3:
				return x;
			default:
				return 1;
		}
	};
	return next();
}

/** A program as a formula, with brackets around every function. */
export function show(program: number[]): string {
	let i = 0;
	const next = (): string => {
		const s = program[i++];
		if (!ARITIES[s]) return SYMBOLS[s];
		const a = next();
		return `(${a} ${SYMBOLS[s]} ${next()})`;
	};
	return next();
}

/** The sum of the distances to the target at its points. */
export const error = (program: number[], t: Target) =>
	XS.reduce((sum, x) => sum + Math.abs(evaluate(program, x) - t.f(x)), 0);

export const GP: GraphRun = {
	options: { populationSize: 200, maxEvaluations: 20_000, targetCost: 1e-9 },
	hint: 'Programs of +, −, ×, x and 1, as trees up to depth 6. The first trees are random; subtree crossover and mutation make better ones. Each frame shows the best program so far and its curve, against the points to match. The programs come out longer than needed: nothing asks for short ones.'
};

export function gpProgram(run: GraphRun, target: Target, seed: number): string {
	return `// npm install @sunsided/evolutionary-planning
import { geneticAlgorithm } from '@sunsided/evolutionary-planning';

// The symbols +, −, ×, x and 1, with their numbers of arguments; programs are in prefix order.
const space = ${literal(SPACE)};
const evaluate = (program, x) => {
	let i = 0;
	const next = () => [() => next() + next(), () => next() - next(), () => next() * next(), () => x, () => 1][program[i++]]();
	return next();
};
const target = (x) => ${target.js};
const xs = Array.from({ length: 21 }, (_, i) => -1 + i / 10);
const error = (program) => xs.reduce((sum, x) => sum + Math.abs(evaluate(program, x) - target(x)), 0);
const result = geneticAlgorithm(space, error, ${literal({ ...run.options, seed })});
console.log(result.best.genome, result.best.cost);`;
}

// The evolutionary programmer

/** How many paths a planner may try per grid. */
export interface Budget {
	name: string;
	evaluations: number;
}

/** The first is the one a page opens with. */
export const BUDGETS: Budget[] = [
	{ name: '60 paths', evaluations: 60 },
	{ name: '30 paths', evaluations: 30 },
	{ name: '150 paths', evaluations: 150 }
];

/** The meta-GA tries this many planners more in each frame, up to the last. */
export const PLANNERS = { step: 8, last: 64 };

export const PROGRAMMER: GraphRun = {
	options: { populationSize: 8 },
	hint: 'The genomes are planners: 18 bits for the selection, elitism, rates, population and scheme of a genetic algorithm that searches paths. Each is scored on the three grids of GA path planning, by how much longer than the shortest its paths are. Each frame tries 8 more planners; compare the best settings under a tight budget of paths with those under a loose one.'
};

/** The grids of GA path planning, as problems of the package. */
export const problems = () =>
	GRIDS.map((g) => ({
		graph: { type: 'grid' as const, rows: g.rows },
		start: g.start,
		goal: g.goal
	}));

export function programmerProgram(run: GraphRun, budget: Budget, seed: number): string {
	const grids = GRIDS.map(
		(g) =>
			`\t{ graph: { type: 'grid', rows: ${JSON.stringify(g.rows).replace(/"/g, "'").replace(/,/g, ', ')} }, start: ${g.start}, goal: ${g.goal} }`
	).join(',\n');
	return `// npm install @sunsided/evolutionary-planning
import { evolvePlanner } from '@sunsided/evolutionary-planning';

const problems = [
${grids}
];
const { planner, score } = evolvePlanner(problems, ${literal({ ...run.options, planners: PLANNERS.last, evaluations: budget.evaluations, seed })});
console.log(planner, \`\${(score * 100).toFixed(1)} % longer than the shortest paths\`);`;
}

// GA over SAS+ plans

/** A truck that carries parcels between places along roads, as a SAS+ task. */
export interface Task {
	name: string;
	places: string[];
	roads: [from: number, to: number, cost: number][];
	parcels: [from: number, to: number][];
}

/** The first is the one a page opens with. */
export const TASKS: Task[] = [
	{
		name: 'Line',
		places: ['A', 'B', 'C', 'D'],
		roads: [
			[0, 1, 2],
			[1, 2, 2],
			[2, 3, 2]
		],
		parcels: [
			[0, 3],
			[3, 0],
			[1, 2]
		]
	},
	{
		name: 'Two parcels',
		places: ['A', 'B', 'C'],
		roads: [
			[0, 1, 2],
			[1, 2, 2],
			[0, 2, 5]
		],
		parcels: [
			[0, 2],
			[1, 0]
		]
	},
	{
		name: 'Hub',
		places: ['H', 'N', 'E', 'S', 'W'],
		roads: [
			[0, 1, 2],
			[0, 2, 2],
			[0, 3, 2],
			[0, 4, 2]
		],
		parcels: [
			[1, 3],
			[2, 4],
			[3, 1],
			[4, 2]
		]
	}
];

/**
 * The task in the `output.sas` format of Fast Downward's translator: the truck's place, and each
 * parcel's place or the truck; the truck starts at the first place. Driving costs the road's
 * cost, loading and unloading cost 1.
 */
export function sas(t: Task): string {
	const P = t.places.length;
	const variable = (name: string, atoms: string[]) => [
		'begin_variable',
		name,
		'-1',
		String(atoms.length),
		...atoms,
		'end_variable'
	];
	const ops: string[][] = [];
	for (const [a, b, cost] of t.roads)
		for (const [x, y] of [
			[a, b],
			[b, a]
		])
			ops.push([`drive ${t.places[x]} ${t.places[y]}`, '0', '1', `0 0 ${x} ${y}`, String(cost)]);
	t.parcels.forEach((_, i) =>
		t.places.forEach((p, x) => {
			ops.push([`load p${i + 1} ${p}`, '1', `0 ${x}`, '1', `0 ${i + 1} ${x} ${P}`, '1']);
			ops.push([`unload p${i + 1} ${p}`, '1', `0 ${x}`, '1', `0 ${i + 1} ${P} ${x}`, '1']);
		})
	);
	return [
		...['begin_version', '3', 'end_version', 'begin_metric', '1', 'end_metric'],
		String(1 + t.parcels.length),
		...variable(
			'truck',
			t.places.map((p) => `Atom at(truck, ${p})`)
		),
		...t.parcels.flatMap((_, i) =>
			variable(`parcel${i + 1}`, [
				...t.places.map((p) => `Atom at(p${i + 1}, ${p})`),
				`Atom in(p${i + 1}, truck)`
			])
		),
		'0',
		...['begin_state', '0', ...t.parcels.map(([from]) => String(from)), 'end_state'],
		...['begin_goal', String(t.parcels.length), ...t.parcels.map(([, to], i) => `${i + 1} ${to}`)],
		'end_goal',
		String(ops.length),
		...ops.flatMap((o) => ['begin_operator', ...o, 'end_operator']),
		'0'
	]
		.join('\n')
		.concat('\n');
}

/** The run gets this many evaluations more in each frame, up to the last. */
export const EVALUATIONS = { step: 500, last: 8_000 };

export const SAS: GraphRun = {
	options: { repair: 'replace' },
	hint: 'A genome is a chain of operators. Simulated from the start, it skips those that do not apply, and replacing them in the genome keeps the chains short. Each frame runs the same search with 500 more evaluations: the plan gets cheaper, often down to the cheapest one.'
};

export function sasProgram(run: GraphRun, task: Task, seed: number): string {
	return `// npm install @sunsided/evolutionary-planning
import { evolvePlan } from '@sunsided/evolutionary-planning';

// ${task.name}: a truck at ${task.places[0]} carries ${task.parcels.map(([a, b], i) => `p${i + 1} from ${task.places[a]} to ${task.places[b]}`).join(', ')}.
const sas = \`${sas(task)}\`;
const result = evolvePlan(sas, ${literal({ ...run.options, maxEvaluations: EVALUATIONS.last, seed })});
console.log(result.plan?.map((step) => step.name), result.cost);`;
}
