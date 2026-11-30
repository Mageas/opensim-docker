<script lang="ts">
	/** The form's error, as the site words it; nothing shows without one. */
	let { message }: { message?: string } = $props();
</script>

{#if message}
	<p class="alert" tabindex="-1" data-form-alert>{message}</p>
{/if}
