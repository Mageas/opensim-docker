<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		tone = 'neutral',
		children
	}: {
		/** A colour that only repeats what the text says. */
		tone?: 'neutral' | 'accent' | 'success' | 'danger';
		children: Snippet;
	} = $props();
</script>

<span class="badge {tone}">{@render children()}</span>

<style>
	.badge {
		display: inline-flex;
		align-items: center;
		padding: 0.125rem var(--space-2);
		border: var(--border-width) solid transparent;
		border-radius: var(--radius-round);
		font-size: var(--font-size-small);
		font-weight: 600;
		white-space: nowrap;
	}

	.neutral {
		border-color: var(--color-border-subtle);
		background: var(--color-surface-muted);
		color: var(--color-text-muted);
	}

	.accent {
		background: var(--color-accent-soft);
		color: var(--color-accent);
	}

	.success {
		background: var(--color-success-soft);
		color: var(--color-success);
	}

	.danger {
		background: var(--color-danger-soft);
		color: var(--color-danger);
	}
</style>
