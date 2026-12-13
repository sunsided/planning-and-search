// Runs a router off the page's thread. The package throws on arguments it rejects; the page
// shows that message.

import { DIAGRAMS, RUNS } from './diagrams.ts';
import { solve } from './solve.ts';

export interface Request {
	id: number;
	slug: string;
	/** The index of the diagram. */
	choice: number;
}

onmessage = ({ data: r }: MessageEvent<Request>) => {
	try {
		postMessage({ id: r.id, outcome: solve(RUNS[r.slug], DIAGRAMS[r.choice]) });
	} catch (e) {
		postMessage({ id: r.id, error: (e as Error).message });
	}
};
