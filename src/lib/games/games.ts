// Which search of the npm package @sunsided/game-tree-search an algorithm page runs, and the
// games it runs on. Both are JavaScript source: the page runs the same text it shows, so a
// program can be copied as it is. Plain code, without the package: the page imports it.

export type Side = 'max' | 'min' | 'chance';

export interface Setting {
	name: string;
	/** Declares `start` and `game`, or `model` for the searches over a learned model. */
	source: string;
	/** A move in words, as one that `side` makes. */
	say: (side: Side, move: unknown) => string;
	/** The names of the sides `max` and `min`. Default: Max and Min. */
	players?: [string, string];
}

const players = (max: string, min: string) => (side: Side) => (side === 'max' ? max : min);
const maxMin = players('Max', 'Min');

const nim = (stones: number): Setting => ({
	name: `Nim, ${stones} stones`,
	source: `// Nim: take one or two stones. Who cannot move has lost.
const start = { stones: ${stones}, side: 'max' };
const game = {
	sideToMove: ({ side }) => side,
	moves: ({ stones }) => [1, 2].filter((take) => take <= stones),
	play: ({ stones, side }, take) => ({
		stones: stones - take,
		side: side === 'max' ? 'min' : 'max'
	}),
	evaluate: ({ stones, side }) => (stones > 0 ? 0 : side === 'max' ? -1 : 1),
	key: ({ stones, side }) => side + stones,
	reward: (score) => (score + 1) / 2,
	// A crude guess instead of a network: rather two stones than one.
	prior: (position, take) => take
};`,
	say: (side, take) => `${maxMin(side)} takes ${take}`
});

const mark = players('X', 'O');

/** Games with rules, searched to their end. */
export const GAMES: Setting[] = [
	{
		name: 'Numbers',
		source: `// A made-up game: each move picks a branch, and the number at its end is the score.
const start = {
	node: [
		[[4, 1], [4, 6], [9, 6]],
		[[7, 6], [7, 5], [7, 0]],
		[[7, 3], [5, 8], [5, 2]]
	],
	path: []
};
const game = {
	sideToMove: ({ path }) => (path.length % 2 ? 'min' : 'max'),
	moves: ({ node }) => (Array.isArray(node) ? [...node.keys()] : []),
	play: ({ node, path }, i) => ({ node: node[i], path: [...path, i] }),
	// Before the end, a guess: the mean of the numbers below.
	evaluate: ({ node }) => {
		const below = [node].flat(3);
		return below.reduce((sum, x) => sum + x, 0) / below.length;
	},
	key: ({ path }) => path.join(),
	reward: (score) => score / 10,
	// A crude guess instead of a network: the earlier branches are better.
	prior: (position, i) => 1 / (i + 1)
};`,
		say: (side, i) => `${maxMin(side)} picks branch ${(i as number) + 1}`
	},
	nim(5),
	{
		name: 'Tic-tac-toe',
		source: `// The end of a game of tic-tac-toe. X, to move, is the side 'max'.
const start = { board: '.X.O..XOO', side: 'max' };
const LINES = ['012', '345', '678', '036', '147', '258', '048', '246'];
const won = (board, mark) => LINES.some((line) => [...line].every((i) => board[i] === mark));
const game = {
	sideToMove: ({ side }) => side,
	moves: ({ board }) =>
		won(board, 'X') || won(board, 'O')
			? []
			: [...board].flatMap((mark, i) => (mark === '.' ? [i] : [])),
	play: ({ board, side }, i) => ({
		board: board.slice(0, i) + (side === 'max' ? 'X' : 'O') + board.slice(i + 1),
		side: side === 'max' ? 'min' : 'max'
	}),
	evaluate: ({ board }) => (won(board, 'X') ? 1 : won(board, 'O') ? -1 : 0),
	key: ({ board }) => board,
	reward: (score) => (score + 1) / 2,
	// A crude guess instead of a network: the center, then corners, then edges.
	prior: (position, i) => (i === 4 ? 4 : i % 2 ? 1 : 2)
};`,
		players: ['X', 'O'],
		say: (side, i) => `${mark(side)} takes cell ${(i as number) + 1}`
	}
];

