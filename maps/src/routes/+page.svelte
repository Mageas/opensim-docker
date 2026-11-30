<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types.js';

	let { data }: PageProps = $props();

	const avatars = $derived(data.regions.reduce((total, region) => total + region.avatars, 0));
</script>

<svelte:head>
	<title>{m.home_title({ grid: data.grid.name })}</title>
</svelte:head>

<section class="intro" aria-labelledby="home-title">
	<h1 id="home-title">{m.home_title({ grid: data.grid.name })}</h1>
	{#if data.regions.length === 0}
		<p class="muted">{m.empty()}</p>
	{:else}
		<p class="muted">{m.intro({ grid: data.grid.name })}</p>
		<p class="summary small">
			{m.regions({ count: data.regions.length })} · {m.avatars({ count: avatars })}
		</p>
	{/if}
</section>

<style>
	.intro {
		display: grid;
		gap: var(--space-2);
	}

	h1 {
		font-size: var(--font-size-lead);
	}

	.summary {
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}
</style>
