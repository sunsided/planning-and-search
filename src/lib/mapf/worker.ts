// Runs a solver off the page's thread. A solver blocks until it returns, so the page stops a
// run by terminating this worker.

import type { Run } from './runs.ts';
import { solve } from './solve.ts';

onmessage = ({ data }: MessageEvent<{ run: Run; map: string }>) =>
	postMessage(solve(data.run, data.map));
