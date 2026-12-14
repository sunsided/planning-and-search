// Runs a search of the crate, compiled to WebAssembly. The build uses this for the run a page
// opens with, and worker.ts for the reader's own runs. Nothing else may import it.
//
// The package asks the rules of the game, or the model, for every position it looks at. Here
// they are wrapped, so that each position carries the moves that led to it: the frames show
// the package's own order, not a second implementation.

import * as lib from '@sunsided/game-tree-search';
import type { TreeFrame, TreeScene, Trace } from '../traces/types.ts';
import { codeOf, type GameRun, type Setting, type Side } from './games.ts';

export interface Outcome {
	trace: Trace;
	summary: string;
}

// The sources are untyped JavaScript, so their positions and moves are too.
type Any = any;

interface Node {
	/** The moves from the root, as one string. */
	id: string;
	parent: Node | null;
	move: unknown;
	/** The place of the move among the moves of the parent. */
	rank: number;
	side: Side;
	position: Any;
	value?: number;
}
type Event = { type: 'play' | 'moves' | 'value'; node: Node };

/** The most frames of a run; a longer one shows every second or third position. */
const FRAMES = 120;

const n = (x: number) => x.toLocaleString('en-US');
const times = (k: number, one: string, many = `${one}s`) => `${n(k)} ${k === 1 ? one : many}`;
const num = (x: number) => String(Number(x.toFixed(2))).replace('-', '−');
const capital = (s: string) => s[0].toUpperCase() + s.slice(1);

/** The nodes from the root to this one, both included. */
const lineOf = (node: Node): Node[] => (node.parent ? [...lineOf(node.parent), node] : [node]);

/** The rules or the model of a setting, with every call recorded. */
function record(setting: Setting) {
	const raw: Any = new Function(
		`${setting.source}
return { start, game: typeof game === 'undefined' ? null : game, model: typeof model === 'undefined' ? null : model };`
	)();
	const events: Event[] = [];
	const nodes = new Map<string, Node>();
	const log = (type: Event['type'], node: Node) => events.push({ type, node });

	function child(parent: Node, move: unknown, rank: number, side: Side, position: Any): Node {
		const id = `${parent.id}/${move}`;
		let node = nodes.get(id);
		if (!node) nodes.set(id, (node = { id, parent, move, rank, side, position }));
		return node;
	}
	const rules = raw.game;
	const sideOf = (p: Any): Side =>
		rules.outcomes?.(p).length ? 'chance' : (rules.sideToMove(p) as Side);
	const step = (from: Node, move: unknown) => {
		const position = rules.play(from.position, move);
		return child(from, move, rules.moves(from.position).indexOf(move), sideOf(position), position);
	};
	const root: Node = {
		id: '',
		parent: null,
		move: null,
		rank: 0,
		side: rules ? sideOf(raw.start) : 'max',
		position: raw.start
	};
	nodes.set('', root);

	const game = rules && {
		sideToMove: (at: Node) => rules.sideToMove(at.position),
		moves: (at: Node) => {
			log('moves', at);
			return rules.moves(at.position);
		},
		play: (at: Node, move: unknown) => {
			const next = step(at, move);
			log('play', next);
			return next;
		},
		evaluate: (at: Node) => {
			log('value', at);
			return (at.value = rules.evaluate(at.position));
		},
		...(rules.noisyMoves && { noisyMoves: (at: Node) => rules.noisyMoves(at.position) }),
		...(rules.outcomes && { outcomes: (at: Node) => rules.outcomes(at.position) }),
		...(rules.key && { key: (at: Node) => rules.key(at.position) }),
		...(rules.reward && { reward: rules.reward }),
		...(rules.prior && { prior: (at: Node, move: unknown) => rules.prior(at.position, move) })
	};

	const m = raw.model;
	const reach = (from: Node, move: number, side: Side, position: Any) => {
		const next = child(from, move, move, side, position);
		log('play', next);
		return next;
	};
	const model = m && {
		...m,
		represent: (at: Node) => ({ ...m.represent(at.position), state: at }),
		...(m.dynamics && {
			dynamics: (from: Node, action: number) => {
				const t = m.dynamics(from.position, action);
				return { ...t, state: reach(from, action, t.toPlay ?? 'max', t.state) };
			}
		}),
		...(m.afterstate && {
			afterstate: (from: Node, action: number) => {
				const t = m.afterstate(from.position, action);
				return { ...t, afterstate: reach(from, action, 'chance', t.afterstate) };
			},
			chance: (from: Node, outcome: number) => {
				const t = m.chance(from.position, outcome);
				return { ...t, state: reach(from, outcome, t.toPlay ?? 'max', t.state) };
			}
		})
	};
	if (m) root.position = m.represent(raw.start).state;

	/** Every position the rules allow, to a depth and through noisy moves past it. */
	function expand(from: Node, depth: number) {
		const moves =
			depth > 0 ? rules.moves(from.position) : (rules.noisyMoves?.(from.position) ?? []);
		for (const move of moves) expand(step(from, move), depth - 1);
	}
	return { root, nodes, events, game, model, expand };
}

