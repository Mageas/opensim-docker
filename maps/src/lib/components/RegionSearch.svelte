<script lang="ts">
	import { resolve } from '$app/paths';
	import { m } from '#lib/paraglide/messages.js';
	import { matchedPart, matchRegions, type MapRegion } from '#lib/world.js';

	/**
	 * A combobox that suggests regions while the name is typed (the ARIA 1.2 list
	 * autocomplete, first suggestion picked). Without JavaScript it is a plain search form
	 * that the server answers with the region page.
	 */
	let {
		regions,
		missing = null,
		onchoose
	}: {
		regions: MapRegion[];
		/** A name the server found no region for, from a search sent without JavaScript. */
		missing?: string | null;
		onchoose: (region: MapRegion) => void;
	} = $props();

	const id = $props.id();
	const SUGGESTIONS = 8;

	let query = $state('');
	let open = $state(false);
	let active = $state(-1);
	// svelte-ignore state_referenced_locally
	let notFound: string | null = $state(missing);
	/** Read out by screen readers: how many regions match, or which one the map shows. */
	let announcement = $state('');

	const matches = $derived(matchRegions(regions, query, SUGGESTIONS));

	function suggest() {
		open = query.trim() !== '';
		active = matches.length > 0 ? 0 : -1;
		notFound = null;
		announcement = open ? m.find_count({ count: matches.length }) : '';
	}

	function close() {
		open = false;
		active = -1;
	}

	function choose(region: MapRegion) {
		query = region.name;
		close();
		notFound = null;
		announcement = m.find_shown({ name: region.name });
		onchoose(region);
	}

	function onkeydown(event: KeyboardEvent) {
		const count = matches.length;
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			event.preventDefault();
			if (!open) {
				open = query.trim() !== '' && count > 0;
				active = open ? 0 : -1;
				return;
			}
			if (count === 0) return;
			active =
				event.key === 'ArrowDown' ? (active + 1) % count : active <= 0 ? count - 1 : active - 1;
		} else if (event.key === 'Enter' && open && active >= 0) {
			event.preventDefault();
			choose(matches[active]);
		} else if (event.key === 'Escape') {
			if (open) close();
			else query = '';
		}
	}

	/** Enter without a suggestion picked: the region of that exact name, or the only match. */
	function onsubmit(event: SubmitEvent) {
		event.preventDefault();
		const wanted = query.trim();
		if (!wanted) return;
		const region =
			regions.find((candidate) => candidate.name.toLowerCase() === wanted.toLowerCase()) ??
			(matches.length === 1 ? matches[0] : undefined);
		if (region) {
			choose(region);
			return;
		}
		close();
		notFound = wanted;
	}
</script>

<form class="search" method="GET" action={resolve('/')} role="search" {onsubmit}>
	<label class="visually-hidden" for="{id}-input">{m.find_label()}</label>
	<div class="row">
		<div class="combo">
			<input
				id="{id}-input"
				name="region"
				type="search"
				placeholder={m.find_label()}
				role="combobox"
				autocomplete="off"
				spellcheck="false"
				aria-autocomplete="list"
				aria-expanded={open && matches.length > 0}
				aria-controls="{id}-list"
				aria-activedescendant={open && active >= 0 ? `${id}-option-${active}` : undefined}
				bind:value={query}
				oninput={suggest}
				onfocus={() => query.trim() && suggest()}
				onblur={close}
				{onkeydown}
			/>
			<ul
				id="{id}-list"
				role="listbox"
				aria-label={m.find_list()}
				hidden={!open || matches.length === 0}
			>
				{#each matches as region, index (region.name)}
					{@const [before, match, after] = matchedPart(region.name, query)}
					<!-- Keys reach the options through the input (aria-activedescendant), which keeps focus. -->
					<!-- svelte-ignore a11y_click_events_have_key_events -->
					<li
						id="{id}-option-{index}"
						role="option"
						aria-selected={index === active}
						tabindex="-1"
						onpointerdown={(event) => event.preventDefault()}
						onclick={() => choose(region)}
					>
						<span class="name">{before}<mark>{match}</mark>{after}</span>
						<span class="detail">
							{m.location_grid_value({ x: region.x, y: region.y })} ·
							{m.avatars({ count: region.avatars })}
						</span>
					</li>
				{/each}
			</ul>
			{#if open && matches.length === 0}
				<p class="popup empty">{m.find_none({ query: query.trim() })}</p>
			{/if}
		</div>
		<button class="button small" type="submit">{m.find_submit()}</button>
	</div>
	<p class="visually-hidden" aria-live="polite">{announcement}</p>
	{#if notFound}
		<p class="popup missing" role="status">{m.find_missing({ name: notFound })}</p>
	{/if}
</form>

<style>
	.search {
		position: relative;
		width: 100%;
		max-width: 28rem;
	}

	.row {
		display: flex;
		gap: var(--space-2);
	}

	.combo {
		position: relative;
		flex: 1;
		min-width: 0;
	}

	input {
		width: 100%;
		min-height: 2.25rem;
		padding: var(--space-1) var(--space-3);
		border: var(--border-width) solid var(--color-border-subtle);
		border-radius: var(--radius-small);
		background: var(--color-surface);
	}

	ul,
	.popup {
		position: absolute;
		top: calc(100% + var(--space-1));
		left: 0;
		right: 0;
		z-index: 3;
		margin: 0;
		padding: var(--space-1);
		border: var(--border-width) solid var(--color-border-subtle);
		border-radius: var(--radius-small);
		background: var(--color-surface);
		box-shadow:
			0 4px 12px rgb(17 24 39 / 0.12),
			var(--shadow-card);
		list-style: none;
	}

	ul[hidden] {
		display: none;
	}

	li {
		display: grid;
		padding: var(--space-2) var(--space-3);
		border-radius: calc(var(--radius-small) - 2px);
		cursor: pointer;
	}

	li[aria-selected='true'] {
		background: var(--color-accent-soft);
	}

	li:hover {
		background: var(--color-surface-muted);
	}

	li[aria-selected='true']:hover {
		background: var(--color-accent-soft);
	}

	.name {
		overflow-wrap: anywhere;
	}

	mark {
		background: none;
		color: inherit;
		font-weight: 700;
	}

	.detail {
		font-size: var(--font-size-small);
		color: var(--color-text-muted);
	}

	.empty {
		padding: var(--space-2) var(--space-3);
		color: var(--color-text-muted);
	}

	.missing {
		padding: var(--space-2) var(--space-3);
		color: var(--color-danger);
		font-weight: 600;
	}
</style>
