<script lang="ts">
	import { enhance } from '$app/forms';
	import Field from 'shared/components/Field.svelte';
	import FormAlert from 'shared/components/FormAlert.svelte';
	import { focusOnError } from 'shared/enhance';
	import { errorText } from '#lib/error-text.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types.js';

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>{m.page_title({ page: m.login_title(), grid: data.gridName })}</title>
</svelte:head>

<section class="card stack login" aria-labelledby="login-title">
	<h1 id="login-title">{m.login_title()}</h1>
	<p class="muted">{m.login_intro()}</p>
	<form class="stack" method="POST" use:enhance={focusOnError} novalidate>
		<FormAlert message={errorText(form?.error)} />
		<Field
			name="avatarName"
			label={m.field_avatar_name()}
			hint={m.hint_avatar_name_login()}
			error={errorText(form?.errors?.avatarName)}
			defaultValue={form?.values?.avatarName}
			autocomplete="username"
			autocapitalize="words"
			spellcheck="false"
			required
		/>
		<Field
			name="password"
			type="password"
			label={m.field_password()}
			error={errorText(form?.errors?.password)}
			autocomplete="current-password"
			required
		/>
		<button class="button full" type="submit">{m.login_submit()}</button>
	</form>
</section>

<style>
	.login {
		max-width: var(--width-column);
		margin-inline: auto;
	}
</style>
