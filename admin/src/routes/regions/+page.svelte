<script lang="ts">
	import { resolve } from '$app/paths';
	import DataTable from 'shared/components/DataTable.svelte';
	import { CELL } from 'shared/grid';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import type { PageProps } from './$types.js';

	let { data }: PageProps = $props();

	type Row = Extract<typeof data, { enabled: true }>['regions'][number];
	const number = new Intl.NumberFormat(getLocale());
</script>

<svelte:head>
	<title>{m.page_title({ page: m.regions_title(), grid: data.gridName })}</title>
</svelte:head>

{#snippet name(region: Row)}
	<a href={resolve('/regions/[name]', { name: region.name })}>{region.name}</a>
{/snippet}

{#snippet location(region: Row)}
	{region.x}, {region.y}
{/snippet}

{#snippet size(region: Row)}
	{m.region_size({
		width: number.format(region.width * CELL),
		height: number.format(region.height * CELL)
	})}
{/snippet}

{#snippet port(region: Row)}
	{region.port ?? ''}
{/snippet}

{#snippet avatars(region: Row)}
	{number.format(region.avatars)}
{/snippet}

<div class="stack-large">
	<header class="stack">
		<h1>{m.regions_title()}</h1>
		<p class="lead">{m.regions_intro()}</p>
	</header>

	{#if !data.enabled}
		<p class="alert">{m.regions_disabled()}</p>
	{:else}
		{#if data.deleted}
			<p class="notice" role="status">{m.region_notice_deleted()}</p>
		{/if}
		<p class="links">
			<a class="button" href={resolve('/regions/new')}>{m.region_create_title()}</a>
			<a class="button secondary" href={resolve('/broadcast')}>{m.broadcast_title()}</a>
		</p>
		<section class="card stack" aria-label={m.regions_title()}>
			<DataTable
				caption={m.regions_caption({ count: data.regions.length })}
				columns={[
					{ label: m.column_name(), cell: name },
					{ label: m.column_location(), cell: location },
					{ label: m.column_size(), cell: size },
					{ label: m.column_port(), cell: port },
					{ label: m.column_avatars(), cell: avatars }
				]}
				rows={data.regions}
				key={(region: Row) => region.id}
				empty={m.regions_empty()}
			/>
		</section>
	{/if}
</div>

<style>
	.links {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
	}
</style>
