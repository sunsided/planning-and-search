// The traces an algorithm page can name in its meta.json (`trace`). Each runs at build time.

import { sampling } from './plane.ts';
import type { Trace } from './types.ts';

export const TRACES: Record<string, () => Trace> = {
	'plane/rrt': () => sampling(false),
	'plane/rrt-star': () => sampling(true)
};

export type { Trace } from './types.ts';
