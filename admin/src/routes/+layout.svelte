<script lang="ts">
	import 'shared/styles/theme.css';
	import 'shared/styles/base.css';
	import 'shared/styles/page.css';
	import 'shared/styles/forms.css';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import SiteHeader from 'shared/components/SiteHeader.svelte';
	import ThemeSwitch from 'shared/components/ThemeSwitch.svelte';
	import { m } from '#lib/paraglide/messages.js';
	import type { LayoutProps } from './$types.js';

	let { data, children }: LayoutProps = $props();

	const current = (path: string) => (page.url.pathname === path ? 'page' : undefined);
	/** For a section with pages under it, such as each avatar's under /users. */
	const section = (path: string) =>
		page.url.pathname === path
			? 'page'
			: page.url.pathname.startsWith(`${path}/`)
				? 'true'
				: undefined;
</script>

<SiteHeader
	home={resolve('/')}
	name={m.brand({ grid: data.gridName })}
	skipTo="main"
	skipLabel={m.skip_link()}
>
	<nav aria-label={m.nav_label()}>
		<ul>
			{#if data.admin}
				<li>
					<a class="nav-link" href={resolve('/users')} aria-current={section('/users')}>
						{m.nav_avatars()}
					</a>
				</li>
				{#if data.regionsEnabled}
					<li>
						<a class="nav-link" href={resolve('/regions')} aria-current={section('/regions')}>
							{m.nav_regions()}
						</a>
					</li>
				{/if}
				<li>
					<a class="nav-link" href={resolve('/actions')} aria-current={current('/actions')}>
						{m.nav_activity()}
					</a>
				</li>
				<li>
					<form method="POST" action={resolve('/logout')} use:enhance>
						<button class="button secondary small" type="submit">{m.nav_logout()}</button>
					</form>
				</li>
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
</style>
