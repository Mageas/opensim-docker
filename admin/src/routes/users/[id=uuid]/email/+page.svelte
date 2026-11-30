<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Field from 'shared/components/Field.svelte';
	import { EMAIL_MAX_LENGTH } from '#lib/rules.js';
	import { focusOnError } from 'shared/enhance';
	import { errorText } from '#lib/error-text.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types.js';

	let { data, form }: PageProps = $props();

	const name = $derived(`${data.avatar.firstName} ${data.avatar.lastName}`);
</script>

<svelte:head>
	<title>{m.page_title({ page: m.email_title({ name }), grid: data.gridName })}</title>
</svelte:head>

<div class="stack-large">
	<p><a href={resolve('/users/[id=uuid]', { id: data.avatar.id })}>{m.back_to({ name })}</a></p>

	<section class="card stack change" aria-labelledby="email-title">
		<h1 id="email-title">{m.email_title({ name })}</h1>
		<form class="stack" method="POST" use:enhance={focusOnError} novalidate>
			<Field
				name="email"
				type="email"
				label={m.label_email()}
				hint={m.hint_email()}
				error={errorText(form?.errors?.email)}
				defaultValue={form?.values?.email ?? data.avatar.email}
				maxlength={EMAIL_MAX_LENGTH}
				autocomplete="off"
				spellcheck="false"
			/>
			<button class="button" type="submit">{m.email_submit()}</button>
		</form>
	</section>
</div>

<style>
	.change {
		max-width: 36rem;
	}
</style>
