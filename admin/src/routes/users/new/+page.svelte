<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Field from 'shared/components/Field.svelte';
	import { NAME_MAX_LENGTH, NAME_MIN_LENGTH, PASSWORD_MIN_LENGTH } from 'shared/account-rules';
	import { focusOnError } from 'shared/enhance';
	import { errorText } from '#lib/error-text.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types.js';

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>{m.page_title({ page: m.create_title(), grid: data.gridName })}</title>
</svelte:head>

<div class="stack-large">
	<p><a href={resolve('/users')}>{m.avatar_back()}</a></p>

	<section class="card stack change" aria-labelledby="create-title">
		<h1 id="create-title">{m.create_title()}</h1>
		<p class="muted">{m.create_intro()}</p>
		<form class="stack" method="POST" use:enhance={focusOnError} novalidate>
			<Field
				name="avatarName"
				label={m.field_avatar_name()}
				hint={m.hint_avatar_name_new({ min: NAME_MIN_LENGTH, max: NAME_MAX_LENGTH })}
				error={errorText(form?.errors?.avatarName)}
				defaultValue={form?.values?.avatarName}
				autocomplete="off"
				autocapitalize="words"
				spellcheck="false"
				required
			/>
			<Field
				name="password"
				type="password"
				label={m.field_password()}
				hint={m.hint_password_new({ min: PASSWORD_MIN_LENGTH })}
				error={errorText(form?.errors?.password)}
				autocomplete="new-password"
				minlength={PASSWORD_MIN_LENGTH}
				required
			/>
			<Field
				name="passwordConfirm"
				type="password"
				label={m.field_password_confirm()}
				error={errorText(form?.errors?.passwordConfirm)}
				autocomplete="new-password"
				required
			/>
			<button class="button" type="submit">{m.create_submit()}</button>
		</form>
	</section>
</div>

<style>
	.change {
		max-width: 36rem;
	}
</style>
