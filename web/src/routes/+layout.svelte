<script lang="ts">
	import 'shared/styles/theme.css';
	import 'shared/styles/base.css';
	import 'shared/styles/page.css';
	import 'shared/styles/forms.css';
	import '#lib/styles/site.css';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import SiteHeader from 'shared/components/SiteHeader.svelte';
	import ThemeSwitch from 'shared/components/ThemeSwitch.svelte';
	import { m } from '#lib/paraglide/messages.js';
	import type { LayoutProps } from './$types.js';

	let { data, children }: LayoutProps = $props();

	const current = (path: string) => (page.url.pathname === path ? 'page' : undefined);
</script>

<SiteHeader home={resolve('/')} name={data.grid.name} skipTo="main" skipLabel={m.skip_link()}>
	<nav aria-label={m.nav_label()}>
		<ul>
			{#if data.mapsUrl}
				<li>
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the map is a site of its own. -->
					<a class="nav-link" href={data.mapsUrl}>{m.nav_map()}</a>
				</li>
			{/if}
			{#if data.user}
				<li>
					<a class="nav-link" href={resolve('/account')} aria-current={current('/account')}>
						{m.nav_account()}
					</a>
				</li>
				<li>
					<form method="POST" action={resolve('/logout')} use:enhance>
						<button class="button secondary small" type="submit">{m.nav_logout()}</button>
					</form>
				</li>
			{:else}
				<li>
					<a class="nav-link" href={resolve('/login')} aria-current={current('/login')}>
						{m.nav_login()}
					</a>
				</li>
				{#if data.signupEnabled}
					<li>
						<a class="button small" href={resolve('/signup')} aria-current={current('/signup')}>
							{m.nav_signup()}
						</a>
					</li>
				{/if}
			{/if}
			<li>
				<ThemeSwitch
					action={resolve('/theme')}
					toDark={m.theme_to_dark()}
					toLight={m.theme_to_light()}
				/>
			</li>
		</ul>
	</nav>
</SiteHeader>

<main id="main" class="container" tabindex="-1">
	{@render children()}
</main>

<footer class="site-footer">
	<div class="container">
		<p>
			{data.grid.name} · {m.footer_runs_on()}
			<a href="https://opensimulator.org/" rel="external">{m.footer_opensim()}</a>
		</p>
	</div>
</footer>

<style>
	ul {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2) var(--space-5);
		align-items: center;
		padding: 0;
		list-style: none;
	}

	main {
		flex: 1;
		padding-block: var(--space-section);
	}

	main:focus {
		outline: none;
	}

	.site-footer {
		padding-block: var(--space-6);
		border-top: var(--border-width) solid var(--color-border-subtle);
		font-size: var(--font-size-small);
		color: var(--color-text-muted);
	}
</style>
