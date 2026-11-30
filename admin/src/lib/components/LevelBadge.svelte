<script lang="ts">
	import Badge from 'shared/components/Badge.svelte';
	import { levelKind } from '#lib/levels.js';
	import { m } from '#lib/paraglide/messages.js';

	let { level }: { level: number } = $props();

	const kind = $derived(levelKind(level));
</script>

{#if kind === 'banned'}
	<Badge tone="danger">{m.level_banned()}</Badge>
{:else if kind === 'admin'}
	<Badge tone="accent">{m.level_admin()}</Badge>
{:else if kind === 'resident'}
	<Badge>{m.level_resident()}</Badge>
{:else}
	<Badge>{m.level_other({ level })}</Badge>
{/if}
