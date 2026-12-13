<script lang="ts">
	import type { TourFrame, TourScene } from '#lib/traces/types.js';

	/** The best tour of a generation through the cities. Decorative to assistive tech; the player
	 * describes each frame in text. */
	let { scene, frame }: { scene: TourScene; frame: TourFrame } = $props();

	const SIZE = 100;
	const MARGIN = 5;
	const xs = $derived(scene.cities.map(([x]) => x));
	const ys = $derived(scene.cities.map(([, y]) => y));
	const lower = $derived([Math.min(...xs), Math.min(...ys)]);
	const span = $derived(Math.max(Math.max(...xs) - lower[0], Math.max(...ys) - lower[1]) || 1);
	const at = (i: number) => {
		const [x, y] = scene.cities[i];
		const scale = (SIZE - 2 * MARGIN) / span;
		return [MARGIN + (x - lower[0]) * scale, SIZE - MARGIN - (y - lower[1]) * scale];
	};
	const points = $derived(frame.order.map((i) => at(i).join(',')).join(' '));
</script>

<svg class="tour" viewBox="0 0 {SIZE} {SIZE}" aria-hidden="true">
	<rect class="ground" width={SIZE} height={SIZE} />
	<polygon class="route" {points} />
	{#each scene.cities as _, i (i)}
		<circle class="city" cx={at(i)[0]} cy={at(i)[1]} r="1.6" />
	{/each}
</svg>

<style>
	/* Strokes are screen pixels from the tokens, whatever the drawing's scale. */
	* {
		vector-effect: non-scaling-stroke;
	}
	.tour {
		display: block;
		inline-size: 100%;
		block-size: auto;
		max-block-size: 28rem;
	}
	.ground {
		fill: var(--viz-ground);
	}
	.route {
		fill: none;
		stroke: var(--viz-path);
		stroke-width: var(--viz-stroke);
		stroke-linejoin: round;
	}
	.city {
		fill: var(--viz-endpoint);
		stroke: var(--viz-ground);
		stroke-width: var(--viz-stroke-thin);
	}
</style>
