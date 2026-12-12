<script lang="ts">
	import type { PopulationFrame, PopulationScene } from '#lib/traces/types.js';

	/** One generation of an optimizer over a map of the cost. Decorative to assistive tech; the
	 * player describes each frame in text. */
	let { scene, frame }: { scene: PopulationScene; frame: PopulationFrame } = $props();

	const SIZE = 100;
	const cell = $derived(SIZE / scene.side);
	const top = $derived(Math.max(1, ...scene.levels));
	const x = (v: number) => ((v - scene.lower[0]) / (scene.upper[0] - scene.lower[0])) * SIZE;
	const y = (v: number) => SIZE - ((v - scene.lower[1]) / (scene.upper[1] - scene.lower[1])) * SIZE;
</script>

<svg class="population" viewBox="0 0 {SIZE} {SIZE}" aria-hidden="true">
	<rect class="ground" width={SIZE} height={SIZE} />
	{#each scene.levels as level, k (k)}
		{#if level}
			<rect
				class="cost"
				x={(k % scene.side) * cell}
				y={Math.floor(k / scene.side) * cell}
				width={cell}
				height={cell}
				fill-opacity={(0.55 * level) / top}
			/>
		{/if}
	{/each}
	<rect
		class="optimum"
		x={x(scene.optimum[0]) - 1.6}
		y={y(scene.optimum[1]) - 1.6}
		width="3.2"
		height="3.2"
		transform="rotate(45 {x(scene.optimum[0])} {y(scene.optimum[1])})"
	/>
	{#each frame.points as [px, py], i (i)}
		<circle class="candidate" cx={x(px)} cy={y(py)} r="1.1" />
	{/each}
	<circle class="best" cx={x(frame.best[0])} cy={y(frame.best[1])} r="2.6" />
</svg>

<style>
	/* Strokes are screen pixels from the tokens, whatever the drawing's scale. */
	* {
		vector-effect: non-scaling-stroke;
	}
	.population {
		display: block;
		inline-size: 100%;
		block-size: auto;
		max-block-size: 28rem;
	}
	.ground {
		fill: var(--viz-ground);
	}
	.cost {
		fill: var(--viz-cost);
		/* No seams between the cells. */
		shape-rendering: crispEdges;
	}
	.optimum {
		fill: var(--viz-endpoint);
	}
	.candidate {
		fill: var(--viz-current);
		stroke: var(--viz-ground);
		stroke-width: var(--viz-stroke-thin);
	}
	.best {
		fill: none;
		stroke: var(--viz-endpoint);
		stroke-width: var(--viz-stroke);
	}
</style>
