// Which optimizer of the npm package @sunsided/evolutionary-planning an algorithm page runs,
// and the functions of two values it can run on. Two values, so that the reader sees every
// candidate on a map of the cost.

export interface Run {
	/** The function the package exports. */
	optimizer: string;
	/** What it starts from: a point and a step size, the box, or the box as a space. */
	from: 'start' | 'bounds' | 'space';
	options: Record<string, unknown>;
	/** What to look for; inline rich text. */
	hint: string;
}

export interface Problem {
	/** The function the package exports. */
	cost: 'rastrigin' | 'rosenbrock' | 'ellipsoid';
	name: string;
	lower: [number, number];
	upper: [number, number];
	/** Where the optimizers that need a point start, and their first step size. */
	start: [number, number];
	sigma: number;
	optimum: [number, number];
}

/** The first is the one a page opens with. */
export const PROBLEMS: Problem[] = [
	{
		cost: 'rosenbrock',
		name: 'Rosenbrock',
		lower: [-2, -1],
		upper: [2, 3],
		start: [-1.5, 2.5],
		sigma: 0.5,
		optimum: [1, 1]
	},
	{
		cost: 'rastrigin',
		name: 'Rastrigin',
		lower: [-5.12, -5.12],
		upper: [5.12, 5.12],
		start: [3.5, 3.5],
		sigma: 1.5,
		optimum: [0, 0]
	},
	{
		cost: 'ellipsoid',
		name: 'Ellipsoid',
		lower: [-5, -5],
		upper: [5, 5],
		start: [4, 4],
		sigma: 1,
		optimum: [0, 0]
	}
];

// Evaluations and not a time limit: the same seed gives the same run on every machine.
const LIMIT = { maxEvaluations: 2_000 };
const run = (
	optimizer: string,
	from: Run['from'],
	hint: string,
	options: Run['options'] = {}
): Run => ({ optimizer, from, options: { ...LIMIT, ...options }, hint });

export const RUNS: Record<string, Run> = {
	'cma-es': run(
		'cmaEs',
		'start',
		'Watch the cloud of candidates stretch along the valley of Rosenbrock, then shrink to its end. On Rastrigin it often settles in a local optimum.'
	),
	'ipop-cma-es': run(
		'ipopCmaEs',
		'bounds',
		'When CMA-ES gets stuck, it starts again from a random point with twice the population. Rastrigin shows the restarts best.'
	),
	'cr-fm-nes': run(
		'crFmNes',
		'start',
		'Two values are far fewer than it is made for, but it moves like CMA-ES: a cloud that adapts its shape and size.'
	),
	'differential-evolution': run(
		'differentialEvolution',
		'bounds',
		'The population starts spread over the whole box. Each candidate moves by the difference of two others, so the steps shrink as the population gathers.'
	),
	rades: run(
		'rades',
		'bounds',
		'A small population whose stuck members start again near the best one; on Rastrigin they keep jumping between optima.'
	),
	es: run(
		'evolutionStrategy',
		'bounds',
		'100 children per generation around 15 parents; the step sizes adapt with them.'
	),
	'1-plus1-es': run(
		'onePlusOne',
		'start',
		'One candidate at a time; the step grows after successes and shrinks after failures, by the one-fifth rule. On Rastrigin it gets stuck in the first optimum it finds.'
	),
	'genetic-algorithm': run(
		'geneticAlgorithm',
		'space',
		'A population of 100 with simulated binary crossover and polynomial mutation. It finds the region of the optimum fast, and refines it slowly.'
	),
	rmhc: run(
		'hillClimb',
		'space',
		'One candidate, changed at random; a change is kept if it is not worse. Each frame shows the latest steps: a short trail that wanders along the valley of Rosenbrock.'
	),
	'memetic-algorithm': run(
		'geneticAlgorithm',
		'space',
		"A genetic algorithm with a population of 20 that improves a fifth of its children with 30 evaluations of Rosenbrock's method. The tight clusters of candidates are those local searches; it gets far closer than the same algorithm without them.",
		{
			populationSize: 20,
			// The default schedule, up to 800 evaluations a search, would use the limit in a few searches.
			memetic: {
				local: { type: 'rosenbrock' },
				schedule: { type: 'fixed', probability: 0.2, evaluations: 30 }
			}
		}
	),
	'gleam-diffusion-model': run(
		'diffusionModel',
		'space',
		'60 individuals on a ring, each mating only with its 8 nearest neighbours, so good genes spread slowly and several regions are searched at once.'
	),
	hygleam: run(
		'diffusionModel',
		'space',
		"The diffusion model on a ring of 30 with demes of 5, whose best children are improved by Rosenbrock's method. How often and for how many evaluations adapts as it runs; it gets far closer than the diffusion model alone.",
		{
			populationSize: 30,
			demeSize: 5,
			memetic: {
				local: { type: 'rosenbrock' },
				schedule: { type: 'adaptive', intensities: [5, 10, 20, 40], window: 5 }
			}
		}
	)
};

/** Options as a JavaScript object literal, for the programs to copy. */
export const literal = (o: object) =>
	JSON.stringify(o)
		.replace(/"(\w+)":/g, '$1: ')
		.replace(/,(?=\S)/g, ', ')
		.replace(/\{/g, '{ ')
		.replace(/\}/g, ' }')
		.replace(/"/g, "'");

/** The program that does what the page does, to copy. */
export function program({ optimizer, from, options }: Run, p: Problem, seed: number): string {
	const opts = { ...options, seed };
	const box = `const box = { lower: [${p.lower.join(', ')}], upper: [${p.upper.join(', ')}] };\n`;
	const [setup, call] = {
		start: [
			'',
			`${optimizer}(${p.cost}, [${p.start.join(', ')}], ${literal({ sigma: p.sigma, ...opts })})`
		],
		bounds: [
			box,
			`${optimizer}(${p.cost}, box, ${literal(opts).replace(/^\{ /, optimizer === 'ipopCmaEs' ? '{ bounds: box, ' : '{ ')})`
		],
		space: [box, `${optimizer}({ type: 'real', ...box }, ${p.cost}, ${literal(opts)})`]
	}[from];
	return `// npm install @sunsided/evolutionary-planning
import { ${optimizer}, ${p.cost} } from '@sunsided/evolutionary-planning';

${setup}const result = ${call};
console.log(result.best.genome, result.best.cost, result.stop);`;
}
