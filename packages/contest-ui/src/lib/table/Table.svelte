<script lang="ts" generics="T">
	import { onMount } from 'svelte';
	import { fade } from 'svelte/transition';
	import { smoothFlip } from './smooth-flip.js';
	import type { Column } from './table.js';
	import { smoothScrollTo, type ScrollOptions } from './smooth-scroll.js';

	interface Props {
		kind: string;
		columns: Column<T>[];
		data: T[];
		defaultSortColumn?: string;
		showHeader?: boolean;
		keyProperty?: keyof T;
		fitToScreen?: boolean;
		visibleRowCount?: number;
		/** Row-reorder animation speed multiplier (see smoothFlip). */
		animationSpeed?: number;
		/** Key(s) of persistently selected rows. */
		selected?: T[keyof T] | T[keyof T][];
		/** Id of the selected column. Only highlighted within the selected row(s). */
		selectedColumn?: string;
		/** Slowly scroll through the table, looping back to the top. */
		autoScroll?: boolean;
	}
	let {
		kind,
		columns,
		data,
		defaultSortColumn = undefined,
		showHeader = true,
		keyProperty = 'id' as keyof T,
		fitToScreen = false,
		visibleRowCount = $bindable(Infinity),
		animationSpeed = 1,
		selected = undefined,
		selectedColumn = undefined,
		autoScroll = false
	}: Props = $props();

	// Preserve column identity for the active indicator and direction toggle.
	let sortCol = $state.raw<Column<T>>();
	let sortAscending = $state<boolean>();

	let containerHeight = $state(0);
	let rowHeight = $state(0);
	let headerHeight = $state(0);
	let containerElement = $state<HTMLDivElement>();

	let selectedKeys = $derived(
		new Set<T[keyof T]>(selected === undefined ? [] : Array.isArray(selected) ? selected : [selected])
	);

	let rowGroupElement = $state<HTMLDivElement>();

	// auto-scroll timing: hold at the top, scroll slowly to the bottom, hold, then quickly scroll back
	const AUTO_SCROLL_TOP_HOLD_MS = 15000;
	const AUTO_SCROLL_BOTTOM_HOLD_MS = 5000;
	const AUTO_SCROLL_SPEED_PX_PER_SEC = 70;
	const AUTO_SCROLL_RETURN_SPEED_PX_PER_SEC = 500;

	// calculate visible row count when fitToScreen is enabled
	$effect(() => {
		if (fitToScreen && containerHeight && rowHeight) {
			const availableHeight = containerHeight - (showHeader ? headerHeight : 0);
			const calculatedRows = Math.floor(availableHeight / rowHeight);
			visibleRowCount = Math.max(1, calculatedRows);
		} else if (fitToScreen) {
			visibleRowCount = Infinity;
		}
	});

	let hasRows = $derived(data.length > 0);

	// autoscroll support
	$effect(() => {
		if (!autoScroll || fitToScreen || !hasRows || !containerElement) {
			return;
		}

		// respect users who have asked for reduced motion
		if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
			return;
		}

		// The wrapper can become scrollable later as contest rows arrive.
		const el = findScrollContainer(containerElement, false);
		if (!el) return;
		let frame = 0;
		let timer: ReturnType<typeof setTimeout>;
		let cancelScroll: (() => void) | undefined;
		let stopped = false;

		const waitForOverflow = () => {
			if (stopped) return;
			if (el.scrollHeight > el.clientHeight) {
				timer = setTimeout(scrollDown, AUTO_SCROLL_TOP_HOLD_MS);
			} else {
				frame = requestAnimationFrame(waitForOverflow);
			}
		};

		const scrollDown = () => {
			if (el.scrollHeight <= el.clientHeight) {
				waitForOverflow();
				return;
			}
			cancelScroll = scrollTo('bottom', { speed: AUTO_SCROLL_SPEED_PX_PER_SEC }, (completed) => {
				if (stopped) return;
				if (!completed) {
					waitForOverflow();
				} else if (el.scrollHeight - el.clientHeight - el.scrollTop >= 1) {
					// More rows arrived during the descent.
					scrollDown();
				} else {
					timer = setTimeout(scrollUp, AUTO_SCROLL_BOTTOM_HOLD_MS);
				}
			});
		};

		const scrollUp = () => {
			cancelScroll = scrollTo('top', { speed: AUTO_SCROLL_RETURN_SPEED_PX_PER_SEC }, waitForOverflow);
		};

		waitForOverflow();
		return () => {
			stopped = true;
			clearTimeout(timer);
			cancelAnimationFrame(frame);
			cancelScroll?.();
		};
	});
	let data2 = $derived.by(() => {
		let sorted = data;
		if (data && sortCol) {
			sorted = sortImpl();
		}
		if (fitToScreen && sorted.length > visibleRowCount) {
			return sorted.slice(0, visibleRowCount);
		}
		return sorted;
	});

	function sort(column: Column<T>): void {
		if (!column) {
			return;
		}

		let comparator = column.comparator;
		if (!comparator) {
			// column is not sortable
			return;
		}

		if (sortCol === column) {
			sortAscending = !sortAscending;
		} else {
			sortCol = column;
			sortAscending = column.initialOrder ? column.initialOrder !== 'descending' : true;
		}
		sortImpl();
	}

	function sortImpl(): T[] {
		// confirm we're sorting
		if (!sortCol) {
			return data;
		}

		let comparator = sortCol.comparator;
		if (!comparator) {
			// column is not sortable
			return data;
		}

		if (!sortAscending) {
			// we're already sorted, switch to reverse order
			let comparatorTemp = comparator;
			comparator = (a, b): number => -comparatorTemp(a, b);
		}

		return data.toSorted(comparator);
	}

	onMount(() => {
		const column: Column<T> | undefined = columns.find((column) => column.title === defaultSortColumn);
		if (column?.comparator) {
			sortCol = column;
			sortAscending = column.initialOrder ? column.initialOrder !== 'descending' : true;
		}

		if (fitToScreen && containerElement) {
			// measure heights after DOM is fully rendered
			requestAnimationFrame(() => {
				requestAnimationFrame(() => {
					// measure header height
					const headerEl = containerElement?.querySelector('[role="rowgroup"]:first-child');
					if (headerEl) {
						headerHeight = (headerEl as HTMLElement).offsetHeight;
					}

					// measure just 2-3 rows to get accurate height
					const rowGroupEl = containerElement?.querySelector('[role="rowgroup"]:last-child');
					if (rowGroupEl) {
						const rows = rowGroupEl.querySelectorAll('[role="row"]');
						if (rows.length >= 2) {
							// measure the first two rows to get accurate spacing
							const firstRow = rows[0] as HTMLElement;
							const secondRow = rows[1] as HTMLElement;
							const firstTop = firstRow.getBoundingClientRect().top;
							const secondTop = secondRow.getBoundingClientRect().top;
							rowHeight = secondTop - firstTop;
						}
					}

					// measure parent container's actual height
					if (containerElement?.parentElement) {
						containerHeight = containerElement.parentElement.clientHeight;
					}
				});
			});

			// set up resize observer for parent container
			const resizeObserver = new ResizeObserver(() => {
				if (containerElement?.parentElement) {
					containerHeight = containerElement.parentElement.clientHeight;
				}
			});

			if (containerElement?.parentElement) {
				resizeObserver.observe(containerElement.parentElement);
			}

			return () => {
				resizeObserver.disconnect();
			};
		}
	});

	let gridTemplateColumns = $derived.by(() => {
		let columnWidths: string[] = [];

		columns
			.filter((c) => !c.hidden)
			.map((c) => c.width ?? '1fr')
			.forEach((w) => columnWidths.push(w));

		columnWidths.push('5px');

		return columnWidths.join(' ');
	});

	function findScrollContainer(parent: HTMLElement | null, requireOverflow = true): HTMLElement | undefined {
		while (parent) {
			const overflowY = getComputedStyle(parent).overflowY;
			if (
				(overflowY === 'auto' || overflowY === 'scroll') &&
				(!requireOverflow || parent.scrollHeight > parent.clientHeight)
			) {
				return parent;
			}
			parent = parent.parentElement;
		}
		return undefined;
	}

	/** Scroll the table's scrollable wrapper to either end. */
	export function scrollTo(
		position: 'top' | 'bottom',
		options?: ScrollOptions,
		onFinish?: (completed: boolean) => void
	) {
		const scroller = containerElement && findScrollContainer(containerElement, false);
		if (!scroller) return;
		return smoothScrollTo(scroller, position === 'top' ? 0 : scroller.scrollHeight, options, onFinish);
	}

	/**
	 * Scroll the nearest scrollable ancestor so that the row with the given key is visible,
	 * positioned with `rowsBelow` rows visible beneath it (i.e. near the bottom of the view).
	 */
	export function scrollToRow(key: T[keyof T], rowsBelow = 0, options?: ScrollOptions): void {
		if (!containerElement || !rowGroupElement) return;

		const index = data2.findIndex((object) => object?.[keyProperty] === key);
		if (index < 0) return;

		const rowEl = rowGroupElement.children[index] as HTMLElement | undefined;
		const scroller = findScrollContainer(containerElement.parentElement);
		if (!rowEl || !scroller) return;

		// offsetTop ignores transforms, so this is the row's final position even while rows are
		// animating. rows are positioned relative to the row group, which is relative to the table
		const tableTop =
			containerElement.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
		const rowTop = tableTop + rowGroupElement.offsetTop + rowEl.offsetTop;
		const rowHeight = rowEl.offsetHeight;

		const top = rowTop + rowHeight * (1 + rowsBelow) - scroller.clientHeight;
		smoothScrollTo(scroller, top, options);
	}
