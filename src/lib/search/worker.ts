// Runs a search off the page's thread. The package throws on arguments it rejects; the page
// shows that message.

import { GRIDS, RUNS } from './grids.ts';
import { solve } from './solve.ts';

export interface Request {
	id: number;
	slug: string;
	/** The index of the grid. */
	choice: number;
}

onmessage = ({ data: r }: MessageEvent<Request>) => {
	try {
		postMessage({ id: r.id, outcome: solve(RUNS[r.slug], GRIDS[r.choice]) });
	} catch (e) {
		postMessage({ id: r.id, error: (e as Error).message });
	}
};
