<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Field from 'shared/components/Field.svelte';
	import FormAlert from 'shared/components/FormAlert.svelte';
	import { REGION_NAME_MAX_LENGTH } from '#lib/rules.js';
	import { focusOnError } from 'shared/enhance';
	import { errorText } from '#lib/error-text.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types.js';

	let { data, form }: PageProps = $props();

	const portError = $derived(errorText(form?.errors?.port));
	const estateError = $derived(errorText(form?.errors?.estate));
</script>

<svelte:head>
	<title>{m.page_title({ page: m.region_create_title(), grid: data.gridName })}</title>
</svelte:head>

<div class="stack-large">
	<p><a href={resolve('/regions')}>{m.regions_back()}</a></p>

	<section class="card stack change" aria-labelledby="create-title">
		<h1 id="create-title">{m.region_create_title()}</h1>
		{#if data.ports === null}
			<p class="alert">{m.region_create_off()}</p>
		{:else if data.host === null}
			<p class="alert">{m.region_create_no_host()}</p>
		{:else if data.ports.length === 0}
			<p class="alert">{m.region_create_no_port()}</p>
		{:else}
			<p class="muted">{m.region_create_intro()}</p>
			<form class="stack" method="POST" use:enhance={focusOnError} novalidate>
				<FormAlert message={errorText(form?.error)} />
				<Field
					name="name"
					label={m.field_region_name()}
					error={errorText(form?.errors?.name)}
					defaultValue={form?.values?.name}
					maxlength={REGION_NAME_MAX_LENGTH}
					autocomplete="off"
					required
				/>
				<fieldset class="stack" aria-describedby="location-hint">
					<legend>{m.column_location()}</legend>
					<p class="hint" id="location-hint">{m.hint_location()}</p>
					<div class="pair">
						<Field
							name="x"
							label={m.field_x()}
							error={errorText(form?.errors?.x)}
							defaultValue={form?.values?.x ?? String(data.cell.x)}
							inputmode="numeric"
							autocomplete="off"
							required
						/>
						<Field
							name="y"
							label={m.field_y()}
							error={errorText(form?.errors?.y)}
							defaultValue={form?.values?.y ?? String(data.cell.y)}
							inputmode="numeric"
							autocomplete="off"
							required
						/>
					</div>
				</fieldset>
				<label class="select">
					<span>{m.column_port()}</span>
					{#if portError}<span class="error" id="port-error">{portError}</span>{/if}
					<select
						name="port"
						aria-invalid={portError ? 'true' : undefined}
						aria-describedby={portError ? 'port-error' : undefined}
					>
						{#each data.ports as port (port)}
							<option value={port}>{port}</option>
						{/each}
					</select>
				</label>
				<label class="select">
					<span>{m.field_estate()}</span>
					{#if estateError}<span class="error" id="estate-error">{estateError}</span>{/if}
					<select
						name="estate"
						aria-invalid={estateError ? 'true' : undefined}
						aria-describedby={estateError ? 'estate-error' : undefined}
					>
						{#each data.estates as estate (estate)}
							<option value={estate}>{estate}</option>
						{/each}
					</select>
				</label>
				<button class="button" type="submit">{m.region_create_submit()}</button>
			</form>
		{/if}
	</section>
</div>

<style>
	.change {
		max-width: 36rem;
	}

	fieldset {
		margin: 0;
		padding: 0;
		border: 0;
	}

	legend {
		margin-bottom: var(--space-1);
		padding: 0;
		font-weight: 600;
	}

	.hint {
		font-size: var(--font-size-small);
		color: var(--color-text-muted);
	}

	.pair {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-4);
	}

	.select {
		display: grid;
		gap: var(--space-1);
		font-weight: 600;
	}

	.error {
		font-size: var(--font-size-small);
		color: var(--color-danger);
	}

	select {
		min-height: var(--target-size);
		padding: var(--space-2) var(--space-3);
		border: var(--border-width) solid var(--color-border);
		border-radius: var(--radius-small);
		background: var(--color-surface);
		font-weight: 400;
	}
</style>
