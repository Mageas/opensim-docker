<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Field from 'shared/components/Field.svelte';
	import FormAlert from 'shared/components/FormAlert.svelte';
	import { focusOnError } from 'shared/enhance';
	import { errorText } from '#lib/error-text.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types.js';
	import type { RegionDeletionBlocker } from './+page.server.js';

	let { data, form }: PageProps = $props();

	const blocker = $derived<RegionDeletionBlocker | null>(form?.blocker ?? data.blocker);

	const BLOCKERS: Record<RegionDeletionBlocker, () => string> = {
		occupied: () => m.region_delete_occupied(),
		last: () => m.region_delete_last(),
		stopped: () => m.region_delete_stopped()
	};
</script>

<svelte:head>
	<title
		>{m.page_title({
			page: m.region_delete_title({ name: data.region.name }),
			grid: data.gridName
		})}</title
	>
</svelte:head>

<div class="stack-large">
	<p>
		<a href={resolve('/regions/[name]', { name: data.region.name })}>
			{m.back_to({ name: data.region.name })}
		</a>
	</p>

	<section class="card stack change" aria-labelledby="delete-title">
		<h1 id="delete-title">{m.region_delete_title({ name: data.region.name })}</h1>
		{#if blocker}
			<p class="alert">{BLOCKERS[blocker]()}</p>
		{:else}
			<p>{m.region_delete_intro()}</p>
			<p>
				<a href={resolve('/regions/[name]', { name: data.region.name })}>
					{m.region_delete_backup()}
				</a>
			</p>
			<form class="stack" method="POST" use:enhance={focusOnError} novalidate>
				<FormAlert message={errorText(form?.error)} />
				<Field
					name="confirmation"
					label={m.delete_confirm_label({ name: data.region.name })}
					error={errorText(form?.errors?.confirmation)}
					autocomplete="off"
					autocapitalize="off"
					spellcheck="false"
					required
				/>
				<button class="button danger" type="submit">{m.region_delete_submit()}</button>
			</form>
		{/if}
	</section>
</div>

<style>
	.change {
		max-width: 36rem;
	}
</style>
