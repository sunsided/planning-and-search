// Runs a search off the page's thread. The package throws on arguments it rejects; the page
// shows that message.

import { RUNS, settingsOf } from './games.ts';
import { solve } from './solve.ts';

export interface Request {
	id: number;
	slug: string;
	/** The index of the game among those of the run. */
	choice: number;
	seed: number;
}

onmessage = ({ data: r }: MessageEvent<Request>) => {
	try {
		const run = RUNS[r.slug];
		postMessage({ id: r.id, outcome: solve(run, settingsOf(run)[r.choice], r.seed) });
	} catch (e) {
		postMessage({ id: r.id, error: (e as Error).message });
	}
};