const exchange = (name: string, target: number, max: number[], min: number[]): Setting => ({
	name,
	source: `// Captures on one square, in pawns: a knight counts 3, a rook 5, a queen 9.
const start = {
	balance: 0,
	target: ${target}, // the piece of 'min' on the square
	attackers: { max: [${max.join(', ')}], min: [${min.join(', ')}] }, // the cheapest first
	owner: 'min',
	side: 'max'
};
const captures = ({ attackers, owner, side }) =>
	owner !== side && attackers[side].length ? ['capture'] : [];
const game = {
	sideToMove: ({ side }) => side,
	moves: (position) => [...captures(position), 'wait'],
	play: ({ balance, target, attackers, owner, side }, move) => {
		const other = side === 'max' ? 'min' : 'max';
		if (move === 'wait') return { balance, target, attackers, owner, side: other };
		const [piece, ...rest] = attackers[side];
		return {
			balance: balance + (side === 'max' ? target : -target),
			target: piece,
			attackers: { ...attackers, [side]: rest },
			owner: side,
			side: other
		};
	},
	evaluate: ({ balance }) => balance,
	noisyMoves: captures
};`,
	say: (side, move) => `${maxMin(side)} ${move === 'wait' ? 'waits' : 'captures'}`
});

/** Exchanges that a search of one move cannot see through. */
export const EXCHANGES: Setting[] = [
	exchange('Rook takes a guarded pawn', 1, [5], [1]),
	exchange('Knight takes a guarded rook', 5, [3], [1]),
	exchange('Two against one', 3, [1, 5], [3])
];

const RACES = [
	[3, 2],
	[4, 3],
	[6, 3]
] as const;
const raceName = (goal: number, turns: number) => `${goal} steps in ${turns} turns`;

/** A race against the clock, where a move may toss a coin. */
export const CHANCES: Setting[] = RACES.map(([goal, turns]) => ({
	name: raceName(goal, turns),
	source: `// Go ${goal} steps in ${turns} turns. A careful turn is 1 step. A bold one tosses a coin: 3 steps or none.
const goal = ${goal};
const start = { at: 0, turns: ${turns}, tossing: false };
const game = {
	sideToMove: () => 'max',
	moves: ({ at, turns, tossing }) =>
		tossing ? [0, 3] : turns > 0 && at < goal ? ['careful', 'bold'] : [],
	play: ({ at, turns }, move) =>
		move === 'bold'
			? { at, turns, tossing: true }
			: { at: at + (move === 'careful' ? 1 : move), turns: turns - 1, tossing: false },
	outcomes: ({ tossing }) => (tossing ? [[0, 0.5], [3, 0.5]] : []),
	// The score is the chance to arrive in time.
	evaluate: ({ at }) => (at >= goal ? 1 : 0)
};`,
	say: (side, move) => (side === 'chance' ? `the coin gives ${move} steps` : `a ${move} turn`)
}));

/** Nim as a model predicts it. */
export const MODELS: Setting[] = [4, 5, 7].map((stones) => ({
	name: `Nim, ${stones} stones`,
	source: `// A model of Nim, written by hand where MuZero would train a network. Action 0 takes one
// stone, action 1 two. Taking the last stone wins, taking more than there are loses.
const start = ${stones};
const model = {
	actions: 2,
	represent: (stones) => ({ state: { stones, side: 'max' }, toPlay: 'max', value: 0 }),
	dynamics: ({ stones, side }, action) => {
		const left = stones - (action + 1);
		const toPlay = side === 'max' ? 'min' : 'max';
		const win = side === 'max' ? 1 : -1;
		return {
			state: { stones: Math.max(0, left), side: toPlay },
			toPlay,
			reward: stones === 0 || left > 0 ? 0 : left === 0 ? win : -win,
			discount: left > 0 ? 1 : 0, // nothing counts after the end
			value: 0 // this model has no idea who is ahead
		};
	}
};`,
	say: (side, action) => `${maxMin(side)} takes ${(action as number) + 1}`
}));

/** The race, as a model with chance outcomes predicts it. */
export const CHANCE_MODELS: Setting[] = RACES.map(([goal, turns]) => ({
	name: raceName(goal, turns),
	source: `// A model of a race, written by hand where Stochastic MuZero would train a network: go
// ${goal} steps in ${turns} turns. Action 0 is careful, 1 step. Action 1 is bold: a coin gives 3 steps or none.
const goal = ${goal};
const start = { at: 0, turns: ${turns} };
const model = {
	actions: 2,
	outcomes: 2,
	represent: (state) => ({ state, value: 0 }),
	afterstate: (state, action) => ({
		afterstate: { ...state, bold: action === 1 },
		probabilities: action === 1 ? [0.5, 0.5] : [1, 0],
		value: 0
	}),
	chance: ({ at, turns, bold }, outcome) => {
		const running = turns > 0 && at < goal;
		const state = { at: at + (bold ? 3 * outcome : 1), turns: turns - 1 };
		const arrived = running && state.at >= goal;
		return {
			state,
			reward: arrived ? 1 : 0,
			discount: running && !arrived && state.turns > 0 ? 1 : 0, // nothing counts after the end
			value: 0
		};
	}
};`,
	say: (side, move) =>
		side === 'chance' ? `outcome ${move}` : move === 0 ? 'a careful turn' : 'a bold turn'
}));

