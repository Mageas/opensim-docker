<script lang="ts">
	let {
		page,
		pages,
		href,
		label,
		previous,
		next,
		status
	}: {
		page: number;
		pages: number;
		/** The address of a page, already resolved. */
		href: (page: number) => string;
		/** Names the navigation, such as "Pages". */
		label: string;
		previous: string;
		next: string;
		/** Where the reader stands, such as "Page 2 of 5". */
		status: string;
	} = $props();
</script>

{#if pages > 1}
	<nav class="pagination" aria-label={label}>
		{#if page > 1}
			<a class="button secondary small previous" href={href(page - 1)} rel="prev">{previous}</a>
		{/if}
		<p class="status">{status}</p>
		{#if page < pages}
			<a class="button secondary small next" href={href(page + 1)} rel="next">{next}</a>
		{/if}
	</nav>
{/if}

<style>
	/* Three places, so that each link keeps its side when the other is missing. */
	.pagination {
		display: grid;
		grid-template-columns: 1fr auto 1fr;
		gap: var(--space-3);
		align-items: center;
	}

	.previous {
		grid-column: 1;
		justify-self: start;
	}

	.status {
		grid-column: 2;
		font-size: var(--font-size-small);
		color: var(--color-text-muted);
		text-align: center;
	}

	.next {
		grid-column: 3;
		justify-self: end;
	}

	/* On a phone, the page number goes above the two links, which no longer fit beside it. */
	@media (max-width: 30rem) {
		.pagination {
			grid-template-columns: 1fr 1fr;
		}

		.status {
			grid-row: 1;
			grid-column: 1 / -1;
		}

		.previous {
			grid-row: 2;
			grid-column: 1;
		}

		.next {
			grid-row: 2;
			grid-column: 2;
		}
	}
</style>
