<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Field from 'shared/components/Field.svelte';
	import FormAlert from 'shared/components/FormAlert.svelte';
	import { NAME_MAX_LENGTH, NAME_MIN_LENGTH } from 'shared/account-rules';
	import { focusOnError } from 'shared/enhance';
	import { errorText } from '#lib/error-text.js';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import type { PageProps } from './$types.js';

	let { data, form }: PageProps = $props();

	// UTC on both sides, so the server and the browser render the same text.
	const dateTime = new Intl.DateTimeFormat(getLocale(), {
		year: 'numeric',
		month: 'long',
		day: 'numeric',
		hour: 'numeric',
		minute: '2-digit',
		timeZone: 'UTC',
		timeZoneName: 'short'
	});
</script>

<svelte:head>
	<title>{m.page_title({ page: m.name_title(), grid: data.grid.name })}</title>
</svelte:head>

<div class="stack form-page">
	<p><a href={resolve('/account')}>{m.back_to_account()}</a></p>
	<div class="split">
		<section class="card stack" aria-labelledby="name-title">
			<h1 id="name-title">{m.name_title()}</h1>
			{#if data.blocker}
				<p class="alert">{errorText(data.blocker)}</p>
			{:else if data.nextChangeAt}
				<p>{m.name_next_change({ date: dateTime.format(data.nextChangeAt) })}</p>
			{:else}
				<p class="muted">{m.name_intro()}</p>
				<form class="stack" method="POST" use:enhance={focusOnError} novalidate>
					<FormAlert message={errorText(form?.error)} />
					<Field
						name="avatarName"
						label={m.field_avatar_name_new()}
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
						error={errorText(form?.errors?.password)}
						autocomplete="current-password"
						required
					/>
					<button class="button full" type="submit">{m.name_submit()}</button>
				</form>
			{/if}
		</section>

		<aside class="panel stack" aria-labelledby="name-aside-title">
			<h2 id="name-aside-title">{m.name_aside_title()}</h2>
			<ul class="checklist">
				<li>{m.name_tip_login()}</li>
				<li>{m.name_tip_month()}</li>
				<li>{m.name_tip_cache()}</li>
				<li>{m.name_tip_free()}</li>
			</ul>
		</aside>
	</div>
</div>
