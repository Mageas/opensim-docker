<script lang="ts">
	import { resolve } from '$app/paths';
	import DataTable from 'shared/components/DataTable.svelte';
	import Pagination from 'shared/components/Pagination.svelte';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import type { AdminAction } from '#lib/server/actions.js';
	import type { ActionKind } from '#lib/server/audit.js';
	import { levelKind, type LevelKind } from '#lib/levels.js';
	import type { PageProps } from './$types.js';

	let { data }: PageProps = $props();

	// UTC on both sides, so the server and the browser render the same text.
	const number = new Intl.NumberFormat(getLocale());
	const dateTime = new Intl.DateTimeFormat(getLocale(), {
		dateStyle: 'medium',
		timeStyle: 'short',
		timeZone: 'UTC'
	});

	const KINDS: Record<ActionKind, () => string> = {
		'avatar.create': () => m.action_avatar_create(),
		'avatar.rename': () => m.action_avatar_rename(),
		'avatar.password': () => m.action_avatar_password(),
		'avatar.email': () => m.action_avatar_email(),
		'avatar.level': () => m.action_avatar_level(),
		'avatar.delete': () => m.action_avatar_delete(),
		'currency.add': () => m.action_currency_add(),
		'currency.remove': () => m.action_currency_remove(),
		'avatar.kick': () => m.action_avatar_kick(),
		'region.restart': () => m.action_region_restart(),
		'region.message': () => m.action_region_message(),
		'region.oar': () => m.action_region_oar(),
		'region.agent_limit': () => m.action_region_agent_limit(),
		'region.create': () => m.action_region_create(),
		'region.delete': () => m.action_region_delete(),
		'grid.message': () => m.action_grid_message()
	};
	/** A kind this version does not know, from a newer one, shows as stored. */
	const kindText = (kind: string) => (kind in KINDS ? KINDS[kind as ActionKind]() : kind);

	const LEVELS: Record<LevelKind, (level: number) => string> = {
		banned: () => m.level_banned(),
		resident: () => m.level_resident(),
		admin: () => m.level_admin(),
		other: (level) => m.level_other({ level })
	};
	const levelText = (level: number) => LEVELS[levelKind(level)](level);

	function detailsText({ action, details }: AdminAction): string {
		if (action === 'avatar.rename' && typeof details?.from === 'string') {
			return m.details_was({ name: details.from });
		}
		if (
			action === 'avatar.level' &&
			typeof details?.from === 'number' &&
			typeof details.to === 'number'
		) {
			return m.details_level({ from: levelText(details.from), to: levelText(details.to) });
		}
		if (
			(action === 'currency.add' || action === 'currency.remove') &&
			typeof details?.amount === 'number' &&
			typeof details.reason === 'string'
		) {
			return m.details_currency({ amount: number.format(details.amount), reason: details.reason });
		}
		if (
			(action === 'region.message' || action === 'grid.message') &&
			typeof details?.message === 'string'
		) {
			return details.message;
		}
		if (action === 'region.restart' && typeof details?.delay === 'number') {
			return m.details_delay({ seconds: details.delay });
		}
		if (action === 'region.agent_limit' && typeof details?.limit === 'number') {
			return m.details_limit({ limit: details.limit });
		}
		if (action === 'region.oar' && typeof details?.file === 'string') return details.file;
		if (action === 'avatar.kick' && typeof details?.region === 'string') {
			return m.details_in({ region: details.region });
		}
		return '';
	}

	const pageHref = (page: number) =>
		page === 1 ? resolve('/actions') : `${resolve('/actions')}?page=${page}`;
</script>

<svelte:head>
	<title>{m.page_title({ page: m.activity_title(), grid: data.gridName })}</title>
</svelte:head>

{#snippet when(action: AdminAction)}
	<time datetime={action.createdAt.toISOString()}>{dateTime.format(action.createdAt)}</time>
{/snippet}

{#snippet admin(action: AdminAction)}
	{action.adminName}
{/snippet}

{#snippet kind(action: AdminAction)}
	{kindText(action.action)}
{/snippet}

{#snippet avatar(action: AdminAction)}
	{action.targetName ?? ''}
{/snippet}

{#snippet details(action: AdminAction)}
	{detailsText(action)}
{/snippet}

<div class="stack-large">
	<header class="stack">
		<h1>{m.activity_title()}</h1>
		<p class="lead">{m.activity_intro()}</p>
	</header>

	<section class="card stack" aria-label={m.activity_title()}>
		<DataTable
			caption={m.activity_caption({ page: data.page, pages: data.pages })}
			columns={[
				{ label: m.column_when(), cell: when },
				{ label: m.column_admin(), cell: admin },
				{ label: m.column_action(), cell: kind },
				{ label: m.column_target(), cell: avatar },
				{ label: m.column_details(), cell: details }
			]}
			rows={data.actions}
			key={(action: AdminAction) => action.id}
			empty={m.activity_empty()}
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
