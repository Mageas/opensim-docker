<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Badge from 'shared/components/Badge.svelte';
	import DataTable from 'shared/components/DataTable.svelte';
	import Field from 'shared/components/Field.svelte';
	import FormAlert from 'shared/components/FormAlert.svelte';
	import { AGENT_LIMIT_MAX, MESSAGE_MAX_LENGTH } from '#lib/rules.js';
	import { focusOnError } from 'shared/enhance';
	import { CELL } from 'shared/grid';
	import type { RegionAgent } from 'shared/server/remote-admin';
	import { errorText } from '#lib/error-text.js';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import type { PageProps } from './$types.js';

	let { data, form }: PageProps = $props();

	const region = $derived(data.region);
	const number = new Intl.NumberFormat(getLocale());

	/** The form that was sent, to show its errors. */
	const sent = (action: string) => (form?.action === action ? form : null);

	/** OpenSim's health codes (Scene.GetHealth): 0 starting, 4 running, 5 with recent arrivals. */
	const HEALTH: Record<number, () => string> = {
		0: () => m.health_starting(),
		1: () => m.health_stuck(),
		2: () => m.health_no_packets(),
		3: () => m.health_unstable(),
		4: () => m.health_running(),
		5: () => m.health_running()
	};

	const NOTICES = {
		restart: () => m.region_notice_restart(),
		message: () => m.region_notice_message(),
		oar: () => m.region_notice_oar(),
		limit: () => m.region_notice_limit(),
		kick: () => m.region_notice_kick(),
		created: () => m.region_notice_created()
	};
</script>

<svelte:head>
	<title>{m.page_title({ page: region.name, grid: data.gridName })}</title>
</svelte:head>

