<script lang="ts">
	import type { Snippet } from 'svelte';
	import Logo from './Logo.svelte';

	let {
		home,
		name,
		skipTo,
		skipLabel,
		fullWidth = false,
		children
	}: {
		/** The site's home page, already resolved. */
		home: string;
		/** The grid's name, beside the logo. */
		name: string;
		/** The id of the element the skip link jumps to, past the header. */
		skipTo: string;
		skipLabel: string;
		/** Edge to edge, as over the map, rather than in the page's column. */
		fullWidth?: boolean;
		/** What follows the name: links, search, the theme switch. */
		children: Snippet;
	} = $props();
</script>

<a class="skip-link" href="#{skipTo}">{skipLabel}</a>

<header class="site-header" class:full-width={fullWidth}>
	<div class="bar">
		<a class="brand" href={home}>
			<Logo />
			<span>{name}</span>
		</a>
		{@render children()}
	</div>
</header>

<style>
	.skip-link {
		position: absolute;
		left: var(--space-4);
		top: calc(-1 * var(--space-12));
		z-index: 4;
		padding: var(--space-2) var(--space-4);
		border-radius: var(--radius-small);
		background: var(--color-surface);
	}

	.skip-link:focus {
		top: var(--space-2);
	}

	/* Above the page, so that a list opening from the header covers what lies under it. */
	.site-header {
		position: relative;
		z-index: 3;
		border-bottom: var(--border-width) solid var(--color-border-subtle);
		background: var(--color-surface);
	}

	.bar {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3) var(--space-6);
		align-items: center;
		justify-content: space-between;
		width: 100%;
		max-width: var(--width-page);
		min-height: 4rem;
		margin-inline: auto;
		padding: var(--space-3) var(--space-gutter);
	}

	.full-width .bar {
		max-width: none;
		row-gap: var(--space-2);
		padding: var(--space-2) var(--space-4);
	}

	.brand {
		display: inline-flex;
		gap: var(--space-3);
		align-items: center;
		font-size: var(--font-size-heading);
		font-weight: 700;
		letter-spacing: var(--letter-spacing-tight);
		color: var(--color-text);
		text-decoration: none;
	}

	.full-width .brand {
		min-height: var(--target-size);
	}

	.brand :global(.logo) {
		color: var(--color-accent);
	}

	.site-header :global(.nav-link) {
		font-weight: 600;
		color: var(--color-text);
		text-decoration: none;
	}

	.site-header :global(.nav-link:hover),
	.site-header :global(.nav-link[aria-current]) {
		color: var(--color-accent);
	}
</style>
