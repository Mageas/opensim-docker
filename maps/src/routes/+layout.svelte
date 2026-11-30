<script lang="ts">
	import 'shared/styles/theme.css';
	import 'shared/styles/base.css';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import RegionSearch from '#lib/components/RegionSearch.svelte';
	import SiteHeader from 'shared/components/SiteHeader.svelte';
	import ThemeSwitch from 'shared/components/ThemeSwitch.svelte';
	import WorldMap from '#lib/components/WorldMap.svelte';
	import { m } from '#lib/paraglide/messages.js';
	import { placePath, regionPath } from '#lib/paths.js';
	import { viewerLink, type MapRegion, type Place } from '#lib/world.js';
	import type { LayoutProps } from './$types.js';

	let { data, children }: LayoutProps = $props();

	// The pinned place, on a region's page; a name the search found nothing for, on the home page.
	const pageData = $derived(page.data as { place?: Place; missing?: string | null });
	const place = $derived(pageData.place ?? null);
	const missing = $derived(pageData.missing ?? null);

	// The panel folds away only with JavaScript; without, it stays open.
	let mounted = $state(false);
	let panelOpen = $state(true);
	onMount(() => (mounted = true));

	// The server sorts by name; a stable sort keeps that order between equal counts.
	const occupied = $derived(
		data.regions.filter((region) => region.avatars > 0).sort((a, b) => b.avatars - a.avatars)
	);

	const current = (region: MapRegion) =>
		place?.region.toLowerCase() === region.name.toLowerCase() ? 'page' : undefined;

	/** Picking a point replaces the address, so Back leaves the map rather than undo each click. */
	function pick(picked: Place) {
		void goto(placePath(picked), { replace: true, reset: false });
	}

	/** Closing the bubble drops the pin, back to the whole grid's page with the map where it is. */
	function clear() {
		void goto(resolve('/'), { replace: true, reset: false });
	}
</script>

<SiteHeader
	home={resolve('/')}
	name={data.grid.name}
	skipTo="panel"
	skipLabel={m.skip_link()}
	fullWidth