/** The places of the nodes: leaves side by side, and each parent over the middle of its children. */
function layout(nodes: Node[]): { scene: TreeScene; index: Map<Node, number> } {
	const children = new Map<Node, Node[]>();
	for (const node of nodes)
		if (node.parent) children.set(node.parent, [...(children.get(node.parent) ?? []), node]);
	const index = new Map<Node, number>();
	const placed: TreeScene['nodes'] = [];
	let leaves = 0;
	let depth = 0;
	const place = (node: Node, y: number): number => {
		const i = placed.length;
		index.set(node, i);
		placed.push({
			x: 0,
			y,
			parent: node.parent ? index.get(node.parent)! : -1,
			side: node.side,
			...(node.value !== undefined && { value: num(node.value) })
		});
		depth = Math.max(depth, y);
		const xs = (children.get(node) ?? [])
			.sort((a, b) => a.rank - b.rank)
			.map((c) => place(c, y + 1));
		return (placed[i].x = xs.length ? (xs[0] + xs.at(-1)!) / 2 : leaves++);
	};
	place(nodes[0], 0);
	return { scene: { kind: 'tree', nodes: placed, leaves, depth }, index };
}

export function solve(run: GameRun, setting: Setting, seed: number): Outcome {
	const recorded = record(setting);
	const { root, events, game, model } = recorded;
	const { result, move } = new Function(
		...run.imports,
		'game',
		'model',
		'start',
		`${codeOf(run, seed)}
return { result, move: typeof move === 'undefined' ? undefined : move };`
	)(...run.imports.map((name) => (lib as Any)[name]), game, model, root);

	const say = (node: Node) => setting.say(node.parent!.side, node.move);
	const words = (node: Node) =>
		node.parent ? capital(lineOf(node).slice(1).map(say).join(', ')) : 'The start';
	const choice = (m: unknown) => setting.say(root.side, m);
	const context = { run, setting, recorded, events, result, say, words, choice };
	return run.shows === 'visits' ? visits(context) : simulations({ ...context, move });
}

interface Context {
	run: GameRun;
	setting: Setting;
	recorded: ReturnType<typeof record>;
	events: Event[];
	result: Any;
	say: (node: Node) => string;
	words: (node: Node) => string;
	/** A move at the root in words. */
	choice: (move: unknown) => string;
}

/** The key to the shapes that the drawing has. */
function sides(scene: TreeScene, { players: [max, min] = ['Max', 'Min'] }: Setting) {
	const key: [Side, string][] = [
		['max', `${max} moves`],
		['min', `${min} moves`],
		['chance', 'chance']
	];
	return key.filter(([side]) => scene.nodes.some((x) => x.side === side));
}

