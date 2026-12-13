<script lang="ts">
	import type { ArchiveFrame, ArchiveScene } from '#lib/traces/types.js';

	/** The map of MAP-Elites at one point of a run: the darker a cell, the cheaper its best.
	 * Decorative to assistive tech; the player describes each frame in text. */
	let { scene, frame }: { scene: ArchiveScene; frame: ArchiveFrame } = $props();

	const SIZE = 100;
	const cell = $derived(SIZE / scene.bins);
</script>

<svg class="archive" viewBox="0 0 {SIZE} {SIZE}" aria-hidden="true">
	<rect class="ground" width={SIZE} height={SIZE} />
	{#each frame.levels as level, c (c)}
		{#if level !== '0'}
			<rect
				class="cost"
				x={Math.floor(c / scene.bins) * cell}
				y={(scene.bins - 1 - (c % scene.bins)) * cell}
				width={cell}
				height={cell}
				fill-opacity={(0.55 * Number(level)) / 8}
			/>
		{/if}
	{/each}
</svg>

<style>
	/* Strokes are screen pixels from the tokens, whatever the drawing's scale. */
	* {
		vector-effect: non-scaling-stroke;
	}
	.archive {
		display: block;
		inline-size: 100%;
		block-size: auto;
		max-block-size: 28rem;
	}
	.ground {
		fill: var(--viz-ground);
		stroke: var(--color-line);
		stroke-width: var(--viz-stroke-thin);
	}
	.cost {
		fill: var(--viz-cost);
		/* No seams between the cells. */
		shape-rendering: crispEdges;
	}
</style>
