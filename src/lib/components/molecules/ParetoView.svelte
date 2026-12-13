<script lang="ts">
	import type { ParetoFrame, ParetoScene } from '#lib/traces/types.js';

	/** One generation of a multi-objective algorithm, in the plane of the two costs. Decorative to
	 * assistive tech; the player describes each frame in text. */
	let { scene, frame }: { scene: ParetoScene; frame: ParetoFrame } = $props();

	const SIZE = 100;
	const x = (v: number) => ((v - scene.lower[0]) / (scene.upper[0] - scene.lower[0])) * SIZE;
	// Candidates far above the front are drawn on the top edge.
	const y = (v: number) =>
		Math.max(0, SIZE - ((v - scene.lower[1]) / (scene.upper[1] - scene.lower[1])) * SIZE);
	const line = (points: [number, number][]) => points.map(([a, b]) => `${x(a)},${y(b)}`).join(' ');
</script>

<svg class="pareto" viewBox="0 0 {SIZE} {SIZE}" aria-hidden="true">
	<rect class="ground" width={SIZE} height={SIZE} />
	{#each scene.ideal as piece, i (i)}
		<polyline class="ideal" points={line(piece)} />
	{/each}
	{#each frame.points as [a, b], i (i)}
		<circle class="candidate" cx={x(a)} cy={y(b)} r="1.1" />
	{/each}
	{#each frame.front as [a, b], i (i)}
		<circle class="compromise" cx={x(a)} cy={y(b)} r="1.3" />
	{/each}
</svg>

<style>
	/* Strokes are screen pixels from the tokens, whatever the drawing's scale. */
	* {
		vector-effect: non-scaling-stroke;
	}
	.pareto {
		display: block;
		inline-size: 100%;
		block-size: auto;
		max-block-size: 28rem;
		/* Room for the candidates on the top edge. */
		overflow: visible;
	}
	/* The edge shows where the candidates above the top are drawn. */
	.ground {
		fill: var(--viz-ground);
		stroke: var(--color-line);
		stroke-width: var(--viz-stroke-thin);
	}
	.ideal {
		fill: none;
		stroke: var(--viz-endpoint);
		stroke-width: var(--viz-stroke);
		stroke-linejoin: round;
	}
	.candidate {
		fill: var(--viz-tree);
	}
	.compromise {
		fill: var(--viz-current);
		stroke: var(--viz-ground);
		stroke-width: var(--viz-stroke-thin);
	}
</style>