/** The nodes along the best line, as far as the drawing has them. */
function best(root: Node, nodes: Map<string, Node>, moves: unknown[]): Node[] {
	const line = [root];
	for (const move of moves) {
		const next = nodes.get(`${line.at(-1)!.id}/${move}`);
		if (!next) break;
		line.push(next);
	}
	return line;
}

/** A search to a fixed depth: the whole tree, and one position after the other. */
function visits({ run, setting, recorded, events, result, words, choice }: Context): Outcome {
	const { root, nodes } = recorded;
	recorded.expand(root, run.depth ?? 10);

	// A position that gets no value and none of whose moves are played: the table knew it. One
	// that the search enters again without playing it is searched twice, as in PVS.
	const seen: { node: Node; pass: number; mark: 'v' | 't'; valued: boolean }[] = [];
	let pass = 0;
	let asked = false; // whether the last position has been asked for its moves
	for (const { type, node } of events) {
		const last = seen.at(-1);
		if (type === 'play') {
			if (last && last.node === node.parent) last.mark = 'v';
			seen.push({ node, pass, mark: 't', valued: false });
			asked = false;
		} else if (last?.node === node && !(asked && type === 'moves')) {
			if (type === 'value') Object.assign(last, { mark: 'v', valued: true });
			else asked = true;
		} else if (type === 'moves') {
			seen.push({
				node,
				pass: node === root ? ++pass : pass,
				mark: node === root ? 'v' : 't',
				valued: false
			});
			asked = true;
		}
	}

	const { scene, index } = layout([...nodes.values()]);
	const marks = new Array<string>(scene.nodes.length).fill('.');
	const frames: TreeFrame[] = [];
	const stride = Math.ceil(seen.length / FRAMES);
	seen.forEach(({ node, pass: p, mark, valued }, k) => {
		if (node === root) marks.fill('.');
		marks[index.get(node)!] = mark;
		if (k % stride && node !== root && k < seen.length - 1) return;
		const end =
			mark === 't' ? '. The table knows it.' : valued ? `. Score ${num(node.value!)}.` : '.';
		frames.push({
			marks: marks.join(''),
			labels: [],
			current: index.get(node)!,
			path: lineOf(node).map((x) => index.get(x)!),
			note: `${pass > 1 ? `Pass ${p} · ` : ''}Position ${n(k + 1)}: ${words(node)}${end}`
		});
	});

	const { stats, score } = result;
	const relation = { exact: '', lower: '≥', upper: '≤', approximate: '≈' } as Record<
		string,
		string
	>;
	const summary = `Best: ${choice(result.best)}, score ${num(score)}. ${times(
		seen.length,
		'position'
	)} visited, the whole tree has ${n(nodes.size)}${
		stats.tableHits ? `; the table answered ${times(stats.tableHits, 'time')}` : ''
	}${stats.researches ? `; ${times(stats.researches, 'position')} searched twice` : ''}${
		pass > 1 ? `; ${n(pass)} passes` : ''
	}.`;
	frames.push({
		marks: marks.join(''),
		labels: [
			[index.get(root)!, num(score)],
			...result.rootMoves.map((m: Any): [number, string] => [
				index.get(nodes.get(`/${m.move}`)!)!,
				relation[m.bound] + num(m.score)
			])
		],
		current: null,
		path: best(
			root,
			nodes,
			result.pv.map((m: Any) => m.move)
		).map((x) => index.get(x)!),
		note: summary
	});

	return {
		trace: {
			scene,
			frames,
			legend:
				'The tree of the game, the start at the top. The last step shows the best line and the scores of the first moves; ≤ and ≥ mark a bound.',
			key: [
				...sides(scene, setting),
				['unseen', 'not visited'],
				...(stats.tableHits ? [['rewired', 'answered by the table'] as [string, string]] : []),
				['plan', 'line being searched']
			]
		},
		summary
	};
}

