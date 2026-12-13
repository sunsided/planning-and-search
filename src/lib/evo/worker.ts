// Runs an optimizer, a controller steering the robot, a multi-objective algorithm, the genetic
// algorithm on paths, tours, programs and plans, MAP-Elites or the evolutionary programmer, off
// the page's thread. The package throws on
// arguments it rejects; the page shows that message.

import { CONTROL, LAYOUTS } from './control.ts';
import { drive } from './drive.ts';
import { illuminate, plan, regress, route, tour, tune } from './evolve.ts';
import { FRONTS, PARETO } from './fronts.ts';
import { GRIDS, PATH, TOUR, TOURS } from './graphs.ts';
import { trade } from './pareto.ts';
import { BUDGETS, ELITES, GP, NICHES, PROGRAMMER, SAS, TARGETS, TASKS } from './programs.ts';
import { PROBLEMS, RUNS } from './runs.ts';
import { solve } from './solve.ts';

export interface Request {
	id: number;
	task:
		'optimize' | 'drive' | 'trade' | 'route' | 'tour' | 'illuminate' | 'regress' | 'tune' | 'plan';
	/** The algorithm's slug, and the index of the problem or layout. */
	slug: string;
	choice: number;
	seed: number;
}

onmessage = ({ data: r }: MessageEvent<Request>) => {
	try {
		const outcome = {
			optimize: () => solve(RUNS[r.slug], PROBLEMS[r.choice], r.seed),
			drive: () => drive(CONTROL[r.slug], LAYOUTS[r.choice], r.seed),
			trade: () => trade(PARETO[r.slug], FRONTS[r.choice], r.seed),
			route: () => route(PATH, GRIDS[r.choice], r.seed),
			tour: () => tour(TOUR, TOURS[r.choice], r.seed),
			illuminate: () => illuminate(ELITES, NICHES[r.choice], r.seed),
			regress: () => regress(GP, TARGETS[r.choice], r.seed),
			tune: () => tune(PROGRAMMER, BUDGETS[r.choice], r.seed),
			plan: () => plan(SAS, TASKS[r.choice], r.seed)
		}[r.task]();
		postMessage({ id: r.id, outcome });
	} catch (e) {
		postMessage({ id: r.id, error: (e as Error).message });
	}
};
