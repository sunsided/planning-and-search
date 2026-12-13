// Which multi-objective algorithm of the npm package @sunsided/evolutionary-planning a page runs,
// and the problems of two objectives it runs on. Two objectives, so that every candidate is a
// point in the plane of its two costs. Plain code, without the package: the page imports it.

export interface FrontRun {
	/** The function the package exports. */
	algorithm: 'nsga2' | 'nsga3' | 'moead';
	/** The option that sets its directions: the number of objectives, or evenly spread vectors. */
	setting: 'objectives' | 'references' | 'weights';
	/** What to look for; inline rich text. */
	hint: string;
}

export interface FrontProblem {
	/** ZDT1 to ZDT3 of the package. */
	zdt: 1 | 2 | 3;
	name: string;
	/** The second cost at the bottom of the view; ZDT3's front dips below 0. */
	bottom: number;
}

/** The decision values: few, so that 3,000 evaluations get close to the front. */
export const VALUES = 5;
// Evaluations and not a time limit: the same seed gives the same run on every machine.
export const LIMIT = 3_000;
/** `dasDennis(2, DIVISIONS)` gives DIVISIONS + 1 evenly spread directions. */
export const DIVISIONS = 49;

/** The first is the one a page opens with. */
export const FRONTS: FrontProblem[] = [
	{ zdt: 1, name: 'ZDT1', bottom: 0 },
	{ zdt: 2, name: 'ZDT2', bottom: 0 },
	{ zdt: 3, name: 'ZDT3', bottom: -0.8 }
];

export const PARETO: Record<string, FrontRun> = {
	'nsga-ii': {
		algorithm: 'nsga2',
		setting: 'objectives',
		hint: 'A population of 100, sorted into fronts; the crowding distance keeps the members of a front apart. The candidates fall towards the front, and the best compromises spread along all of it.'
	},
	'nsga-iii': {
		algorithm: 'nsga3',
		setting: 'references',
		hint: 'It keeps the members nearest to 50 evenly spread reference directions instead of the least crowded ones. It is made for three objectives and more; with two it moves much like NSGA-II.'
	},
	'moea-d': {
		algorithm: 'moead',
		setting: 'weights',
		hint: 'One problem of a single cost for each of 50 weight vectors, solved by a population of 50 whose neighbours share their children. On ZDT3, weights that point into a gap of the front share a point with their neighbours.'
	}
};

/** The program that does what the page does, to copy. */
export function program({ algorithm, setting }: FrontRun, p: FrontProblem, seed: number): string {
	const zeros = Array(VALUES).fill(0).join(', ');
	const ones = Array(VALUES).fill(1).join(', ');
	const directions = setting === 'objectives' ? '2' : `dasDennis(2, ${DIVISIONS})`;
	const imports = setting === 'objectives' ? [algorithm, 'zdt'] : ['dasDennis', algorithm, 'zdt'];
	return `// npm install @sunsided/evolutionary-planning
import { ${imports.join(', ')} } from '@sunsided/evolutionary-planning';

const space = { type: 'real', lower: [${zeros}], upper: [${ones}] };
const result = ${algorithm}(space, (x) => zdt(${p.zdt}, x), {
	${setting}: ${directions},
	maxEvaluations: ${LIMIT},
	seed: ${seed}
});
console.log(result.front.map((e) => e.objectives), result.stop);`;
}
