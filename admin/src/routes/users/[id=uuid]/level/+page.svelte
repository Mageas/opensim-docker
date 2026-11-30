<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { focusOnError } from 'shared/enhance';
	import { ADMIN_LEVEL, BANNED_LEVEL, levelKind, RESIDENT_LEVEL } from '#lib/levels.js';
	import { errorText } from '#lib/error-text.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { PageProps } from './$types.js';

	let { data, form }: PageProps = $props();

	const name = $derived(`${data.avatar.firstName} ${data.avatar.lastName}`);
	const own = $derived(data.own || form?.own === true);
	const error = $derived(form?.errors?.level);

	const choices = [
		{ value: BANNED_LEVEL, label: () => m.level_banned(), hint: () => m.level_banned_hint() },
		{ value: RESIDENT_LEVEL, label: () => m.level_resident(), hint: () => m.level_resident_hint() },
		{ value: ADMIN_LEVEL, label: () => m.level_admin(), hint: () => m.level_admin_hint() }
	];
</script>

<svelte:head>
	<title>{m.page_title({ page: m.level_title({ name }), grid: data.gridName })}</title>
</svelte:head>

<div class="stack-large">
	<p><a href={resolve('/users/[id=uuid]', { id: data.avatar.id })}>{m.back_to({ name })}</a></p>

	<section class="card stack change" aria-labelledby="level-title">
		<h1 id="level-title">{m.level_title({ name })}</h1>
		{#if own}
			<p class="alert">{m.level_own()}</p>
		{:else}
			<p class="muted">{m.level_intro()}</p>
			{#if levelKind(data.avatar.level) === 'other'}
				<p>{m.level_now({ level: data.avatar.level })}</p>
			{/if}
			<form class="stack" method="POST" use:enhance={focusOnError} novalidate>
				<fieldset class="stack" aria-describedby={error ? 'level-error' : undefined}>
					<legend>{m.column_level()}</legend>
					{#if error}
						<p class="error" id="level-error" tabindex="-1" data-form-alert>{errorText(error)}</p>
					{/if}
					{#each choices as choice (choice.value)}
						<label class="choice">
							<input
								type="radio"
								name="level"
								value={choice.value}
								checked={choice.value === data.avatar.level}
								aria-describedby="level-hint-{choice.value}"
							/>
							<span>
								<span class="label">{choice.label()}</span>
								<span class="hint" id="level-hint-{choice.value}">{choice.hint()}</span>
							</span>
						</label>
					{/each}
				</fieldset>
				<button class="button" type="submit">{m.level_submit()}</button>
			</form>
		{/if}
	</section>
</div>

<style>
	.change {
		max-width: 36rem;
	}

	fieldset {
		margin: 0;
		padding: 0;
		border: 0;
	}

	legend {
		margin-bottom: var(--space-2);
		padding: 0;
		font-weight: 600;
	}

	.error {
		font-size: var(--font-size-small);
		font-weight: 600;
		color: var(--color-danger);
	}

	.choice {
		display: flex;
		gap: var(--space-3);
		align-items: flex-start;
		padding: var(--space-3);
		border: var(--border-width) solid var(--color-border-subtle);
		border-radius: var(--radius-small);
		cursor: pointer;
	}

	.choice:has(input:checked) {
		border-color: var(--color-accent);
		background: var(--color-accent-soft);
	}

	input {
		flex: none;
		width: 1.25rem;
		height: 1.25rem;
		margin-top: 0.125rem;
		accent-color: var(--color-accent);
	}

	.label {
		display: block;
		font-weight: 600;
	}

	.hint {
		display: block;
		font-size: var(--font-size-small);
		color: var(--color-text-muted);
	}
</style>