>
	{#if data.regions.length > 0}
		<div class="find">
			<RegionSearch
				regions={data.regions}
				{missing}
				onchoose={(region: MapRegion) => goto(regionPath(region.name))}
			/>
		</div>
	{/if}
	<div class="actions">
		{#if data.grid.portalUrl}
			<a class="nav-link" href={data.grid.portalUrl}>{m.header_portal()}</a>
		{/if}
		<ThemeSwitch
			action={resolve('/api/theme')}
			toDark={m.theme_to_dark()}
			toLight={m.theme_to_light()}
		/>
	</div>
</SiteHeader>

<main class="stage">
	{#if data.regions.length > 0}
		<WorldMap regions={data.regions} {place} {popup} onpick={pick} onclear={clear} />
	{/if}

	<section
		id="panel"
		class="panel"
		class:folded={!panelOpen}
		aria-label={m.panel_label()}
		tabindex="-1"
	>
		{#if mounted}
			<button
				class="fold"
				type="button"
				aria-expanded={panelOpen}
				aria-controls="panel-body"
				onclick={() => (panelOpen = !panelOpen)}
			>
				{panelOpen ? m.panel_hide() : m.panel_show()}
			</button>
		{/if}
		<div id="panel-body" class="body" hidden={!panelOpen}>
			{@render children()}

			{#if data.regions.length > 0}
				<section class="group" aria-labelledby="online-title">
					<h2 id="online-title">{m.online_title()}</h2>
					{#if occupied.length === 0}
						<p class="muted small">{m.nobody()}</p>
					{:else}
						<ul class="regions">
							{#each occupied as region (region.name)}
								<li>
									<a href={regionPath(region.name)} aria-current={current(region)}>
										{region.name}
									</a>
									<span class="muted small">{m.avatars({ count: region.avatars })}</span>
								</li>
							{/each}
						</ul>
					{/if}
				</section>

				<details>
					<summary>{m.all_regions({ count: data.regions.length })}</summary>
					<ul class="all">
						{#each data.regions as region (region.name)}
							<li>
								<a href={regionPath(region.name)} aria-current={current(region)}>{region.name}</a>
							</li>
						{/each}
					</ul>
				</details>
			{/if}
		</div>
	</section>
</main>

{#snippet popup(shown: Place)}
	<p class="popup-name">{shown.region}</p>
	<a class="button small" href={viewerLink(data.grid.loginUri, shown)} rel="external">
		{m.teleport()}
	</a>
	{#if data.grid.portalUrl}
		<a class="button secondary small" href={data.grid.portalUrl}>{m.create_avatar()}</a>
	{/if}
{/snippet}

<style>
	:global(.app) {
		display: flex;
		flex-direction: column;
		height: 100vh;
		height: 100dvh;
	}

	.find {
		display: flex;
		flex: 1 1 18rem;
	}

	.actions {
		display: flex;
		gap: var(--space-5);
		align-items: center;
		margin-left: auto;
	}

	/* On a phone, the search takes its own line under the name. */
	@media (max-width: 40rem) {
		.find {
			order: 1;
			flex-basis: 100%;
		}
	}

	.stage {
		position: relative;
		flex: 1;
		min-height: 0;
	}

	/* Over the map's left side, as on Second Life's maps; at the foot of the map on a phone. */
	.panel {
		position: absolute;
		top: var(--space-3);
		left: var(--space-3);
		z-index: 2;
		display: grid;
		width: min(22rem, calc(100% - 2 * var(--space-3)));
		max-height: calc(100% - 2 * var(--space-3));
		overflow: auto;
		border: var(--border-width) solid var(--color-border-subtle);
		border-radius: var(--radius-small);
		background: var(--color-surface);
		box-shadow: 0 4px 16px rgb(0 0 0 / 0.25);
	}

	.panel:focus {
		outline: none;
	}

	.panel.folded {
		width: auto;
	}

	@media (max-width: 40rem) {
		.panel {
			top: auto;
			right: var(--space-2);
			bottom: var(--space-2);
			left: var(--space-2);
			width: auto;
			max-height: 45%;
		}

		.panel.folded {
			right: auto;
		}
	}

	.fold {
		position: sticky;
		top: 0;
		z-index: 1;
		display: flex;
		gap: var(--space-2);
		align-items: center;
		min-height: var(--target-size);
		padding: var(--space-2) var(--space-4);
		border: 0;
		border-bottom: var(--border-width) solid var(--color-border-subtle);
		background: var(--color-surface);
		color: var(--color-text-muted);
		font-size: var(--font-size-small);
		font-weight: 600;
		text-align: left;
		cursor: pointer;
	}

	.folded .fold {
		border-bottom: 0;
	}

	.fold::before {
		content: '−';
		display: grid;
		place-items: center;
		width: 1.25rem;
		height: 1.25rem;
		border: 2px solid currentColor;
		border-radius: var(--radius-round);
		font-size: 0.875rem;
		line-height: 1;
	}

	.folded .fold::before {
		content: '+';
	}

	.fold:hover {
		color: var(--color-text);
	}

	.body {
		display: grid;
		gap: var(--space-6);
		padding: var(--space-4);
	}

	.body[hidden] {
		display: none;
	}

	.group {
		display: grid;
		gap: var(--space-2);
	}

	ul {
		padding: 0;
		list-style: none;
	}

	.regions {
		display: grid;
		gap: var(--space-1);
	}

	.regions li {
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--space-3);
		align-items: baseline;
		justify-content: space-between;
	}

	a[aria-current='page'] {
		font-weight: 700;
	}

	summary {
		font-weight: 600;
		cursor: pointer;
	}

	.all {
		columns: 8rem;
		column-gap: var(--space-4);
		padding-top: var(--space-3);
	}

	.all li {
		padding-block: 0.125rem;
		break-inside: avoid;
	}

	.popup-name {
		padding-right: var(--space-6);
		font-weight: 700;
		overflow-wrap: anywhere;
	}
</style>
