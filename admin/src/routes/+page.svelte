<script lang="ts">
	import { resolve } from '$app/paths';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import type { PageProps } from './$types.js';

	let { data }: PageProps = $props();

	const number = new Intl.NumberFormat(getLocale());
	const name = $derived(data.admin ? `${data.admin.firstName} ${data.admin.lastName}` : '');
</script>

<svelte:head>
	<title>{m.page_title({ page: m.home_title(), grid: data.gridName })}</title>
</svelte:head>

<div class="stack-large">
	<header class="stack">
		<h1>{m.home_title()}</h1>
		<p class="lead">{m.home_intro({ name })}</p>
	</header>

	<section class="stack" aria-labelledby="figures-title">
		<h2 id="figures-title">{m.figures_label()}</h2>
		<dl class="figures">
			<div class="card">
				<dt>{m.figure_avatars()}</dt>
				<dd>{number.format(data.counts.avatars)}</dd>
			</div>
			<div class="card">
				<dt>{m.figure_online()}</dt>
				<dd>{number.format(data.counts.online)}</dd>
			</div>
		</dl>
	</section>

	<p class="links">
		<a class="button secondary" href={resolve('/users')}>{m.home_avatars()}</a>
		<a class="button secondary" href={resolve('/actions')}>{m.home_activity()}</a>
	</p>
</div>

<style>
	.figures {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr));
		gap: var(--space-4);
	}

	.links {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
	}

	dt {
		font-weight: 600;
		color: var(--color-text-muted);
	}

	dd {
		font-size: var(--font-size-title);
		font-weight: 700;
		letter-spacing: var(--letter-spacing-tight);
	}
</style>
