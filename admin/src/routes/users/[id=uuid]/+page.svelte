<script lang="ts">
	import { resolve } from '$app/paths';
	import Badge from 'shared/components/Badge.svelte';
	import DataTable from 'shared/components/DataTable.svelte';
	import LevelBadge from '#lib/components/LevelBadge.svelte';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import type { NameChange, Purchase, PurchaseStatus } from '#lib/server/avatars.js';
	import type { PageProps } from './$types.js';

	let { data }: PageProps = $props();

	const avatar = $derived(data.avatar);
	const name = $derived(`${avatar.firstName} ${avatar.lastName}`);

	// UTC on both sides, so the server and the browser render the same text.
	const dateTime = new Intl.DateTimeFormat(getLocale(), {
		dateStyle: 'medium',
		timeStyle: 'short',
		timeZone: 'UTC'
	});
	const date = new Intl.DateTimeFormat(getLocale(), { dateStyle: 'long', timeZone: 'UTC' });
	const number = new Intl.NumberFormat(getLocale());
	const euros = new Intl.NumberFormat(getLocale(), { style: 'currency', currency: 'EUR' });

	const STATUS: Record<PurchaseStatus, () => string> = {
		pending: () => m.purchase_pending(),
		crediting: () => m.purchase_crediting(),
		credited: () => m.purchase_credited(),
		credit_failed: () => m.purchase_credit_failed(),
		failed: () => m.purchase_failed()
	};
</script>

<svelte:head>
	<title>{m.page_title({ page: name, grid: data.gridName })}</title>
</svelte:head>

{#snippet purchaseWhen(purchase: Purchase)}
	<time datetime={purchase.createdAt.toISOString()}>{dateTime.format(purchase.createdAt)}</time>
{/snippet}

{#snippet purchaseAmount(purchase: Purchase)}
	{number.format(purchase.amount)}
{/snippet}

{#snippet purchasePrice(purchase: Purchase)}
	{euros.format(purchase.priceCents / 100)}
{/snippet}

{#snippet purchaseStatus(purchase: Purchase)}
	{STATUS[purchase.status]()}
{/snippet}

{#snippet nameWhen(change: NameChange)}
	<time datetime={change.changedAt.toISOString()}>{dateTime.format(change.changedAt)}</time>
{/snippet}

{#snippet oldName(change: NameChange)}
	{change.oldName}
{/snippet}

{#snippet newName(change: NameChange)}
	{change.newName}
{/snippet}

<div class="stack-large">
	<p><a href={resolve('/users')}>{m.avatar_back()}</a></p>

	{#if data.notice === 'created'}
		<p class="notice" role="status">{m.notice_created()}</p>
	{:else if data.notice === 'renamed'}
		<p class="notice" role="status">{m.notice_renamed()}</p>
	{:else if data.notice === 'password'}
		<p class="notice" role="status">{m.notice_password()}</p>
	{:else if data.notice === 'email'}
		<p class="notice" role="status">{m.notice_email()}</p>
	{:else if data.notice === 'level'}
		<p class="notice" role="status">{m.notice_level()}</p>
	{/if}

	<header class="stack">
		<h1>{name}</h1>
		<p class="badges">
			<LevelBadge level={avatar.level} />
			{#if avatar.online}
				<Badge tone="success">{m.status_online()}</Badge>
			{:else}
				<Badge>{m.status_offline()}</Badge>
			{/if}
		</p>
	</header>

	<section class="card stack" aria-labelledby="account-title">
		<h2 id="account-title">{m.avatar_account()}</h2>
		<dl class="facts">
			<div>
				<dt>{m.label_uuid()}</dt>
				<dd><code>{avatar.id}</code></dd>
			</div>
			<div>
				<dt>{m.label_email()}</dt>
				<dd>{avatar.email || m.none()}</dd>
			</div>
			<div>
				<dt>{m.label_created()}</dt>
				<dd>{avatar.createdAt ? date.format(avatar.createdAt) : m.unknown()}</dd>
			</div>
			<div>
				<dt>{m.label_last_login()}</dt>
				<dd>{avatar.lastLoginAt ? dateTime.format(avatar.lastLoginAt) : m.never()}</dd>
			</div>
			<div>
				<dt>{m.label_estate()}</dt>
				<dd>{avatar.estateOwner ? m.estate_owner() : m.none()}</dd>
			</div>
			<div>
				<dt>{m.label_card()}</dt>
				<dd>{avatar.savedCard ? m.card_saved() : m.none()}</dd>
			</div>
			{#if data.moneyEnabled}
				<div>
					<dt>{m.label_balance()}</dt>
					<dd>{data.balance === null ? m.balance_unknown() : number.format(data.balance)}</dd>
				</div>
			{/if}
		</dl>
	</section>

	<section class="card stack" aria-labelledby="changes-title">
		<h2 id="changes-title">{m.changes_title()}</h2>
		<ul class="changes">
			<li>
				<a href={resolve('/users/[id=uuid]/name', { id: avatar.id })}>{m.change_name()}</a>
			</li>
			<li>
				<a href={resolve('/users/[id=uuid]/password', { id: avatar.id })}>
					{m.change_password()}
				</a>
			</li>
			<li>
				<a href={resolve('/users/[id=uuid]/email', { id: avatar.id })}>{m.change_email()}</a>
			</li>
			<li>
				<a href={resolve('/users/[id=uuid]/level', { id: avatar.id })}>{m.change_level()}</a>
			</li>
			{#if data.moneyEnabled}
				<li>
					<a href={resolve('/users/[id=uuid]/currency', { id: avatar.id })}>
						{m.change_currency()}
					</a>
				</li>
			{/if}
			<li>
				<a class="danger-link" href={resolve('/users/[id=uuid]/delete', { id: avatar.id })}>
					{m.change_delete()}
				</a>
			</li>
		</ul>
	</section>

	<section class="card stack" aria-labelledby="purchases-title">
		<h2 id="purchases-title">{m.purchases_title()}</h2>
		<DataTable
			caption={m.purchases_caption()}
			columns={[
				{ label: m.column_when(), cell: purchaseWhen },
				{ label: m.column_currency(), cell: purchaseAmount },
				{ label: m.column_price(), cell: purchasePrice },
				{ label: m.column_status(), cell: purchaseStatus }
			]}
			rows={data.purchases}
			key={(purchase: Purchase) => purchase.id}
			empty={m.purchases_empty()}
		/>
	</section>

	<section class="card stack" aria-labelledby="names-title">
		<h2 id="names-title">{m.names_title()}</h2>
		<DataTable
			caption={m.names_caption()}
			columns={[
				{ label: m.column_when(), cell: nameWhen },
				{ label: m.column_old_name(), cell: oldName },
				{ label: m.column_new_name(), cell: newName }
			]}
			rows={data.names}
			key={(change: NameChange) => change.id}
			empty={m.names_empty()}
		/>
	</section>
</div>

<style>
	.badges {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.changes {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2) var(--space-6);
		padding: 0;
		list-style: none;
	}

	.danger-link {
		color: var(--color-danger);
	}

	.facts {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr));
		gap: var(--space-4) var(--space-6);
	}

	dt {
		font-size: var(--font-size-small);
		color: var(--color-text-muted);
	}

	dd {
		font-weight: 600;
		overflow-wrap: anywhere;
	}
</style>
