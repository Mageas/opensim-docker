<script lang="ts">
	import { resolve } from '$app/paths';
	import Badge from 'shared/components/Badge.svelte';
	import DataTable from 'shared/components/DataTable.svelte';
	import Pagination from 'shared/components/Pagination.svelte';
	import LevelBadge from '#lib/components/LevelBadge.svelte';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import type { AvatarListItem } from '#lib/server/avatars.js';
	import type { PageProps } from './$types.js';

	let { data }: PageProps = $props();

	// UTC on both sides, so the server and the browser render the same text.
	const dateTime = new Intl.DateTimeFormat(getLocale(), {
		dateStyle: 'medium',
		timeStyle: 'short',
		timeZone: 'UTC'
	});
	const date = new Intl.DateTimeFormat(getLocale(), { dateStyle: 'medium', timeZone: 'UTC' });
	const number = new Intl.NumberFormat(getLocale());

	const pageHref = (page: number) => {
		const search = new URLSearchParams({
			...(data.query ? { q: data.query } : {}),
			...(page > 1 ? { page: String(page) } : {})
		}).toString();
		return search ? `${resolve('/users')}?${search}` : resolve('/users');
	};

	const caption = $derived(
		data.query
			? m.avatars_caption_search({ query: data.query, page: data.page, pages: data.pages })
			: m.avatars_caption({ page: data.page, pages: data.pages })
	);
</script>

<svelte:head>
	<title>{m.page_title({ page: m.avatars_title(), grid: data.gridName })}</title>
</svelte:head>

{#snippet name(avatar: AvatarListItem)}
	<a href={resolve('/users/[id=uuid]', { id: avatar.id })}>{avatar.firstName} {avatar.lastName}</a>
{/snippet}

{#snippet level(avatar: AvatarListItem)}
	<span><LevelBadge level={avatar.level} /></span>
{/snippet}

{#snippet lastLogin(avatar: AvatarListItem)}
	{#if avatar.online}
		<span><Badge tone="success">{m.status_online()}</Badge></span>
	{:else if avatar.lastLoginAt}
		<time datetime={avatar.lastLoginAt.toISOString()}>{dateTime.format(avatar.lastLoginAt)}</time>
	{:else}
		{m.never()}
	{/if}
{/snippet}

{#snippet balance(avatar: AvatarListItem)}
	{avatar.balance === null ? '' : number.format(avatar.balance)}
{/snippet}

{#snippet created(avatar: AvatarListItem)}
	{#if avatar.createdAt}
		<time datetime={avatar.createdAt.toISOString()}>{date.format(avatar.createdAt)}</time>
	{/if}
{/snippet}

<div class="stack-large">
	{#if data.deleted}
		<p class="notice" role="status">{m.notice_deleted()}</p>
	{/if}

	<header class="stack">
		<h1>{m.avatars_title()}</h1>
		<p class="lead">{m.avatars_intro()}</p>
	</header>

	<p><a class="button" href={resolve('/users/new')}>{m.create_title()}</a></p>

	<form class="search" method="GET" role="search" aria-label={m.search_label()}>
		<label class="visually-hidden" for="avatar-search">{m.search_label()}</label>
		<input
			id="avatar-search"
			type="search"
			name="q"
			value={data.query}
			placeholder={m.search_placeholder()}
			autocomplete="off"
			spellcheck="false"
		/>
		<button class="button" type="submit">{m.search_submit()}</button>
	</form>

	<section class="card stack" aria-label={m.avatars_title()}>
		<p class="muted">{m.avatars_count({ count: data.total })}</p>
		<DataTable
			{caption}
			columns={[
				{ label: m.column_name(), cell: name },
				{ label: m.column_level(), cell: level },
				{ label: m.column_last_login(), cell: lastLogin },
				{ label: m.column_created(), cell: created },
				...(data.moneyEnabled ? [{ label: m.column_balance(), cell: balance }] : [])
			]}
			rows={data.avatars}
			key={(avatar: AvatarListItem) => avatar.id}
			empty={data.query ? m.avatars_none_found({ query: data.query }) : m.avatars_empty()}
		/>
		<Pagination
			page={data.page}
			pages={data.pages}
			href={pageHref}
			label={m.pages_label()}
			previous={m.page_previous()}
			next={m.page_next()}
			status={m.page_status({ page: data.page, pages: data.pages })}
		/>
	</section>
</div>

<style>
	.search {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		max-width: 36rem;
	}

	input {
		flex: 1 1 14rem;
		min-height: var(--target-size);
		padding: var(--space-2) var(--space-3);
		border: var(--border-width) solid var(--color-border);
		border-radius: var(--radius-small);
		background: var(--color-surface);
	}

	input:focus-visible {
		outline-offset: 0;
		border-color: var(--color-focus);
	}
</style>
