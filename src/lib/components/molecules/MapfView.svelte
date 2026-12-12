<script lang="ts">
	import type { MapfFrame, MapfScene } from '#lib/traces/types.js';

	/** One time step of a multi-agent plan. Decorative to assistive tech; the player describes
	 * each frame in text. */
	let { scene, frame }: { scene: MapfScene; frame: MapfFrame } = $props();

	const CELL = 10;
	const x = (i: number) => (i % scene.width) * CELL;
	const y = (i: number) => Math.floor(i / scene.width) * CELL;
</script>

<svg
	class="mapf"
	viewBox="0 0 {scene.width * CELL} {scene.height * CELL}"
	aria-hidden="true"
	preserveAspectRatio="xMidYMid meet"
>
	<rect class="ground" width={scene.width * CELL} height={scene.height * CELL} />
	{#each { length: scene.width - 1 }, i (i)}
		<path class="line" d="M{(i + 1) * CELL} 0V{scene.height * CELL}" />
	{/each}
	{#each { length: scene.height - 1 }, i (i)}
		<path class="line" d="M0 {(i + 1) * CELL}H{scene.width * CELL}" />
	{/each}
	{#each scene.walls as i (i)}
		<rect class="wall" x={x(i)} y={y(i)} width={CELL} height={CELL} />
	{/each}
	{#each scene.agents as a, k (a.name)}
		<g style:--agent="var(--viz-agent-{k + 1})" transform="translate({x(a.goal)} {y(a.goal)})">
			<rect class="goal" x="0.8" y="0.8" width={CELL - 1.6} height={CELL - 1.6} rx="1.5" />
			<text class="goal-name" x={CELL / 2} y={CELL / 2}>{a.name}</text>
		</g>
	{/each}
	{#each scene.agents as a, k (a.name)}
		<g
			class="agent"
			style:--agent="var(--viz-agent-{k + 1})"
			style:transform="translate({x(frame.at[k])}px, {y(frame.at[k])}px)"
		>
			<circle cx={CELL / 2} cy={CELL / 2} r={CELL * 0.33} />
			<text x={CELL / 2} y={CELL / 2}>{a.name}</text>
		</g>
	{/each}
</svg>

<style>
	/* Strokes are screen pixels from the tokens, whatever the drawing's scale. */
	* {
		vector-effect: non-scaling-stroke;
	}
	.mapf {
		display: block;
		inline-size: 100%;
		block-size: auto;
		max-block-size: 28rem;
	}
	.ground {
		fill: var(--viz-ground);
	}
	.line {
		stroke: var(--color-line);
		stroke-width: var(--viz-stroke-thin);
	}
	.wall {
		fill: var(--viz-wall);
	}
	.goal {
		fill: none;
		stroke: var(--agent);
		stroke-width: var(--viz-stroke);
		stroke-dasharray: 4 3;
	}
	.agent {
		transition: transform var(--dur-mid) var(--ease-out);
	}
	.agent circle {
		fill: var(--viz-ground);
		stroke: var(--agent);
		stroke-width: var(--viz-stroke-bold);
	}
	text {
		fill: var(--color-text-strong);
		font-family: var(--font-mono);
		font-size: 4px;
		font-weight: var(--weight-strong);
		text-anchor: middle;
		dominant-baseline: central;
	}
	.goal-name {
		fill: var(--color-text-muted);
	}
</style>
