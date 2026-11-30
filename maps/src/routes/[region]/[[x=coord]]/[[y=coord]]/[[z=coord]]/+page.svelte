<script lang="ts">
	import { resolve } from '$app/paths';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import type { RegionStats } from '#lib/server/simulator.js';
	import { CELL } from 'shared/grid';
	import type { PageProps } from './$types.js';

	let { data }: PageProps = $props();

	const REFRESH_MS = 10_000;

	// Statistics refresh only with JavaScript; without it the panel says nothing about refreshing.
	let live = $state(false);
	type Figures = { avatars: number; stats: RegionStats | null };
	let fresh = $state<Figures | null>(null);
	const avatars = $derived(fresh?.avatars ?? data.region.avatars);
	const stats = $derived(fresh ? fresh.stats : data.stats);

	$effect(() => {
		const url = resolve('/api/stats/[region]', { region: encodeURIComponent(data.region.name) });
		live = true;
		fresh = null;
		const controller = new AbortController();
		async function refresh() {
			try {
				const response = await fetch(url, { signal: controller.signal });
				if (response.ok) fresh = (await response.json()) as Figures;
			} catch {
				// Keep the last figures until the next try.
			}
		}
		const timer = setInterval(() => {
			if (document.visibilityState === 'visible') void refresh();
		}, REFRESH_MS);
		return () => {
			controller.abort();
			clearInterval(timer);
		};
	});

	/** The tile under the pin, as the place's picture. */
	const tile = $derived(
		`${data.region.x + Math.floor(data.place.x / CELL)}-${data.region.y + Math.floor(data.place.y / CELL)}`
	);

	const decimal = new Intl.NumberFormat(getLocale(), { maximumFractionDigits: 2 });
	const whole = new Intl.NumberFormat(getLocale(), { maximumFractionDigits: 0 });
</script>

<svelte:head>
	<title>{m.page_title({ page: data.region.name, grid: data.grid.name })}</title>
</svelte:head>

<section class="location" aria-labelledby="region-name">
	<p class="eyebrow">{m.location_title()}</p>
	<div class="place">
		<img
			src={resolve('/api/tiles/[tile]', { tile: `${tile}.jpg` })}
			alt=""
			width="96"
			height="96"
		/>
		<div class="heading">
			<h1 id="region-name">{data.region.name}</h1>
			<p class="status" class:online={avatars > 0}>{m.avatars({ count: avatars })}</p>
		</div>
	</div>
	<p><a class="button full" href={data.viewerLink} rel="external">{m.teleport()}</a></p>
	<p class="muted small">{m.teleport_hint({ grid: data.grid.name })}</p>

	<dl>
		<div>
			<dt>{m.location_coordinates()}</dt>
			<dd>{m.location_coordinates_value(data.place)}</dd>
		</div>
		<div>
			<dt>{m.location_grid()}</dt>
			<dd>{m.location_grid_value({ x: data.region.x, y: data.region.y })}</dd>
		</div>
		<div>
			<dt>{m.location_size()}</dt>
			<dd>
				{m.location_size_value({
					width: data.region.width * CELL,
					height: data.region.height * CELL
				})}
			</dd>
		</div>
		{#if stats}
			<div>
				<dt>{m.stat_sim_fps()}</dt>
				<dd>{whole.format(stats.simFps)}</dd>
			</div>
			<div>
				<dt>{m.stat_dilation()}</dt>
				<dd>{decimal.format(stats.timeDilation)}</dd>
			</div>
			<div>
				<dt>{m.stat_objects()}</dt>
				<dd>{whole.format(stats.objects)}</dd>
			</div>
		{/if}
	</dl>
	{#if !stats}
		<p class="muted small">{m.stats_unavailable()}</p>
	{:else if live}
		<p class="muted small">{m.stats_refresh()}</p>
	{/if}
</section>

<style>
	.location {
		display: grid;
		gap: var(--space-3);
	}

	.place {
		display: flex;
		gap: var(--space-3);
		align-items: center;
	}

	img {
		flex: none;
		width: 6rem;
		height: 6rem;
		border-radius: var(--radius-small);
		background: #1d475f;
		object-fit: cover;
	}

	.heading {
		display: grid;
		gap: var(--space-2);
		justify-items: start;
		min-width: 0;
	}

	h1 {
		font-size: var(--font-size-lead);
		overflow-wrap: anywhere;
	}

	.status {
		display: inline-flex;
		gap: var(--space-2);
		align-items: center;
		padding: 0 var(--space-2);
		border: var(--border-width) solid var(--color-border-subtle);
		border-radius: var(--radius-round);
		font-size: var(--font-size-small);
		font-weight: 600;
		color: var(--color-text-muted);
	}

	.status::before {
		content: '';
		width: var(--space-2);
		height: var(--space-2);
		border-radius: var(--radius-round);
		background: var(--color-border);
	}

	.status.online {
		border-color: var(--color-success);
		background: var(--color-success-soft);
		color: var(--color-success);
	}

	.status.online::before {
		background: var(--color-success);
	}

	dl {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-3) var(--space-4);
		padding-top: var(--space-2);
	}

	dt {
		font-size: var(--font-size-small);
		color: var(--color-text-muted);
	}

	dd {
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}
</style>