/** A Monte Carlo tree search: the tree it grows, one simulation after the other. */
function simulations(c: Context & { move: unknown }): Outcome {
	const { recorded, events, result, words, choice, move } = c;
	const { root, nodes } = recorded;

	// With a game, a simulation plays its way down from the root. With a model, it makes one
	// call, for the state it adds.
	const runs: { line: Node[]; added: Node | null; end: Node | null; from: number }[] = [];
	const tree = new Set([root]);
	const valuedAt = new Map<Node, number>();
	events.forEach(({ type, node }, at) => {
		if (type === 'play' && (recorded.model || node.parent === root))
			runs.push({ line: [root], added: null, end: null, from: at });
		const current = runs.at(-1);
		if (!current) return;
		if (type === 'value') {
			if (!valuedAt.has(node)) valuedAt.set(node, at);
			if (lineOf(node).includes(current.line.at(-1)!)) current.end = node;
		}
		// Past the position it adds, a simulation only plays random moves.
		if (type !== 'play' || current.added) return;
		current.line = lineOf(node);
		if (!tree.has(node)) {
			tree.add(node);
			current.added = node;
		}
	});

	const { scene, index } = layout([...tree]);
	for (const x of scene.nodes) delete x.value;
	const counts = new Array<number>(scene.nodes.length).fill(0);
	const marks = new Array<string>(scene.nodes.length).fill('.');
	const label = (): [number, string][] =>
		counts.flatMap((k, i): [number, string][] => (k ? [[i, String(k)]] : []));
	const batched = c.run.imports.includes('Mcts') && /searchBatched/.test(c.run.code);
	const frames = runs.map(({ line, added, end }, k): TreeFrame => {
		for (const node of line) {
			counts[index.get(node)!]++;
			marks[index.get(node)!] = 'v';
		}
		const until = runs[k + 1]?.from ?? Infinity;
		if (batched)
			for (const node of tree)
				if (node !== root && counts[index.get(node)!])
					// A position that nobody has valued by the next simulation waits for its batch.
					marks[index.get(node)!] = (valuedAt.get(node) ?? Infinity) < until ? 'v' : 'w';
		const last = line.at(-1)!;
		const waits = marks[index.get(last)!] === 'w';
		const playout = end && end !== last ? ` Random moves from there score ${num(end.value!)}.` : '';
		const value = end === last && !waits ? ` Score ${num(end.value!)}.` : '';
		return {
			marks: marks.join(''),
			labels: label(),
			current: index.get(last)!,
			path: line.map((x) => index.get(x)!),
			note: `Simulation ${k + 1}${added ? '' : ', nothing new'}: ${words(last)}.${
				waits ? ' It waits for its value.' : playout || value
			}`
		};
	});

	const share = (k: number) => `${Math.round(100 * k)} %`;
	const shares = result.root.map(
		(m: Any, i: number) => `${choice(m.move)}: ${share(result.policy[i])}`
	);
	const summary = `Best: ${choice(result.best)}, after ${times(
		result.stats.simulations,
		'simulation'
	)}. Value ${num(result.value)}. ${
		move === undefined ? '' : `Drawn to play: ${choice(move)}. `
	}${result.improved ? 'Improved policy' : 'Shares of the visits'}: ${shares.join('; ')}.`;
	frames.push({
		marks: marks.join(''),
		labels: label(),
		current: null,
		path: best(root, nodes, result.pv)
			.filter((x) => index.has(x))
			.map((x) => index.get(x)!),
		note: summary
	});

	return {
		trace: {
			scene,
			frames,
			legend:
				'The tree that the simulations grow, the start at the top, with the number of simulations through each position. The last step shows the most visited line.',
			key: [
				...sides(scene, c.setting),
				...(batched ? [['waiting', 'waits for its value'] as [string, string]] : []),
				['plan', 'line of the simulation']
			]
		},
		summary
	};
}