{#snippet agentName(agent: RegionAgent)}
	{agent.name}
{/snippet}

{#snippet agentPosition(agent: RegionAgent)}
	{Math.round(agent.position.x)}, {Math.round(agent.position.y)}, {Math.round(agent.position.z)}
{/snippet}

{#snippet agentKick(agent: RegionAgent)}
	<form method="POST" action="?/kick" use:enhance>
		<input type="hidden" name="agentId" value={agent.id} />
		<button class="button secondary small" type="submit">
			{m.kick_submit()}<span class="visually-hidden"> {agent.name}</span>
		</button>
	</form>
{/snippet}

<div class="stack-large">
	<p><a href={resolve('/regions')}>{m.regions_back()}</a></p>

	{#if data.notice}
		<p class="notice" role="status">{NOTICES[data.notice]()}</p>
	{/if}

	<header class="stack">
		<h1>{region.name}</h1>
		<p>
			{#if data.state && data.state.health >= 4}
				<Badge tone="success">{HEALTH[data.state.health]()}</Badge>
			{:else if data.state}
				<Badge tone="danger">{HEALTH[data.state.health]?.() ?? data.state.message}</Badge>
			{:else}
				<Badge tone="danger">{m.health_silent()}</Badge>
			{/if}
		</p>
	</header>

	<section class="card stack" aria-labelledby="facts-title">
		<h2 id="facts-title">{m.region_facts()}</h2>
		<dl class="facts">
			<div>
				<dt>{m.label_region_uuid()}</dt>
				<dd><code>{region.id}</code></dd>
			</div>
			<div>
				<dt>{m.column_location()}</dt>
				<dd>{region.x}, {region.y}</dd>
			</div>
			<div>
				<dt>{m.column_size()}</dt>
				<dd>
					{m.region_size({
						width: number.format(region.width * CELL),
						height: number.format(region.height * CELL)
					})}
				</dd>
			</div>
			<div>
				<dt>{m.column_port()}</dt>
				<dd>{region.port ?? m.unknown()}</dd>
			</div>
		</dl>
	</section>

	<section class="card stack" aria-labelledby="agents-title">
		<h2 id="agents-title">{m.agents_title()}</h2>
		{#if data.agents === null}
			<p class="muted">{m.agents_silent()}</p>
		{:else}
			<DataTable
				caption={m.agents_caption()}
				columns={[
					{ label: m.column_name(), cell: agentName },
					{ label: m.column_position(), cell: agentPosition },
					{ label: m.column_kick(), cell: agentKick }
				]}
				rows={data.agents}
				key={(agent: RegionAgent) => agent.id}
				empty={m.agents_empty()}
			/>
		{/if}
	</section>

	<div class="forms">
		<section class="card">
			<form
				class="stack"
				method="POST"
				action="?/message"
				use:enhance={focusOnError}
				novalidate
				aria-labelledby="message-title"
			>
				<h2 id="message-title">{m.region_message_title()}</h2>
				<p class="muted">{m.region_message_intro()}</p>
				<FormAlert message={errorText(sent('message')?.error)} />
				<Field
					name="message"
					label={m.field_message()}
					error={errorText(sent('message')?.errors?.message)}
					maxlength={MESSAGE_MAX_LENGTH}
					autocomplete="off"
					required
				/>
				<button class="button" type="submit">{m.region_message_submit()}</button>
			</form>
		</section>

		<section class="card">
			<form
				class="stack"
				method="POST"
				action="?/restart"
				use:enhance={focusOnError}
				aria-labelledby="restart-title"
			>
				<h2 id="restart-title">{m.restart_title()}</h2>
				<p class="muted">{m.restart_intro()}</p>
				<FormAlert message={errorText(sent('restart')?.error)} />
				<label class="select">
					<span>{m.field_delay()}</span>
					<select name="delay">
						<option value="30">{m.delay_seconds({ seconds: 30 })}</option>
						<option value="120" selected>{m.delay_minutes({ minutes: 2 })}</option>
						<option value="300">{m.delay_minutes({ minutes: 5 })}</option>
					</select>
				</label>
				<button class="button danger-outline" type="submit">{m.restart_submit()}</button>
			</form>
		</section>

		<section class="card">
			<form
				class="stack"
				method="POST"
				action="?/limit"
				use:enhance={focusOnError}
				novalidate
				aria-labelledby="limit-title"
			>
				<h2 id="limit-title">{m.limit_title()}</h2>
				<p class="muted">{m.limit_intro()}</p>
				<FormAlert message={errorText(sent('limit')?.error)} />
				<Field
					name="limit"
					label={m.field_limit()}
					error={errorText(sent('limit')?.errors?.limit)}
					inputmode="numeric"
					pattern="[0-9]*"
					max={AGENT_LIMIT_MAX}
					autocomplete="off"
					required
				/>
				<button class="button" type="submit">{m.limit_submit()}</button>
			</form>
		</section>

		<section class="card stack" aria-labelledby="delete-region-title">
			<h2 id="delete-region-title">{m.region_delete_heading()}</h2>
			<p class="muted">{m.region_delete_lead()}</p>
			<p>
				<a
					class="button danger-outline"
					href={resolve('/regions/[name]/delete', { name: region.name })}
				>
					{m.region_delete_link()}
				</a>
			</p>
		</section>

		<section class="card">
			<form class="stack" method="POST" action="?/oar" use:enhance aria-labelledby="oar-title">
				<h2 id="oar-title">{m.oar_title()}</h2>
				<p class="muted">{m.oar_intro()}</p>
				<FormAlert message={errorText(sent('oar')?.error)} />
				<button class="button secondary" type="submit">{m.oar_submit()}</button>
			</form>
		</section>
	</div>
</div>

<style>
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

	.forms {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
		gap: var(--space-6);
		align-items: start;
	}

	.select {
		display: grid;
		gap: var(--space-1);
		font-weight: 600;
	}

	select {
		min-height: var(--target-size);
		padding: var(--space-2) var(--space-3);
		border: var(--border-width) solid var(--color-border);
		border-radius: var(--radius-small);
		background: var(--color-surface);
		font-weight: 400;
	}
</style>
