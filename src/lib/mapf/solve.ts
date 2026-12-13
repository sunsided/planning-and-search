// Runs a solver of the crate, compiled to WebAssembly. The build uses this for the plan a page
// opens with, and worker.ts for the reader's own runs. Nothing else may import it: the module
// is about 590 kB compressed.

import * as mapf from '@sunsided/mapf-search';
import type { Trace } from '../traces/types.ts';
import { parseMap, traceOf, type Instance } from './map.ts';
import { risk, talk, type Run } from './runs.ts';

export interface Outcome {
	/** The plan; null if the solver returned none. */
	trace: Trace | null;
	summary: string;
}

/** What a solver returned, as paths in the order of the map's agents. */
interface Found {
	status: mapf.Result['status'];
	paths?: number[][];
	/** Missing for space-time A*, which reports no counters. */
	stats?: mapf.Stats;
	/** What else the run says, after the costs. */
	more?: string;
}

const n = (x: number) => x.toLocaleString('en-US');
const times = (k: number, one: string, many = `${one}s`) => `${n(k)} ${k === 1 ? one : many}`;

function search({ solver, shape, options }: Run, instance: Instance): Found {
	const own = instance.agents.map((a) => a.start !== a.goal);
	switch (shape) {
		case 'alone': {
			const free = new mapf.ConstraintSet();
			try {
				const paths = instance.agents.map((a) => mapf.spaceTimeAstar(instance.graph, a, free));
				if (paths.some((p) => !p)) return { status: 'unsolvable' };
				const crashes = mapf.conflicts(paths as number[][]).length;
				return {
					status: 'solved',
					paths: paths as number[][],
					more: crashes ? `the paths collide ${times(crashes, 'time')}` : 'no paths collide'
				};
			} finally {
				free.free();
			}
		}
		case 'tasks': {
			const pool = instance.agents.filter((_, i) => own[i]).map((a) => a.goal);
			const agents = instance.agents.map((a, i) => ({
				start: a.start,
				goals: own[i] ? pool : [a.start]
			}));
			const r = mapf.cbsTa({ graph: instance.graph, agents }, options);
			return { status: r.status, paths: r.solution?.paths, stats: r.stats };
		}
		case 'unassigned': {
			const r = mapf.focbs(
				{
					graph: instance.graph,
					assigned: instance.agents.filter((_, i) => own[i]),
					unassigned: instance.agents.filter((_, i) => !own[i]).map((a) => a.start)
				},
				options
			);
			if (!r.solution) return { status: r.status, stats: r.stats };
			const assigned = [...r.solution.assigned.paths];
			const unassigned = [...r.solution.unassigned];
			return {
				status: r.status,
				paths: own.map((o) => (o ? assigned.shift()! : unassigned.shift()!)),
				stats: r.stats,
				more: unassigned.length
					? `the agents without a goal move ${times(r.solution.unassignedMoves, 'time')}`
					: undefined
			};
		}
		case 'pareto': {
			const r = mapf.moCbs(instance, risk(instance.graph.rows), options);
			const status = r.status === 'complete' ? 'solved' : r.front.length ? 'feasible' : r.status;
			const front = r.front.map((p) => p.cost.join('/')).join(', ');
			return {
				status,
				paths: r.front.at(-1)?.paths,
				stats: r.stats,
				more: `${times(r.front.length, 'plan')} that no other beats in both time and risk (${front}); shown, the one with the least risk`
			};
		}
		case 'rendezvous': {
			const r = mapf.rendezvous(instance, {
				comm: talk(instance.graph.rows),
				interval: Number(options.interval),
				maxExpansions: Number(options.maxExpansions)
			});
			return { status: r.status, paths: r.solution?.paths, stats: r.stats };
		}
		case 'turns': {
			const r = mapf.pibtTurns(instance, {
				headings: instance.agents.map(() => 0),
				...options
			});
			const turns = (r.headings ?? []).flatMap((h) => h.slice(1).filter((d, t) => d !== h[t]));
			return {
				status: r.status,
				paths: r.solution?.paths,
				stats: r.stats,
				more: r.headings ? `the agents turn ${times(turns.length, 'time')}` : undefined
			};
		}
		default: {
			const call = mapf[solver as keyof typeof mapf] as unknown as (
				instance: Instance,
				options: Run['options']
			) => mapf.Result;
			const r = call(instance, options);
			return { status: r.status, paths: r.solution?.paths, stats: r.stats };
		}
	}
}

export function solve(run: Run, text: string): Outcome {
	const { scene, instance } = parseMap(text);
	const { status, paths, stats, more } = search(run, instance);
	const after = stats ? `, after ${times(stats.expanded, 'expansion')}` : '';
	if (!paths) {
		const summary = {
			unsolvable: `Proved that no plan exists${after}.`,
			limitReached: `Stopped without a plan at the limit${after}.`,
			exhausted: `Gave up without a plan${after}. That does not prove that none exists.`
		}[status as 'unsolvable' | 'limitReached' | 'exhausted'];
		return { trace: null, summary };
	}
	// Where the solver chose the goals, or an agent had none, its goal is where it ends.
	if (run.shape === 'tasks' || run.shape === 'unassigned')
		scene.agents.forEach((a, i) => (a.goal = paths[i].at(-1)!));
	const found =
		run.shape === 'alone'
			? 'Each agent on its own'
			: status === 'feasible'
				? 'Best plan at the limit'
				: 'Plan found';
	const costs = `sum of costs ${n(mapf.sumOfCosts(paths))}, makespan ${n(mapf.makespan(paths))}`;
	return {
		trace: traceOf(scene, paths),
		summary: `${found}: ${costs}${after}${more ? `; ${more}` : ''}.`
	};
}