/** The games a run can name. */
const SETTINGS = {
	games: GAMES,
	exchanges: EXCHANGES,
	chances: CHANCES,
	models: MODELS,
	chanceModels: CHANCE_MODELS
};

/** Plain data: the build sends it to the page. */
export interface GameRun {
	/**
	 * What the pictures show: the whole tree, with the positions the search visits, or the tree
	 * that the simulations grow.
	 */
	shows: 'visits' | 'simulations';
	/** The games to choose from. */
	settings: keyof typeof SETTINGS;
	/** What the program imports from the package. */
	imports: string[];
	/**
	 * The search, after the source of the setting: it declares `result`, and may a `move`.
	 * `SEED` stands for the seed.
	 */
	code: string;
	/** Whether the run draws random numbers, so that the reader can pick a seed. */
	seeded?: boolean;
	/** How far the whole tree goes, in moves, where the game does not end by itself. */
	depth?: number;
	/** What to look for; inline rich text. */
	hint: string;
	/** The name of the setting the page opens with. Default: the first. */
	opens?: string;
}

const plain = (name: string, hint: string): GameRun => ({
	shows: 'visits',
	settings: 'games',
	imports: [name],
	code: `const result = ${name}(game, start, 10);`,
	hint
});

/** Simulations of a Monte Carlo tree search: as many as a reader can step through. */
export const SIMULATIONS = 40;

const EVALUATOR = `{
		evaluate: (position) => game.reward(game.evaluate(position)),
		priors: (position, moves) => moves.map((move) => game.prior(position, move))
	}`;

