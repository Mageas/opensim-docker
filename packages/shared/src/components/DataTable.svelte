<script lang="ts" generics="T">
	import type { Snippet } from 'svelte';

	interface Column {
		label: string;
		/** What the column shows of a row, inside its cell. */
		cell: Snippet<[T]>;
	}

	let {
		caption,
		columns,
		rows,
		key,
		empty
	}: {
		/** Names the table, above it and for screen readers. */
		caption: string;
		columns: Column[];
		rows: T[];
		/** A value that tells each row from the others. */
		key: (row: T) => string | number;
		/** Shown in place of the table when there are no rows. */
		empty: string;
	} = $props();
</script>

{#if rows.length === 0}
	<p class="muted">{empty}</p>
{:else}
	<!--
		The roles repeat what the elements say, because Safari drops a table's roles once CSS
		changes its display, as it does below 40rem.
	-->
	<!-- svelte-ignore a11y_no_redundant_roles -->
	<table class="data-table" role="table">
		<caption>{caption}</caption>
		<thead>
			<!-- svelte-ignore a11y_no_redundant_roles -->
			<tr role="row">
				{#each columns as column (column.label)}
					<th scope="col" role="columnheader">{column.label}</th>
				{/each}
			</tr>
		</thead>
		<tbody>
			{#each rows as row (key(row))}
				<!-- svelte-ignore a11y_no_redundant_roles -->
				<tr role="row">
					{#each columns as column (column.label)}
						<td role="cell" data-label={column.label}>{@render column.cell(row)}</td>
					{/each}
				</tr>
			{/each}
		</tbody>
	</table>
{/if}

<style>
	.data-table {
		width: 100%;
		border-collapse: collapse;
	}

	caption {
		padding-bottom: var(--space-3);
		font-size: var(--font-size-small);
		color: var(--color-text-muted);
		text-align: left;
	}

	th,
	td {
		padding: var(--space-2) var(--space-3);
		border-bottom: var(--border-width) solid var(--color-border-subtle);
		text-align: left;
		vertical-align: top;
		overflow-wrap: anywhere;
	}

	th {
		font-size: var(--font-size-small);
		font-weight: 600;
		color: var(--color-text-muted);
	}

	th:first-child,
	td:first-child {
		padding-left: 0;
	}

	/* On a phone, each row becomes a block of labelled lines. */
	@media (max-width: 40rem) {
		table,
		caption,
		tbody,
		tr,
		td {
			display: block;
		}

		thead {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}

		tr {
			padding-block: var(--space-3);
			border-bottom: var(--border-width) solid var(--color-border-subtle);
		}

		td {
			display: grid;
			grid-template-columns: minmax(5rem, 35%) 1fr;
			gap: var(--space-3);
			padding: var(--space-1) 0;
			border: 0;
		}

		td::before {
			content: attr(data-label);
			font-size: var(--font-size-small);
			font-weight: 600;
			color: var(--color-text-muted);
		}
	}
</style>
