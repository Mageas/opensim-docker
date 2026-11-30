<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Field from 'shared/components/Field.svelte';
	import { focusOnError } from 'shared/enhance';
	import type { AdminDeletionBlocker } from '#lib/server/avatars.js';
	import { errorText } from '#lib/error-text.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types.js';

	let { data, form }: PageProps = $props();

	const name = $derived(`${data.avatar.firstName} ${data.avatar.lastName}`);
	const blocker = $derived<AdminDeletionBlocker | null>(form?.blocker ?? data.blocker);

	const BLOCKERS: Record<AdminDeletionBlocker, () => string> = {
		account_online: () => m.delete_blocked_online(),
		account_estate_owner: () => m.delete_blocked_estate_owner(),
		account_privileged: () => m.delete_blocked_privileged(),
		own_account: () => m.delete_blocked_own(),
		card_without_stripe: () => m.delete_blocked_card(),
		currency_left: () => m.delete_blocked_currency()
	};
</script>

<svelte:head>
	<title>{m.page_title({ page: m.delete_title({ name }), grid: data.gridName })}</title>
</svelte:head>

<div class="stack-large">
	<p><a href={resolve('/users/[id=uuid]', { id: data.avatar.id })}>{m.back_to({ name })}</a></p>

	<section class="card stack change" aria-labelledby="delete-title">
		<h1 id="delete-title">{m.delete_title({ name })}</h1>
		{#if blocker}
			<p class="alert">{BLOCKERS[blocker]()}</p>
		{:else}
			<p>{m.delete_intro()}</p>
			<form class="stack" method="POST" use:enhance={focusOnError} novalidate>
				<Field
					name="confirmation"
					label={m.delete_confirm_label({ name })}
					error={errorText(form?.errors?.confirmation)}
					autocomplete="off"
					autocapitalize="off"
					spellcheck="false"
					required
				/>
				<button class="button danger" type="submit">{m.delete_submit()}</button>
			</form>
		{/if}
	</section>
</div>

<style>
	.change {
		max-width: 36rem;
	}
</style>