export const RUNS: Record<string, GameRun> = {
	minimax: plain(
		'minimax',
		'Minimax visits every position, one line after the other. An upward triangle is a position where Max moves and takes the highest score below it; at a downward one, Min takes the lowest.'
	),
	negamax: plain(
		'negamax',
		'Negamax visits the same positions as minimax, in the same order, and returns the same score. Only the code differs: one rule for both sides, with the score negated where the side to move changes.'
	),
	'alpha-beta-pruning': plain(
		'alphaBeta',
		'Positions that stay pale are never visited: the search already knew that they cannot change the decision. The score is the one that minimax finds.'
	),
	'principal-variation-search': plain(
		'pvs',
		'After the first move of a position, the search only asks whether another move is better at all, which is cheaper to answer. Where the answer is yes, it visits the same positions again for the exact score.'
	),
	'mtd-f': {
		shows: 'visits',
		settings: 'games',
		imports: ['Searcher'],
		code: `const searcher = new Searcher(game, { algorithm: 'mtdf', table: { capacity: 1024 } });
const result = searcher.search(start, 10);
searcher.free();`,
		hint: 'Each pass starts again from the root and asks only whether the score is above or below a guess, until the bounds meet. A transposition table answers the positions that an earlier pass has settled.'
	},
	'iterative-deepening-alpha-beta': {
		...plain(
			'deepen',
			'Alpha-beta to depth 1, then 2, and so on: each iteration starts again from the root and tries the best line of the one before first. Before the end of the game, positions count what the evaluation guesses.'
		)
	},
	'transposition-table': {
		shows: 'visits',
		settings: 'games',
		imports: ['Searcher'],
		code: `const searcher = new Searcher(game, { table: { capacity: 1024 } });
const result = searcher.search(start, 10);
searcher.free();`,
		hint: 'In Nim, taking 1 and then 2 stones leaves the same position as 2 and then 1. The second time the search reaches it, the table answers, and nothing below is visited. In *Numbers*, no two lines meet, so the table has nothing to answer.',
		opens: 'Nim, 5 stones'
	},
	'quiescence-search': {
		shows: 'visits',
		settings: 'exchanges',
		imports: ['alphaBeta'],
		code: `// One move deep, and then captures only.
const result = alphaBeta(game, start, 1);`,
		depth: 1,
		hint: 'The search is one move deep. Stopped there, taking the guarded pawn wins a pawn. But captures go on past that depth, so the search sees the rook fall and waits instead.'
	},
	expectimax: {
		shows: 'visits',
		settings: 'chances',
		imports: ['expectimax'],
		code: 'const result = expectimax(game, start, 10);',
		hint: 'A circle is a coin toss: it counts the average of what follows, where a triangle takes the best. The score is the chance to arrive in time if every turn is chosen well.'
	},
	'monte-carlo-tree-search': {
		shows: 'simulations',
		settings: 'games',
		imports: ['Mcts'],
		code: `const mcts = new Mcts(game, { seed: SEED });
const result = mcts.search(start, { maxSimulations: ${SIMULATIONS} });
mcts.free();`,
		seeded: true,
		hint: 'Each simulation walks down the tree, adds at most one position and plays random moves from there to the end. The numbers count the simulations through a position: good moves get more of them.',
		opens: 'Tic-tac-toe'
	},
	puct: {
		shows: 'simulations',
		settings: 'games',
		imports: ['Mcts'],
		code: `const mcts = new Mcts(game, {
	selection: { type: 'puct' },
	evaluator: ${EVALUATOR}
});
const result = mcts.search(start, { maxSimulations: ${SIMULATIONS} });
mcts.free();`,
		hint: 'The priors, here from a simple rule instead of a network, decide which moves are tried first and how often. A move with a low prior may wait a long time for its first visit.',
		opens: 'Tic-tac-toe'
	},
	'batched-mcts-virtual-loss': {
		shows: 'simulations',
		settings: 'games',
		imports: ['Mcts'],
		code: `const mcts = new Mcts(game);
const result = mcts.searchBatched(start, {
	maxSimulations: ${SIMULATIONS},
	batch: 4,
	// A network would value all of them in one call.
	evaluateBatch: (leaves) => ({
		values: leaves.map(({ position }) => game.reward(game.evaluate(position)))
	})
});
mcts.free();`,
		hint: 'Up to four new positions wait for their values and are then valued in one call. Until then, each counts as a loss for the side that chose it, so the simulations of one batch spread over different moves.',
		opens: 'Tic-tac-toe'
	},
	'gumbel-mcts': {
		shows: 'simulations',
		settings: 'games',
		imports: ['Mcts'],
		code: `const mcts = new Mcts(game, {
	seed: SEED,
	evaluator: ${EVALUATOR}
});
const result = mcts.searchGumbel(start, { simulations: ${SIMULATIONS} });
mcts.free();`,
		seeded: true,
		hint: 'The moves at the root get equal shares of simulations, and after each round only the better half goes on. Random noise on the priors decides which move comes first, so another seed may spread the simulations differently.',
		opens: 'Tic-tac-toe'
	},
	'alphazero-self-play': {
		shows: 'simulations',
		settings: 'games',
		imports: ['Mcts', 'SplitMix64'],
		code: `const mcts = new Mcts(game, {
	seed: SEED,
	selection: { type: 'puct' },
	rootNoise: { alpha: 0.3, fraction: 0.25 },
	evaluator: ${EVALUATOR}
});
const result = mcts.search(start, { maxSimulations: ${SIMULATIONS} });
// The move to play, drawn by the visits: temperature 1.
const random = new SplitMix64(SEED);
const move = mcts.sample(1, random);
random.free();
mcts.free();`,
		seeded: true,
		hint: 'One move of self-play. Noise on the priors of the root makes the search try other moves with every seed. The shares of the visits are what a network would learn from, and the move to play is drawn by them, so it need not be the most visited one.',
		opens: 'Tic-tac-toe'
	},
	'muzero-search': {
		shows: 'simulations',
		settings: 'models',
		imports: ['ModelMcts'],
		code: `const mcts = new ModelMcts(model, { valueBounds: [-1, 1] });
const result = mcts.search(start, { maxSimulations: ${SIMULATIONS} });
mcts.free();`,
		hint: 'The search never sees the rules: each simulation asks the model once what an action leads to, and adds that state. The model does not know that a game has ended, so the search may go on below the end, where nothing counts any more.'
	},
	'stochastic-muzero-search': {
		shows: 'simulations',
		settings: 'chanceModels',
		imports: ['AfterstateMcts'],
		code: `const mcts = new AfterstateMcts(model, { valueBounds: [0, 1] });
const result = mcts.search(start, { maxSimulations: ${SIMULATIONS} });
mcts.free();`,
		hint: 'An action leads to a circle, where chance decides. There the search does not toss a coin: it takes the outcome that lags most behind its probability, so both sides of the coin get the same number of visits.'
	}
};

/** The games of a run, in the order the page offers them. */
export const settingsOf = (run: GameRun): Setting[] => SETTINGS[run.settings];
/** The setting a page opens with. */
export const opening = (run: GameRun) =>
	settingsOf(run).find((s) => s.name === run.opens) ?? settingsOf(run)[0];
/** The search of a run with the seed filled in. */
export const codeOf = (run: GameRun, seed: number) => run.code.replaceAll('SEED', String(seed));

/** The program of a run, to copy. */
export const program = (run: GameRun, setting: Setting, seed: number) =>
	`// npm install @sunsided/game-tree-search
import { ${run.imports.join(', ')} } from '@sunsided/game-tree-search';

${setting.source}

${codeOf(run, seed)}
console.log(${/^const move\b/m.test(run.code) ? 'result, move' : 'result'});`;
