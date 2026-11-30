<script lang="ts">
	import { resolve } from '$app/paths';
	import { cardBrand } from '#lib/card-brand.js';
	import ConnectInfo from '#lib/components/ConnectInfo.svelte';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import type { PageProps } from './$types.js';

	let { data }: PageProps = $props();

	const initials = $derived(
		`${data.account.firstName[0]}${data.account.lastName[0]}`.toUpperCase()
	);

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
	const date = new Intl.DateTimeFormat(getLocale(), { dateStyle: 'long', timeZone: 'UTC' });
</script>

<svelte:head>
	<title>{m.page_title({ page: m.account_title(), grid: data.grid.name })}</title>
</svelte:head>

<div class="stack-large">
	{#if data.notice === 'created'}
		<p class="notice" role="status">{m.account_created_notice()}</p>
	{:else if data.notice === 'password'}
		<p class="notice" role="status">{m.account_password_notice()}</p>
	{:else if data.notice === 'name'}
		<p class="notice" role="status">{m.account_name_notice()}</p>
	{/if}

	<section class="card head" aria-labelledby="account-name">
		<span class="initials" aria-hidden="true">{initials}</span>
		<div class="name">
			<p class="eyebrow">{m.account_title()}</p>
			<h1 id="account-name">{data.account.firstName} {data.account.lastName}</h1>
		</div>
		<p class="status" class:online={data.account.online}>
			{data.account.online ? m.account_online() : m.account_offline()}
		</p>
		<dl>
			<div>
				<dt>{m.account_member_since()}</dt>
				<dd>
					{#if data.account.createdAt}
						<time datetime={data.account.createdAt.toISOString()}>
							{date.format(data.account.createdAt)}
						</time>
					{:else}
						{m.account_never()}
					{/if}
				</dd>
			</div>
			<div>
				<dt>{m.account_last_login()}</dt>
				<dd>
					{#if data.account.lastLoginAt}
						<time datetime={data.account.lastLoginAt.toISOString()}>
							{dateTime.format(data.account.lastLoginAt)}
						</time>
					{:else}
						{m.account_never()}
					{/if}
				</dd>
			</div>
			<div>
				<dt>{m.account_uuid()}</dt>
				<dd><code>{data.account.id}</code></dd>
			</div>
		</dl>
	</section>

	<div class="split">
		<section class="card stack settings" aria-labelledby="settings-title">
			<h2 id="settings-title">{m.account_settings()}</h2>
			<!-- Each row is one link, stretched over the row; its text stays the link's name and the line below describes it. -->
			<ul>
				<li>
					<a href={resolve('/account/name')} aria-describedby="name-text">
						{m.account_change_name()}
					</a>
					<p id="name-text">
						{data.nextNameChangeAt
							? m.account_name_next({ date: dateTime.format(data.nextNameChangeAt) })
							: m.account_name_text()}
					</p>
				</li>
				<li>
					<a href={resolve('/account/password')} aria-describedby="password-text">
						{m.account_change_password()}
					</a>
					<p id="password-text">{m.account_password_text()}</p>
				</li>
				{#if data.paymentsEnabled}
					<li>
						<a href={resolve('/account/payment')} aria-describedby="payment-text">
							{m.account_payment_link()}
						</a>
						<p id="payment-text">
							{data.card
								? m.payment_card({ brand: cardBrand(data.card.brand), last4: data.card.last4 })
								: m.account_payment_text()}
						</p>
					</li>
				{/if}
				<li class="danger">
					<a href={resolve('/account/delete')} aria-describedby="delete-text">
						{m.account_delete()}
					</a>
					<p id="delete-text">{m.account_delete_text()}</p>
				</li>
			</ul>
		</section>

		<ConnectInfo grid={data.grid} />
	</div>
</div>

<style>
	.head {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-4) var(--space-5);
		align-items: center;
	}

	.initials {
		display: grid;
		flex: none;
		place-items: center;
		width: 3.5rem;
		height: 3.5rem;
		border-radius: var(--radius-round);
		background: var(--color-accent);
		color: var(--color-on-accent);
		font-size: var(--font-size-heading);
		font-weight: 700;
	}

	/* Takes the row when it can, and pushes the status badge below on narrow screens. */
	.name {
		flex: 1 1 12rem;
		min-width: 0;
	}

	h1 {
		overflow-wrap: break-word;
	}

	.status {
		display: inline-flex;
		gap: var(--space-2);
		align-items: center;
		padding: var(--space-1) var(--space-3);
		border: var(--border-width) solid var(--color-border-subtle);
		border-radius: var(--radius-round);
		font-size: var(--font-size-small);
		font-weight: 600;
		color: var(--color-text-muted);
	}

	.status::before {
		content: '';
		width: var(--space-2);
		height: var(--space-2);
		border-radius: var(--radius-round);
		background: var(--color-border);
	}

	.status.online {
		border-color: var(--color-success);
		background: var(--color-success-soft);
		color: var(--color-success);
	}

	.status.online::before {
		background: var(--color-success);
	}

	dl {
		display: flex;
		flex-basis: 100%;
		flex-wrap: wrap;
		gap: var(--space-3) var(--space-8);
		padding-top: var(--space-4);
		border-top: var(--border-width) solid var(--color-border-subtle);
	}

	dt {
		font-size: var(--font-size-small);
		color: var(--color-text-muted);
	}

	dd {
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	dd code {
		font-weight: 400;
	}

	/* Rows reach a little past the text on both sides, so their hover and focus have room. */
	.settings ul {
		margin: 0 calc(-1 * var(--space-3));
		padding: 0;
		list-style: none;
	}

	.settings li {
		position: relative;
		padding: var(--space-4) var(--space-8) var(--space-4) var(--space-3);
		border-top: var(--border-width) solid var(--color-border-subtle);
	}

	.settings li:hover {
		background: var(--color-surface-muted);
	}

	.settings li:first-child {
		border-top: none;
	}

	/* The chevron says the whole row leads to a page of its own. */
	.settings li::after {
		content: '';
		position: absolute;
		top: 50%;
		right: var(--space-4);
		width: 0.5rem;
		height: 0.5rem;
		border-top: 2px solid var(--color-text-muted);
		border-right: 2px solid var(--color-text-muted);
		transform: translateY(-50%) rotate(45deg);
	}

	.settings a {
		font-weight: 600;
		color: var(--color-text);
		text-decoration: none;
	}

	.settings a::before {
		content: '';
		position: absolute;
		inset: 0;
	}

	.settings a:hover {
		text-decoration: underline;
	}

	.settings a:focus-visible {
		outline: none;
	}

	.settings li:has(a:focus-visible) {
		outline: var(--focus-width) solid var(--color-focus);
	}

	.settings p {
		font-size: var(--font-size-small);
		color: var(--color-text-muted);
	}

	.settings .danger a {
		color: var(--color-danger);
	}
</style>
