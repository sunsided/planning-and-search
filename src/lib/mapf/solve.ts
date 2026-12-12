// Runs a solver of the crate, compiled to WebAssembly. The build uses this for the plan a page
// opens with, and worker.ts for the reader's own runs. Nothing else may import it: the module
// is about 590 kB compressed.

import * as mapf from '@sunsided/mapf-search';
import type { Trace } from '../traces/types.ts';
import { parseMap, traceOf, type Instance } from './map.ts';
import type { Run } from './runs.ts';

export interface Outcome {
	/** The plan; null if the solver returned none. */
	trace: Trace | null;
	summary: string;
}

const n = (x: number) => x.toLocaleString('en-US');

export function solve({ solver, options }: Run, text: string): Outcome {
	const { scene, instance } = parseMap(text);
	const call = mapf[solver as keyof typeof mapf] as unknown as (
		instance: Instance,
		options: Run['options']
	) => mapf.Result;
	const { status, solution, stats } = call(instance, options);
	const after = `${n(stats.expanded)} expansion${stats.expanded === 1 ? '' : 's'}`;
	if (!solution) {
		const summary = {
			unsolvable: `Proved that no plan exists, after ${after}.`,
			limitReached: `Stopped without a plan at the limit, after ${after}.`,
			exhausted: `Gave up without a plan after ${after}. That does not prove that none exists.`
		}[status as 'unsolvable' | 'limitReached' | 'exhausted'];
		return { trace: null, summary };
	}
	const found = status === 'feasible' ? 'Best plan at the limit' : 'Plan found';
	return {
		trace: traceOf(scene, solution.paths),
		summary: `${found}: sum of costs ${n(solution.sumOfCosts)}, makespan ${n(solution.makespan)}, after ${after}.`
	};
}
