<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Field from 'shared/components/Field.svelte';
	import FormAlert from 'shared/components/FormAlert.svelte';
	import { MESSAGE_MAX_LENGTH } from '#lib/rules.js';
	import { focusOnError } from 'shared/enhance';
	import { errorText } from '#lib/error-text.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types.js';

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>{m.page_title({ page: m.broadcast_title(), grid: data.gridName })}</title>
</svelte:head>

<div class="stack-large">
	<p><a href={resolve('/regions')}>{m.regions_back()}</a></p>

	{#if data.sent}
		<p class="notice" role="status">{m.broadcast_notice()}</p>
	{/if}

	<section class="card stack change" aria-labelledby="broadcast-title">
		<h1 id="broadcast-title">{m.broadcast_title()}</h1>
		{#if !data.enabled}
			<p class="alert">{m.regions_disabled()}</p>
		{:else}
			<p class="muted">{m.broadcast_intro()}</p>
			<form class="stack" method="POST" use:enhance={focusOnError} novalidate>
				<FormAlert message={errorText(form?.error)} />
				<Field
					name="message"
					label={m.field_message()}
					error={errorText(form?.errors?.message)}
					maxlength={MESSAGE_MAX_LENGTH}
					autocomplete="off"
					required
				/>
				<button class="button" type="submit">{m.broadcast_submit()}</button>
			</form>
		{/if}
	</section>
</div>

<style>
	.change {
		max-width: 36rem;
	}
</style>
