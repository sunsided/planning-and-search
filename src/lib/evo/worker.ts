// Runs an optimizer off the page's thread. The package throws on arguments it rejects; the
// page shows that message.

import type { Problem, Run } from './runs.ts';
import { solve } from './solve.ts';

onmessage = ({ data }: MessageEvent<{ id: number; run: Run; problem: Problem; seed: number }>) => {
	try {
		postMessage({ id: data.id, outcome: solve(data.run, data.problem, data.seed) });
	} catch (e) {
		postMessage({ id: data.id, error: (e as Error).message });
	}
};
