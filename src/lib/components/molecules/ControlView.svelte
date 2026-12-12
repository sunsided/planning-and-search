<script lang="ts">
	import type { ControlFrame, ControlScene } from '#lib/traces/types.js';

	/** One step of a robot that a controller steers. Decorative to assistive tech; the player
	 * describes each frame in text. */
	let { scene, frame }: { scene: ControlScene; frame: ControlFrame } = $props();

	const line = (points: [number, number][]) =>
		points.map(([x, y]) => `${x},${scene.size - y}`).join(' ');
	const at = $derived(scene.path[frame.step]);
	const from = $derived(line([at, ...frame.plan]));
</script>

<svg class="control" viewBox="0 0 {scene.size} {scene.size}" aria-hidden="true">
	<rect class="ground" width={scene.size} height={scene.size} />
	{#each scene.obstacles as [x, y, r], i (i)}
		<circle class="wall" cx={x} cy={scene.size - y} {r} />
	{/each}
	<circle class="goal" cx={scene.goal[0]} cy={scene.size - scene.goal[1]} r={scene.radius} />
	{#each frame.samples as sample, i (i)}
		<polyline class="sample" points={line([at, ...sample])} />
	{/each}
	<polyline class="driven" points={line(scene.path.slice(0, frame.step + 1))} />
	<polyline class="plan" points={from} />
	<circle class="robot" cx={at[0]} cy={scene.size - at[1]} r={scene.radius} />
</svg>

<style>
	/* Strokes are screen pixels from the tokens, whatever the drawing's scale. */
	* {
		vector-effect: non-scaling-stroke;
	}
	.control {
		display: block;
		inline-size: 100%;
		block-size: auto;
		max-block-size: 28rem;
	}
	.ground {
		fill: var(--viz-ground);
	}
	.wall {
		fill: var(--viz-wall);
	}
	.goal {
		fill: none;
		stroke: var(--viz-endpoint);
		stroke-width: var(--viz-stroke);
		stroke-dasharray: 4 3;
	}
	polyline {
		fill: none;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.sample {
		stroke: var(--viz-tree);
		stroke-width: var(--viz-stroke-thin);
	}
	.driven {
		stroke: var(--viz-path);
		stroke-width: var(--viz-stroke-bold);
	}
	.plan {
		stroke: var(--viz-current);
		stroke-width: var(--viz-stroke);
		stroke-dasharray: 5 3;
	}
	.robot {
		fill: var(--viz-ground);
		stroke: var(--viz-endpoint);
		stroke-width: var(--viz-stroke-bold);
	}
</style>
