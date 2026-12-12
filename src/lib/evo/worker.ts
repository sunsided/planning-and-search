// Runs an optimizer, or MPPI steering the robot, off the page's thread. The package throws on
// arguments it rejects; the page shows that message.

import { CONTROL, LAYOUTS } from './control.ts';
import { drive } from './drive.ts';
import { PROBLEMS, RUNS } from './runs.ts';
import { solve } from './solve.ts';

export interface Request {
	id: number;
	task: 'optimize' | 'drive';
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
				: solve(RUNS[r.slug], PROBLEMS[r.choice], r.seed);
		postMessage({ id: r.id, outcome });
	} catch (e) {
		postMessage({ id: r.id, error: (e as Error).message });
	}
};
