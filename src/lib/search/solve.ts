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
	AGENT,
	BIDIRECTIONAL,
	CLOSES_AT,
	MOVES as MOST_MOVES,
	LIMIT,
	MUD,
	NATIVE,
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

const n = (k: number) => k.toLocaleString('en-US', { maximumFractionDigits: 2 });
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
	if (NATIVE.has(run.call)) return native(run, grid, start, goal);
	const distance = (a: number, b: number) => {
		const dx = Math.abs((a % width) - (b % width));
		const dy = Math.abs(Math.floor(a / width) - Math.floor(b / width));
		return run.diagonal ? Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy) : dx + dy;
	};
	const h = (s: number) => distance(s, goal);
	const free = (x: number, y: number) =>
		x >= 0 && x < width && y >= 0 && y < grid.rows.length && cells[y * width + x] !== '#';
	// As in the program: straight steps first, and a diagonal step does not cut a corner.
	const steps = [
		[1, 0],
		[0, 1],
		[-1, 0],
		[0, -1],
		...(run.diagonal
			? [
					[1, 1],
					[-1, 1],
					[-1, -1],
					[1, -1]
				]
			: [])
	];
	const neighbors = (s: number) => {
		const x = s % width;
		const y = Math.floor(s / width);
		return steps
			.filter(([dx, dy]) => free(x + dx, y + dy) && free(x + dx, y) && free(x, y + dy))
			.map(([dx, dy]) => (y + dy) * width + x + dx);
	};
	const step = (s: number, c: number) =>
		s % width !== c % width && Math.floor(s / width) !== Math.floor(c / width) ? Math.SQRT2 : 1;
	if (run.call === 'RealTimeDStar') return realTime(run, grid, neighbors, cost, distance);
	if (AGENT.has(run.call)) return agent(run, grid, neighbors, cost, h);

	const events: Event[] = [];
	const expand = (cell: number, backward: boolean) => {
		const found = neighbors(cell);
		events.push({ kind: 'expand', cell, backward, found });
		return found;
	};
	const both = BIDIRECTIONAL.has(run.call);
	// LazySP gets lower bounds, and the true costs from its `evaluate`.
	const enter = (s: number, c: number) => (run.call === 'lazySp' ? 1 : step(s, c) * cost(c));
	const graph = {
		type: 'implicit' as const,
		successors: (s: number) => expand(s, false).map((c) => ({ state: c, cost: enter(s, c) })),
		...(both && {
			predecessors: (s: number) => expand(s, true).map((c) => ({ state: c, cost: cost(s) }))
		})
	};
	// Built on a graph of its own, so that its searches are not among the frames' expansions.
	const landmarks = run.landmarks
		? new hs.Landmarks({
				graph: {
					type: 'implicit',
					successors: (s: number) => neighbors(s).map((c) => ({ state: c, cost: cost(c) })),
					predecessors: (s: number) => neighbors(s).map((c) => ({ state: c, cost: cost(s) }))
				},
				start,
				count: run.landmarks
			})
		: null;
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
		...(informed(run.call) && { heuristic: landmarks ? landmarks.heuristicTo(goal) : h }),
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
		goal,
		...(landmarks && { marks: landmarks.landmarks })
	};
	landmarks?.free();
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
			legend: `${grid.name}: ${width} by ${grid.rows.length} cells, ${
				run.diagonal
					? `eight neighbors each; a step costs 1, into mud ${MUD}, and √2 times as much diagonally. The heuristic is the octile distance.`
					: `four neighbors each; a step costs 1, into mud ${MUD}. The heuristic is ${
							landmarks
								? `ALT, from ${run.landmarks} landmarks`
								: `the Manhattan distance${both ? ', to the goal and back to the start' : ''}`
						}.`
			}`,
			key: [
				['open', 'seen, not expanded'],
				['closed', both ? 'expanded from the start' : 'expanded'],
				...(both ? ([['backward', 'expanded from the goal']] as [string, string][]) : []),
				['current', 'expanding'],
				['path', result.solution || !best ? 'path' : 'best path so far'],
				...(landmarks ? ([['mark', 'landmark']] as [string, string][]) : []),
				['wall', 'wall'],
				['mud', `mud, costs ${MUD}`]
			]
		},
		summary
	};
}

/**
 * A search of the package's own grid, which the page cannot watch: the path, its counts, and
 * those of A* on the same grid to compare.
 */