</script>

<div
	bind:this={containerElement}
	style="--table-grid-table-columns: {gridTemplateColumns}"
	class="w-full relative [overflow-anchor:none]"
	class:h-full={fitToScreen}
	class:hidden={data2.length === 0}
	role="table"
	aria-label={kind}>
	<!-- Table header -->
	{#if showHeader}
		<div role="rowgroup" class="sticky top-0 bg-white/90 dark:bg-gray-900/90 backdrop-blur-sm rounded z-10">
			<div class="grid grid-table ml-1 gap-x-0.5 h-7 text-gray-600 dark:text-gray-300 uppercase" role="row">
				{#each columns as column, colIndex (colIndex)}
					{#if !column.hidden}
						<!-- svelte-ignore a11y_click_events_have_key_events -->
						<!-- svelte-ignore a11y_interactive_supports_focus -->
						<div
							class={{
								'@container flex items-center w-full max-w-full overflow-hidden text-sm font-semibold whitespace-nowrap select-none': true,
								'justify-start': (column.titleAlign ?? column.align) === 'left',
								'justify-center': (column.titleAlign ?? column.align) === 'center',
								'justify-end': (column.titleAlign ?? column.align) === 'right',
								'justify-stretch': (column.titleAlign ?? column.align) === 'stretch',
								'cursor-pointer': column.comparator,
								'hover:text-black': sortCol !== column,
								'hover:dark:text-white': sortCol !== column
							}}
							onclick={sort.bind(undefined, column)}
							role="columnheader">
							{#if typeof column.title === 'string'}
								<div class="overflow-hidden text-ellipsis">
									{#if column.shortTitle}
										<span class="hidden @min-[68px]:inline">{column.title}</span><span class="@min-[68px]:hidden">
											{column.shortTitle}
										</span>
									{:else}
										{column.title}
									{/if}
								</div>
							{:else}
								<column.title {...column.titleProps} />
							{/if}

							{#if column.comparator}<i
									class="fas pl-0.5"
									class:fa-sort={sortCol !== column}
									class:fa-sort-up={sortCol === column && sortAscending}
									class:fa-sort-down={sortCol === column && !sortAscending}
									class:text-gray-500={sortCol !== column}
									aria-hidden="true"></i
								>{/if}
						</div>
					{/if}
				{/each}
			</div>
		</div>
	{/if}

	<!-- Fixed alternating row backgrounds -->
	<div class={{ 'absolute inset-0 pointer-events-none': true, 'mt-7': showHeader }}>
		{#each data2 as object (object?.[keyProperty])}
			<div
				class="min-h-10 h-fit rounded-lg even:bg-white/50 dark:even:bg-gray-900/50 odd:bg-gray-300/50 dark:odd:bg-gray-700/50">
			</div>
		{/each}
	</div>

	<!-- Rows -->
	<div bind:this={rowGroupElement} role="rowgroup" class="relative isolate">
		{#each data2 as object, rowIndex (object?.[keyProperty])}
			{@const key = object[keyProperty]}
			{@const isSelected = selectedKeys.has(key)}
			<div
				class={{
					'grid grid-table gap-x-0.5 min-h-10 ml-1 rounded-lg relative will-change-transform': true,
					'hover:bg-gray-300/80 dark:hover:bg-gray-800/80': !isSelected,
					'bg-sky-300/70 dark:bg-sky-800/70': isSelected
				}}
				in:fade={{ duration: 1000 }}
				animate:smoothFlip={{ speed: animationSpeed }}
				aria-selected={isSelected}
				role="row">
				{#each columns as column, colIndex (colIndex)}
					{#if !column.hidden}
						{@const isCellSelected = isSelected && selectedColumn !== undefined && column.id === selectedColumn}
						<div
							class={{
								'flex items-center max-w-full py-px whitespace-nowrap': true,
								'rounded-md ring-2 ring-sky-600 dark:ring-sky-400 bg-sky-400/60 dark:bg-sky-600/60': isCellSelected,
								'justify-self-start': column.align === 'left',
								'justify-self-center': column.align === 'center',
								'justify-self-end': column.align === 'right',
								'justify-self-stretch': column.align === 'stretch',
								'overflow-hidden': column.overflow !== true
							}}
							role="cell">
							<column.renderer {...column.rendererProps?.(object, rowIndex)} />
						</div>
					{/if}
				{/each}
			</div>
		{/each}
	</div>
</div>

<style>
	.grid-table {
		display: grid;
		grid-template-columns: var(--table-grid-table-columns);
	}
</style>
