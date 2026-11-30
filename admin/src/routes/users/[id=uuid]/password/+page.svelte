<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Field from 'shared/components/Field.svelte';
	import { PASSWORD_MIN_LENGTH } from 'shared/account-rules';
	import { focusOnError } from 'shared/enhance';
	import { errorText } from '#lib/error-text.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types.js';

	let { data, form }: PageProps = $props();

	const name = $derived(`${data.avatar.firstName} ${data.avatar.lastName}`);
</script>

<svelte:head>
	<title>{m.page_title({ page: m.password_title({ name }), grid: data.gridName })}</title>
</svelte:head>

<div class="stack-large">
	<p><a href={resolve('/users/[id=uuid]', { id: data.avatar.id })}>{m.back_to({ name })}</a></p>

	<section class="card stack change" aria-labelledby="password-title">
		<h1 id="password-title">{m.password_title({ name })}</h1>
		<p class="muted">{m.password_intro()}</p>
		<form class="stack" method="POST" use:enhance={focusOnError} novalidate>
			<Field
				name="password"
				type="password"
				label={m.field_password_new()}
				hint={m.hint_password_new({ min: PASSWORD_MIN_LENGTH })}
				error={errorText(form?.errors?.password)}
				autocomplete="new-password"
				minlength={PASSWORD_MIN_LENGTH}
				required
			/>
			<Field
				name="passwordConfirm"
				type="password"
				label={m.field_password_new_confirm()}
				error={errorText(form?.errors?.passwordConfirm)}
				autocomplete="new-password"
				required
			/>
			<button class="button" type="submit">{m.password_submit()}</button>
		</form>
	</section>
</div>

<style>
	.change {
		max-width: 36rem;
	}
</style>
