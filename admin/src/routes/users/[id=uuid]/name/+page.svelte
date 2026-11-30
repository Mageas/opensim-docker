<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Field from 'shared/components/Field.svelte';
	import FormAlert from 'shared/components/FormAlert.svelte';
	import { NAME_MAX_LENGTH, NAME_MIN_LENGTH } from 'shared/account-rules';
	import { focusOnError } from 'shared/enhance';
	import { errorText } from '#lib/error-text.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types.js';

	let { data, form }: PageProps = $props();

	const name = $derived(`${data.avatar.firstName} ${data.avatar.lastName}`);
</script>

<svelte:head>
	<title>{m.page_title({ page: m.rename_title({ name }), grid: data.gridName })}</title>
</svelte:head>

<div class="stack-large">
	<p><a href={resolve('/users/[id=uuid]', { id: data.avatar.id })}>{m.back_to({ name })}</a></p>

	<section class="card stack change" aria-labelledby="rename-title">
		<h1 id="rename-title">{m.rename_title({ name })}</h1>
		<p class="muted">{m.rename_intro()}</p>
		{#if data.blocker}
			<p class="alert">{errorText(data.blocker)}</p>
		{:else}
			<form class="stack" method="POST" use:enhance={focusOnError} novalidate>
				<FormAlert message={errorText(form?.error)} />
				<Field
					name="avatarName"
					label={m.field_avatar_name_new()}
					hint={m.hint_avatar_name_new({ min: NAME_MIN_LENGTH, max: NAME_MAX_LENGTH })}
					error={errorText(form?.errors?.avatarName)}
					defaultValue={form?.values?.avatarName ?? name}
					autocomplete="off"
					autocapitalize="words"
					spellcheck="false"
					required
				/>
				<button class="button" type="submit">{m.rename_submit()}</button>
			</form>
		{/if}
	</section>
</div>

<style>
	.change {
		max-width: 36rem;
	}
</style>
