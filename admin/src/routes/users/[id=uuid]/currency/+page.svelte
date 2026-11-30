<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import DataTable from 'shared/components/DataTable.svelte';
	import Field from 'shared/components/Field.svelte';
	import FormAlert from 'shared/components/FormAlert.svelte';
	import { AMOUNT_MAX, REASON_MAX_LENGTH } from '#lib/rules.js';
	import { focusOnError } from 'shared/enhance';
	import { errorText } from '#lib/error-text.js';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import type { CurrencyMove } from '#lib/server/money.js';
	import type { PageProps } from './$types.js';

	let { data, form }: PageProps = $props();

	const name = $derived(`${data.avatar.firstName} ${data.avatar.lastName}`);
	const number = new Intl.NumberFormat(getLocale());
	const signed = new Intl.NumberFormat(getLocale(), { signDisplay: 'always' });
	// UTC on both sides, so the server and the browser render the same text.
	const dateTime = new Intl.DateTimeFormat(getLocale(), {
		dateStyle: 'medium',
		timeStyle: 'short',
		timeZone: 'UTC'
	});

	/** The form that was sent, to show its errors and keep what was typed. */
	const sent = (direction: 'add' | 'remove') => (form?.direction === direction ? form : null);

	/** TransactionType values of the DTL/NSL module that this grid's history holds. */
	const TYPES: Record<number, () => string> = {
		5001: () => m.move_gift(),
		5008: () => m.move_pay_object(),
		5009: () => m.move_object_pays(),
		5010: () => m.move_purchase()
	};
	const typeText = (type: number) => TYPES[type]?.() ?? m.move_other({ type });
</script>

<svelte:head>
	<title>{m.page_title({ page: m.currency_title({ name }), grid: data.gridName })}</title>
</svelte:head>

{#snippet moveWhen(move: CurrencyMove)}
	<time datetime={move.at.toISOString()}>{dateTime.format(move.at)}</time>
{/snippet}

{#snippet moveAmount(move: CurrencyMove)}
	{signed.format(move.amount)}
{/snippet}

{#snippet moveWith(move: CurrencyMove)}
	{move.otherKnown ? (move.otherName ?? m.unknown_avatar()) : m.the_grid()}
{/snippet}

{#snippet moveKind(move: CurrencyMove)}
	{typeText(move.type)}
{/snippet}

{#snippet moveDescription(move: CurrencyMove)}
	{move.description}
{/snippet}

{#snippet currencyForm(direction: 'add' | 'remove')}
	{@const state = sent(direction)}
	<form
		class="stack"
		method="POST"
		action="?/{direction}"
		use:enhance={focusOnError}
		novalidate
		aria-labelledby="{direction}-title"
	>
		<h2 id="{direction}-title">{direction === 'add' ? m.currency_add() : m.currency_remove()}</h2>
		<FormAlert message={errorText(state?.error)} />
		<Field
			name="amount"
			label={m.field_amount()}
			error={errorText(state?.errors?.amount)}
			inputmode="numeric"
			pattern="[0-9]*"
			max={AMOUNT_MAX}
			autocomplete="off"
			required
		/>
		<Field
			name="reason"
			label={m.field_reason()}
			hint={m.hint_reason()}
			error={errorText(state?.errors?.reason)}
			defaultValue={state?.values?.reason}
			maxlength={REASON_MAX_LENGTH}
			autocomplete="off"
			required
		/>
		<button class="button {direction === 'remove' ? 'danger-outline' : ''}" type="submit">
			{direction === 'add' ? m.currency_add_submit() : m.currency_remove_submit()}
		</button>
	</form>
{/snippet}

<div class="stack-large">
	<p><a href={resolve('/users/[id=uuid]', { id: data.avatar.id })}>{m.back_to({ name })}</a></p>

	{#if data.enabled && data.notice === 'added'}
		<p class="notice" role="status">{m.notice_added()}</p>
	{:else if data.enabled && data.notice === 'removed'}
		<p class="notice" role="status">{m.notice_removed()}</p>
	{/if}

	<header class="stack">
		<h1>{m.currency_title({ name })}</h1>
		{#if data.enabled && data.balance !== null}
			<p class="lead">{m.currency_balance({ balance: number.format(data.balance) })}</p>
		{/if}
	</header>

	{#if !data.enabled}
		<p class="alert">{m.currency_disabled()}</p>
	{:else if data.balance === null}
		<p class="alert">{m.currency_unknown()}</p>
	{:else}
		<p class="muted">{m.currency_intro()}</p>
		<div class="forms">
			<section class="card">{@render currencyForm('add')}</section>
			<section class="card">{@render currencyForm('remove')}</section>
		</div>

		<section class="card stack" aria-labelledby="history-title">
			<h2 id="history-title">{m.history_title()}</h2>
			<DataTable
				caption={m.history_caption()}
				columns={[
					{ label: m.column_when(), cell: moveWhen },
					{ label: m.column_change(), cell: moveAmount },
					{ label: m.column_with(), cell: moveWith },
					{ label: m.column_kind(), cell: moveKind },
					{ label: m.column_description(), cell: moveDescription }
				]}
				rows={data.transactions}
				key={(move: CurrencyMove) => move.id}
				empty={m.history_empty()}
			/>
		</section>
	{/if}
</div>

<style>
	.forms {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
		gap: var(--space-6);
		align-items: start;
	}
</style>
