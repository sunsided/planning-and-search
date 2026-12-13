// Runs a search of the crate, compiled to WebAssembly. The build uses this for the run a page
// opens with, and worker.ts for the reader's own runs. Nothing else may import it.
//
// The package calls `successors` (and `predecessors`, from the goal) once for each expansion,
// so the order of those calls is the order of the search. A frame shows the cells expanded,
// and the cells seen but not expanded yet. That is the open list of A*, but not of a search
// that forgets, such as IDA* or beam search, so the key calls them "seen".

import * as hs from '@sunsided/heuristic-search';
import type { GridFrame, GridScene, Trace } from '../traces/types.ts';
import {
	BIDIRECTIONAL,
	LIMIT,
	MUD,
	RESTARTS,
	informed,
	type Grid,
	type SearchRun
} from './grids.ts';

export interface Outcome {
	trace: Trace;
	summary: string;
}

/** About as many frames as a reader steps through; the last is always kept. */
const FRAMES = 100;
/** The searches that report each better path. */
const ANYTIME = new Set(['beamStackSearch', 'araStar', 'anaStar']);

const n = (k: number) => k.toLocaleString('en-US');
const times = (k: number, one: string, many = `${one}s`) => `${n(k)} ${k === 1 ? one : many}`;

type Path = { states: number[]; cost: number };
type Event =
	| { kind: 'expand'; cell: number; backward: boolean; found: number[] }
	| { kind: 'solution'; path: Path };

export function solve(run: SearchRun, grid: Grid): Outcome {
	const width = grid.rows[0].length;
	const cells = grid.rows.join('');
	const start = cells.indexOf('S');
	const goal = cells.indexOf('G');
	const cost = (s: number) => (cells[s] === '~' ? MUD : 1);
	const distance = (a: number, b: number) =>
		Math.abs((a % width) - (b % width)) + Math.abs(Math.floor(a / width) - Math.floor(b / width));
	const h = (s: number) => distance(s, goal);
	const neighbors = (s: number) =>
		[
			[1, 0],
			[0, 1],
			[-1, 0],
			[0, -1]
		]
			.map(([dx, dy]) => [(s % width) + dx, Math.floor(s / width) + dy])
			.filter(([x, y]) => x >= 0 && x < width && y >= 0 && y < grid.rows.length)
			.map(([x, y]) => y * width + x)
			.filter((c) => cells[c] !== '#');

	const events: Event[] = [];
	const expand = (cell: number, backward: boolean) => {
		const found = neighbors(cell);
		events.push({ kind: 'expand', cell, backward, found });
		return found;
	};
	const both = BIDIRECTIONAL.has(run.call);
	const graph = {
		type: 'implicit' as const,
		// LazySP gets lower bounds, and the true costs from its `evaluate`.
		successors: (s: number) =>
			expand(s, false).map((c) => ({ state: c, cost: run.call === 'lazySp' ? 1 : cost(c) })),
		...(both && {
			predecessors: (s: number) => expand(s, true).map((c) => ({ state: c, cost: cost(s) }))
		})
	};
	const functions = Object.fromEntries(
		Object.entries(run.functions ?? {}).map(([k, text]) => [
			k,
			new Function('h', 'cost', `return ${text};`)(h, cost)
		])
	);
	const onSolution = (path: Path) => events.push({ kind: 'solution', path });
	const problem = {
		graph,
		start,
		goal,
		...(informed(run.call) && { heuristic: h }),
		...(both && informed(run.call) && { backwardHeuristic: (s: number) => distance(s, start) })
	};
	const call = hs[run.call] as (problem: unknown, options: unknown) => unknown;
	const result = call(problem, {
		maxExpansions: LIMIT,
		...run.options,
		...functions,
		...(ANYTIME.has(run.call) && { onSolution })
	}) as { status?: string; complete?: boolean; solution?: Path; stats: hs.Stats };

	const scene: GridScene = {
		kind: 'grid',
		width,
		height: grid.rows.length,
		walls: [...cells].flatMap((c, i) => (c === '#' ? [i] : [])),
		costs: [...cells].flatMap((c, i): [number, number][] => (c === '~' ? [[i, MUD]] : [])),
		start,
		goal
	};
	const expansions = events.filter((e) => e.kind === 'expand').length;
	const stride = Math.ceil(expansions / FRAMES);
	const frames: GridFrame[] = [];
	// What the search knows now. A search that starts again from the start (IDA*, IDDFS,
	// LazySP planning again) starts with nothing, and the frames say so.
	let closed = new Set<number>();
	let backward = new Set<number>();
	let seen = new Set<number>([start, ...(both ? [goal] : [])]);
	let best: Path | null = null;
	let rounds = 1;
	const everExpanded = new Set<number>();
	let count = 0;
	const xy = (c: number) => `(${c % width}, ${Math.floor(c / width)})`;
	const snap = (current: number | null, note: string) =>
		frames.push({
			open: [...seen].filter((c) => !closed.has(c) && !backward.has(c)),
			closed: [...closed],
			...(both && { backward: [...backward] }),
			current,
			path: best?.states ?? [],
			note
		});

	snap(
		null,
		both ? 'The start and the goal are the only cells seen.' : 'The start is the only cell seen.'
	);
	for (const e of events) {
		if (e.kind === 'solution') {
			best = e.path;
			continue;
		}
		if (count > 0 && e.cell === start && RESTARTS.has(run.call)) {
			rounds++;
			closed = new Set();
			seen = new Set([start]);
		}
		count++;
		everExpanded.add(e.cell);
		(e.backward ? backward : closed).add(e.cell);
		e.found.forEach((c) => seen.add(c));
		if (count % stride === 0 && count < expansions)
			snap(
				e.cell,
				`Expansion ${n(count)} of ${n(expansions)}: ${xy(e.cell)}${e.backward ? ', from the goal' : ''}${
					rounds > 1 ? `; round ${rounds}, from the start again` : ''
				}${best ? `; best path so far costs ${n(best.cost)}` : ''}.`
			);
	}
	if (result.solution) best = result.solution;
	const cellsNote =
		expansions > everExpanded.size
			? `${times(expansions, 'expansion')} of ${times(everExpanded.size, 'cell')}`
			: times(expansions, 'expansion');
	const ending = result.solution
		? `A path of cost ${n(result.solution.cost)} after ${cellsNote}`
		: ({
				unsolvable: `No path, after ${cellsNote}`,
				cutoff: `No path within the bounds of the search, after ${cellsNote}`,
				limitReached: `Stopped at the limit of ${n(LIMIT)} expansions, without a path`
			}[result.status ?? (result.complete ? 'unsolvable' : 'limitReached')] ??
			`No path, after ${cellsNote}`);
	const summary = `${ending}${rounds > 1 ? `, in ${times(rounds, 'round')} from the start` : ''}.`;
	snap(null, summary);
	return {
		trace: {
			scene,
			frames,
			legend: `${grid.name}: ${width} by ${grid.rows.length} cells, four neighbors each; a step costs 1, into mud ${MUD}. The heuristic is the Manhattan distance${both ? ', to the goal and back to the start' : ''}.`,
			key: [
				['open', 'seen, not expanded'],
				['closed', both ? 'expanded from the start' : 'expanded'],
				...(both ? ([['backward', 'expanded from the goal']] as [string, string][]) : []),
				['current', 'expanding'],
				['path', result.solution || !best ? 'path' : 'best path so far'],
				['wall', 'wall'],
				['mud', `mud, costs ${MUD}`]
			]
		},
		summary
	};
}