function native(run: SearchRun, grid: Grid, start: number, goal: number): Outcome {
	const width = grid.rows[0].length;
	const rows = grid.rows.map((r) => r.replace(/#/g, '@').replace(/[^@]/g, '.'));
	const problem = { graph: { type: 'grid' as const, rows }, start, goal };
	const call = hs[run.call] as (problem: unknown, options: unknown) => hs.PathResult<number>;
	const result = call(problem, { maxExpansions: LIMIT, ...run.options });
	const astar = hs.aStar(problem, { maxExpansions: LIMIT });
	const count = (r: { stats: hs.Stats }) => times(r.stats.expanded, 'expansion');
	const states = result.solution?.states ?? [];
	const through =
		run.call === 'jps'
			? `, through ${times(states.length - 2, 'jump point')}`
			: states.length > 2
				? `, with ${times(states.length - 2, 'turn')}`
				: ', in a straight line';
	const summary = `${
		result.solution
			? `A path of cost ${n(result.solution.cost)} after ${count(result)}${through}`
			: `No path, after ${count(result)}`
	}. A* on the same grid: ${
		astar.solution ? `cost ${n(astar.solution.cost)} after ${count(astar)}` : 'no path'
	}.`;
	const frame = (path: number[], note: string): GridFrame => ({
		open: [],
		closed: [],
		current: null,
		path,
		note
	});
	return {
		trace: {
			scene: {
				kind: 'grid',
				width,
				height: rows.length,
				walls: [...rows.join('')].flatMap((c, i) => (c === '@' ? [i] : [])),
				costs: [],
				start,
				goal
			},
			frames: [frame([], 'The start and the goal.'), frame(states, summary)],
			legend: `${grid.name}: ${width} by ${rows.length} cells, eight neighbors each, without the mud; a straight step costs 1 and a diagonal one √2.`,
			key: [
				['path', 'path'],
				['wall', 'wall']
			]
		},
		summary
	};
}

/** As many frames as a reader steps through, over all the trials of an agent. */
const MOVES = 100;

/**
 * Trials of a real-time agent, from the start with one table of estimates. A frame follows the
 * agent on its way; the cells with a learned estimate are those learned before the trial, and a
 * trial's last frame adds what it learned.
 */
function agent(
	run: SearchRun,
	grid: Grid,
	neighbors: (s: number) => number[],
	cost: (s: number) => number,
	h: (s: number) => number
): Outcome {
	const width = grid.rows[0].length;
	const cells = grid.rows.join('');
	const start = cells.indexOf('S');
	const goal = cells.indexOf('G');
	const graph = {
		type: 'implicit' as const,
		successors: (s: number) => neighbors(s).map((c) => ({ state: c, cost: cost(c) }))
	};
	const table = new hs.LearnedHeuristic<number>({ heuristic: h });
	const call = hs[run.call] as (
		problem: unknown,
		table: hs.LearnedHeuristic<number>,
		options: unknown
	) => hs.Trial<Path>;
	const trials: { path: number[]; cost: number; updates: number; learned: number[] }[] = [];
	let stopped = '';
	try {
		for (let t = 1; t <= (run.trials ?? 1); t++) {
			const r = call({ graph, start, goal }, table, { maxExpansions: LIMIT, ...run.options });
			if (!r.solution) {
				stopped = r.status === 'limitReached' ? `the limit of ${n(LIMIT)} expansions` : r.status;
				break;
			}
			const learned = table.entries().map(([c]) => c);
			trials.push({ ...r.solution, path: r.solution.states, updates: r.trial.updates, learned });
			if (r.trial.updates === 0) break;
		}
	} finally {
		table.free();
	}

	const xy = (c: number) => `(${c % width}, ${Math.floor(c / width)})`;
	const moves = trials.reduce((sum, t) => sum + t.path.length - 1, 0);
	const stride = Math.max(1, Math.ceil(moves / MOVES));
	const frames: GridFrame[] = [];
	const frame = (closed: number[], path: number[], note: string): GridFrame => ({
		open: [],
		closed,
		current: path.at(-1) ?? null,
		path,
		note
	});
	frames.push(
		frame([], [start], 'The agent at the start, with the Manhattan distance as its estimates.')
	);
	trials.forEach((t, i) => {
		const before = trials[i - 1]?.learned ?? [];
		const last = t.path.length - 1;
		for (let k = stride; k < last; k += stride)
			frames.push(
				frame(
					before,
					t.path.slice(0, k + 1),
					`Trial ${i + 1}, move ${n(k)} of ${n(last)}: ${xy(t.path[k])}.`
				)
			);
		frames.push(
			frame(
				t.learned,
				t.path,
				`Trial ${i + 1}: cost ${n(t.cost)} in ${times(last, 'move')}; ${
					t.updates ? `${times(t.updates, 'estimate')} changed` : 'nothing more to learn'
				}.`
			)
		);
	});
	const [first, final] = [trials[0], trials.at(-1)];
	const summary = !final
		? `The agent did not reach the goal: it stopped at ${stopped}.`
		: trials.length === 1
			? `One trial: cost ${n(final.cost)} in ${times(final.path.length - 1, 'move')}.`
			: `The last of ${times(trials.length, 'trial')}: cost ${n(final.cost)}, ${
					final.updates ? 'and the agent still learns' : 'with nothing more to learn'
				}. The first cost ${n(first!.cost)}.${stopped ? ` Then it stopped at ${stopped}.` : ''}`;
	return {
		trace: {
			scene: {
				kind: 'grid',
				width,
				height: grid.rows.length,
				walls: [...cells].flatMap((c, i) => (c === '#' ? [i] : [])),
				costs: [...cells].flatMap((c, i): [number, number][] => (c === '~' ? [[i, MUD]] : [])),
				start,
				goal
			},
			frames,
			legend: `${grid.name}: ${width} by ${grid.rows.length} cells, four neighbors each; a step costs 1, into mud ${MUD}. The agent starts with the Manhattan distance as its estimates.`,
			key: [
				['current', 'agent'],
				['path', 'its way in this trial'],
				['closed', 'learned estimate'],
				['wall', 'wall'],
				['mud', `mud, costs ${MUD}`]
			]
		},
		summary
	};
}

/**
 * Real-Time D*: one agent that plans with a budget before each move, on a graph whose costs
 * change; the cell `grid.closes` closes after CLOSES_AT moves. A frame is a move.
 */
function realTime(
	run: SearchRun,
	grid: Grid,
	neighbors: (s: number) => number[],
	cost: (s: number) => number,
	distance: (a: number, b: number) => number
): Outcome {
	const width = grid.rows[0].length;
	const cells = grid.rows.join('');
	const start = cells.indexOf('S');
	const goal = cells.indexOf('G');
	const closes = grid.closes[1] * width + grid.closes[0];
	const edges = [...cells].flatMap((c, s): [number, number, number][] =>
		c === '#' ? [] : neighbors(s).map((t) => [s, t, cost(t)])
	);
	const graph = { type: 'edges' as const, vertexCount: cells.length, edges, directed: true };
	const xy = (c: number) => `(${c % width}, ${Math.floor(c / width)})`;
	/** The agent's way and what it knew at each move, with this budget per move. */
	const travel = (expansions: number) => {
		const agent = new hs.RealTimeDStar({ graph, goal, start, distance });
		const moves: { at: number; status: string }[] = [];
		for (let move = 0; move < MOST_MOVES; move++) {
			if (move === CLOSES_AT) neighbors(closes).forEach((c) => agent.setCost(c, closes, Infinity));
			const status = agent.step(expansions);
			if (status === 'arrived' || status === 'waiting') break;
			moves.push({ at: agent.position, status });
		}
		return { moves, trial: agent.intoTrial() };
	};
	const { moves, trial } = travel(run.options.expansions as number);
	const unlimited = travel(LIMIT).trial;
	const frames: GridFrame[] = [];
	const frame = (k: number, note: string): GridFrame => ({
		open: [],
		closed: [],
		current: k ? moves[k - 1].at : start,
		path: [start, ...moves.slice(0, k).map((m) => m.at)],
		...(k >= CLOSES_AT && { added: [closes] }),
		note
	});
	frames.push(
		frame(0, `The agent at the start. After ${times(CLOSES_AT, 'move')}, ${xy(closes)} closes.`)
	);
	moves.forEach((m, i) =>
		frames.push(
			frame(
				i + 1,
				`Move ${n(i + 1)}: ${xy(m.at)}; ${
					m.status === 'informed'
						? 'it knows a cheapest path'
						: 'it does not know a cheapest path yet'
				}${i + 1 === CLOSES_AT ? `. Now ${xy(closes)} closes` : ''}.`
			)
		)
	);
	const partial = moves.filter((m) => m.status === 'partial').length;
	const summary = trial.solution
		? `A path of cost ${n(trial.solution.cost)} in ${times(moves.length, 'move')}, ${n(partial)} of them before it knew a cheapest path. Planning without a limit: cost ${n(unlimited.solution?.cost ?? Infinity)}.`
		: `The agent did not reach the goal (${trial.status}).`;
	frames.push({ ...frame(moves.length, summary), current: goal });
	return {
		trace: {
			scene: {
				kind: 'grid',
				width,
				height: grid.rows.length,
				walls: [...cells].flatMap((c, i) => (c === '#' ? [i] : [])),
				costs: [...cells].flatMap((c, i): [number, number][] => (c === '~' ? [[i, MUD]] : [])),
				start,
				goal,
				marks: [closes]
			},
			frames,
			legend: `${grid.name}: ${width} by ${grid.rows.length} cells, four neighbors each; a step costs 1, into mud ${MUD}. The heuristic is the Manhattan distance.`,
			key: [
				['current', 'agent'],
				['path', 'its way'],
				['mark', `closes after ${times(CLOSES_AT, 'move')}`],
				['wall', 'wall'],
				['mud', `mud, costs ${MUD}`]
			]
		},
		summary
	};
}
