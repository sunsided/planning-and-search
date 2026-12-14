<script lang="ts">
	import type { TreeFrame, TreeScene } from '#lib/traces/types.js';

	/** A game tree and how far a search has come in it. Decorative to assistive tech; the
	 * player describes each frame in text. */
	let { scene, frame }: { scene: TreeScene; frame: TreeFrame } = $props();

	/** Drawing units: between two leaves, between two levels, and half the size of a node. */
	const COLUMN = 30;
	const ROW = 58;
	const R = 8;
	/** A tree with few leaves is not drawn larger than one with this many. */
	const COLUMNS = 14;

	const SHAPES = {
		max: `M0 ${-R}L${R} ${R * 0.8}L${-R} ${R * 0.8}Z`,
		min: `M0 ${R}L${R} ${-R * 0.8}L${-R} ${-R * 0.8}Z`,
		chance: `M${-R} 0A${R} ${R} 0 1 1 ${R} 0A${R} ${R} 0 1 1 ${-R} 0Z`
	};
	const columns = $derived(Math.max(COLUMNS, scene.leaves));
	const width = $derived(columns * COLUMN);
	const height = $derived(scene.depth * ROW + 52);
	const at = $derived(
		scene.nodes.map((n): [number, number] => [
			(n.x + 0.5 + (columns - scene.leaves) / 2) * COLUMN,
			n.y * ROW + 18
		])
	);
	const path = $derived(new Set(frame.path));
	const labels = $derived(new Map(frame.labels));
	const MARKS: Record<string, string> = { '.': 'unseen', v: 'visited', t: 'table', w: 'waiting' };
	const text = (i: number) =>
		labels.get(i) ?? (frame.marks[i] === 'v' ? scene.nodes[i].value : undefined);
</script>

<svg class="game" viewBox="0 0 {width} {height}" aria-hidden="true">
	<rect class="ground" {width} {height} />
	{#each scene.nodes as n, i (i)}
		{#if n.parent >= 0}
			<line
				class="edge"
				class:unseen={frame.marks[i] === '.'}
				class:line={path.has(i) && path.has(n.parent)}
				x1={at[n.parent][0]}
				y1={at[n.parent][1]}
				x2={at[i][0]}
				y2={at[i][1]}
			/>
		{/if}
	{/each}
	{#each scene.nodes as n, i (i)}
		<g class="{n.side} {MARKS[frame.marks[i]]}" transform="translate({at[i].join(' ')})">
			{#if frame.current === i}<circle class="current" r={R + 5} />{/if}
			<path class="node" d={SHAPES[n.side]} />
			{#if text(i) !== undefined}<text y={R + 14}>{text(i)}</text>{/if}
		</g>
	{/each}
</svg>

<style>
	/* Strokes are screen pixels from the tokens, whatever the drawing's scale. */
	* {
		vector-effect: non-scaling-stroke;
	}
	.game {
		display: block;
		inline-size: 100%;
		block-size: auto;
		max-block-size: 30rem;
	}
	.ground {
		fill: var(--viz-ground);
	}
	.edge {
		stroke: var(--viz-tree);
		stroke-width: var(--viz-stroke-thin);
	}
	.edge.unseen,
	.unseen .node {
		opacity: 0.35;
	}
	.edge.line {
		stroke: var(--viz-current);
		stroke-width: var(--viz-stroke-bold);
		opacity: 1;
	}
	.node {
		fill: var(--side);
		stroke: var(--side);
		stroke-width: var(--viz-stroke-thin);
	}
	.max {
		--side: var(--viz-agent-1);
	}
	.min {
		--side: var(--viz-agent-2);
	}
	.chance {
		--side: var(--viz-agent-3);
	}
	.unseen .node {
		fill: var(--viz-ground);
		stroke: var(--viz-tree);
	}
	.table .node {
		fill: var(--viz-rewired);
		stroke: var(--viz-rewired);
	}
	.waiting .node {
		fill: var(--viz-ground);
		stroke: var(--viz-rewired);
		stroke-width: var(--viz-stroke);
	}
	.current {
		fill: none;
		stroke: var(--viz-current);
		stroke-width: var(--viz-stroke);
	}
	/* The outline keeps the text readable where an edge runs through it. */
	text {
		fill: var(--color-text-strong);
		stroke: var(--viz-ground);
		stroke-width: 4px;
		paint-order: stroke;
		font-family: var(--font-mono);
		font-size: 12px;
		text-anchor: middle;
	}
</style>
