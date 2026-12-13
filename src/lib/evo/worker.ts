// Runs an optimizer, MPPI steering the robot, or a multi-objective algorithm, off the page's
// thread. The package throws on
// arguments it rejects; the page shows that message.

import { CONTROL, LAYOUTS } from './control.ts';
import { drive } from './drive.ts';
import { FRONTS, PARETO } from './fronts.ts';
import { trade } from './pareto.ts';
import { PROBLEMS, RUNS } from './runs.ts';
import { solve } from './solve.ts';

export interface Request {
	id: number;
	task: 'optimize' | 'drive' | 'trade';
	/** The algorithm's slug, and the index of the problem or layout. */
	slug: string;
	choice: number;
	seed: number;
}

onmessage = ({ data: r }: MessageEvent<Request>) => {
	try {
		const outcome =
			r.task === 'drive'
				? drive(CONTROL[r.slug], LAYOUTS[r.choice], r.seed)
				: r.task === 'trade'
					? trade(PARETO[r.slug], FRONTS[r.choice], r.seed)
					: solve(RUNS[r.slug], PROBLEMS[r.choice], r.seed);
		postMessage({ id: r.id, outcome });
	} catch (e) {
		postMessage({ id: r.id, error: (e as Error).message });
	}
};
