<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import { m } from '#lib/paraglide/messages.js';
	import { regionPath } from '#lib/paths.js';
	import { CELL } from 'shared/grid';
	import {
		clampView,
		fitView,
		focusView,
		mapLayout,
		panView,
		placeAt,
		placePoint,
		viewRect,
		zoomView,
		type MapRegion,
		type Place,
		type PlacedRegion,
		type Point,
		type View
	} from '#lib/world.js';

	let {
		regions,
		place = null,
		popup,
		onpick,
		onclear
	}: {
		regions: MapRegion[];
		/** The pinned place: the map starts around it, and centres on it when it changes. */
		place?: Place | null;
		/** What the bubble over the pin holds. */
		popup?: Snippet<[Place]>;
		/** A click on a region, at that point. */
		onpick?: (place: Place) => void;
		/** The bubble's close button, which takes the pin away with it. */
		onclear?: () => void;
	} = $props();

	const id = $props.id();

	const layout = $derived(mapLayout(regions));

	// Sizes on screen, in pixels, whatever the zoom.
	const BADGE_PIXELS = 9;
	const COUNT_MIN_CELL_PIXELS = 28;
	/** The pin, its tip on the place. */
	const PIN_PIXELS = 36;
	const DRAG_THRESHOLD = 4;
	const KEY_PAN_PIXELS = 80;
	const ZOOM_STEP = 1.5;

	let viewport: HTMLDivElement | undefined = $state();
	let width = $state(0);
	let height = $state(0);
	/** Null until the viewport has a size, which needs JavaScript: the map then shows whole. */
	let view: View | null = $state(null);
	let dragging = $state(false);
	/** The avatar badges, which visitors may hide to see the tiles alone. */
	let showAvatars = $state(true);
	/** The bubble shows again each time the pin moves. */
	let popupOpen = $state(true);

	const viewSize = $derived({ width, height });
	const live = $derived(view !== null && width > 0 && height > 0);

	const pinned = $derived(
		place
			? layout.regions.find((region) => region.name.toLowerCase() === place.region.toLowerCase())
			: undefined
	);
	const pin = $derived(pinned && place ? placePoint(pinned, place) : null);

	function placeView(region: PlacedRegion, point: Point): View {
		return clampView(layout, viewSize, focusView(region, viewSize, point));
	}

	$effect(() => {
		if (view || width === 0 || height === 0) return;
		view = pinned && pin ? placeView(pinned, pin) : fitView(layout, viewSize);
	});

	/**
	 * A place picked on the map is already in view. Any other, from the search, a list or the
	 * browser's history, brings the map to it.
	 */
	let pickedHere: string | null = null;
	let shown: string | null = null;
	$effect(() => {
		const key = place && `${place.region}/${place.x}/${place.y}`;
		if (key === shown) return;
		shown = key;
		popupOpen = true;
		if (key !== pickedHere && view && pinned && pin) view = placeView(pinned, pin);
		pickedHere = null;
	});

	/** The close button goes with the bubble, so the map keeps the focus. */
	function closePopup() {
		viewport?.focus();
		if (onclear) onclear();
		else popupOpen = false;
	}

	// Without a measured viewport, the whole map with a margin, drawn to fit.
	const boxRect = $derived.by(() => {
		const current = view;
		return live && current
			? viewRect(viewSize, current)
			: [-CELL / 2, -CELL / 2, layout.width + CELL, layout.height + CELL];
	});
	// Before the first measure, as if the viewport were 1000 pixels wide.
	const scale = $derived.by(() => {
		const current = view;
		return live && current ? current.scale : 1000 / (layout.width + CELL);
	});
	const cellPixels = $derived(CELL * scale);
	/** Only the tiles in view load: a place asks for a handful, not the grid. */
	const visibleTiles = $derived.by(() => {
		const [left, top, width, height] = boxRect;
		return layout.tiles.filter(
			(tile) =>
				tile.left + CELL > left &&
				tile.left < left + width &&
				tile.top + CELL > top &&
				tile.top < top + height
		);
	});
	// Smaller on small cells, so a badge stays inside its region.
	const badge = $derived(Math.min(BADGE_PIXELS, cellPixels * 0.25) / scale);

	/**
	 * The bubble is HTML over the drawing, placed at the pin through custom properties: the CSP
	 * forbids style attributes, not styles set from a script.
	 */
	const atPin: Attachment<HTMLElement> = (element) => {
		const current = view;
		if (!pin || !current) return;
		const [left, top] = viewRect(viewSize, current);
		element.style.setProperty('--pin-x', `${(pin.x - left) * current.scale}px`);
		element.style.setProperty('--pin-y', `${(pin.y - top) * current.scale - PIN_PIXELS}px`);
	};

	function zoom(factor: number, point?: Point) {
		if (view) view = zoomView(layout, viewSize, view, factor, point);
	}

	function pan(dx: number, dy: number) {
		if (view) view = panView(layout, viewSize, view, dx, dy);
	}

	function showAll() {
		view = clampView(layout, viewSize, fitView(layout, viewSize));
	}

	function pointIn(event: MouseEvent): Point {
		const rect = viewport!.getBoundingClientRect();
		return { x: event.clientX - rect.left, y: event.clientY - rect.top };
	}

	/** The map point under a viewport point. */
	function mapPointAt(point: Point): Point {
		const [left, top] = viewRect(viewSize, view!);
		return { x: left + point.x / view!.scale, y: top + point.y / view!.scale };
	}

	/** With JavaScript, a click pins the point it lands on; the link is for a page without. */
	function pick(event: MouseEvent, region: PlacedRegion) {
		if (!live || !onpick || event.button !== 0 || event.metaKey || event.ctrlKey) return;
		event.preventDefault();
		const picked = placeAt(region, mapPointAt(pointIn(event)));
		pickedHere = `${picked.region}/${picked.x}/${picked.y}`;
		onpick(picked);
	}

	// Pointer gestures: one pointer drags the map, two pinch it. A press that barely moves stays a click.
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- read by the handlers only, never drawn.
	const pointers = new Map<number, Point>();
	let pressedAt: Point | null = null;
	let moved = false;

	/** The buttons over the map take their own clicks. */
	function onControls(event: Event): boolean {
		return event.target instanceof Element && event.target.closest('.controls, .avatars') !== null;
	}

	function onpointerdown(event: PointerEvent) {
		if ((event.pointerType === 'mouse' && event.button !== 0) || onControls(event)) return;
		pointers.set(event.pointerId, pointIn(event));
		pressedAt = pointIn(event);
		moved = false;
	}

	function onpointermove(event: PointerEvent) {
		const now = pointIn(event);
		const before = pointers.get(event.pointerId);
		if (!before) return;
		if (pointers.size === 1) {
			if (
				!moved &&
				pressedAt &&
				Math.hypot(now.x - pressedAt.x, now.y - pressedAt.y) < DRAG_THRESHOLD
			)
				return;
			if (!moved) {
				moved = true;
				dragging = true;
				viewport!.setPointerCapture(event.pointerId);
			}
			pan(now.x - before.x, now.y - before.y);
		} else if (pointers.size === 2) {
			const other = [...pointers.entries()].find(
				([pointerId]) => pointerId !== event.pointerId
			)?.[1];
			if (other) {
				moved = true;
				const spread = Math.hypot(before.x - other.x, before.y - other.y);
				const middle = { x: (now.x + other.x) / 2, y: (now.y + other.y) / 2 };
				zoom(Math.hypot(now.x - other.x, now.y - other.y) / spread, middle);
				pan(middle.x - (before.x + other.x) / 2, middle.y - (before.y + other.y) / 2);
			}
		}
		pointers.set(event.pointerId, now);
	}

	function onpointerup(event: PointerEvent) {
		pointers.delete(event.pointerId);
		if (pointers.size === 0) dragging = false;
	}

	/** A drag that ends over a region must not pin it. Links would also start a native drag: ondragstart stops that. */
	function onclickcapture(event: MouseEvent) {
		if (!moved) return;
		event.preventDefault();
		event.stopPropagation();
		moved = false;
	}

	/**
	 * The map fills the page, so the wheel always zooms. Svelte makes wheel handlers passive,
	 * which could not stop the page from scrolling: hence the listener.
	 */
	$effect(() => {
		const element = viewport;
		if (!element) return;
		const onwheel = (event: WheelEvent) => {
			event.preventDefault();
			const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
			zoom(Math.exp(-delta * 0.002), pointIn(event));
		};
		element.addEventListener('wheel', onwheel, { passive: false });
		return () => element.removeEventListener('wheel', onwheel);
	});

	function onkeydown(event: KeyboardEvent) {
		const actions: Record<string, () => void> = {
			ArrowLeft: () => pan(KEY_PAN_PIXELS, 0),
			ArrowRight: () => pan(-KEY_PAN_PIXELS, 0),
			ArrowUp: () => pan(0, KEY_PAN_PIXELS),
			ArrowDown: () => pan(0, -KEY_PAN_PIXELS),
			'+': () => zoom(ZOOM_STEP),
			'=': () => zoom(ZOOM_STEP),
			'-': () => zoom(1 / ZOOM_STEP),
			'0': showAll
		};
		const action = actions[event.key];
		if (!action || event.altKey || event.ctrlKey || event.metaKey) return;
		event.preventDefault();
		action();
	}
</script>

<div class="world-map">
	<!-- With JavaScript, the viewport is the widget: arrow keys and pointer gestures move the map. Without, it is a picture, and the region lists are the way in. -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div
		id="map"
		bind:this={viewport}
		bind:clientWidth={width}
		bind:clientHeight={height}
		class="viewport"
		class:dragging
		role={live ? 'application' : undefined}
		aria-roledescription={live ? m.map_role() : undefined}
		aria-label={live ? m.map_label() : undefined}
		aria-describedby={live ? `${id}-keys` : undefined}
		tabindex={live ? 0 : -1}
		{onpointerdown}
		{onpointermove}
		{onpointerup}
		onpointercancel={onpointerup}
		{onclickcapture}
		{onkeydown}
		ondragstart={(event) => event.preventDefault()}
	>
		<!-- The lists of regions are the readable equivalent, so the drawing stays out of the accessibility tree. -->
		<svg viewBox={boxRect.join(' ')} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
			<!-- The simulator's tiles: the terrain and what is built on it, seen from above. -->
			{#each visibleTiles as tile (tile.key)}
				<image href={tile.href} x={tile.left} y={tile.top} width={CELL} height={CELL} />
			{/each}
			{#each layout.regions as region (region.name)}
				{@const regionWidth = region.width * CELL}
				{@const regionHeight = region.height * CELL}
				<a href={regionPath(region.name)} tabindex="-1" onclick={(event) => pick(event, region)}>
					<!-- Invisible: the tiles meet edge to edge, as on Second Life's maps. -->
					<rect
						class="area"
						x={region.left}
						y={region.top}
						width={regionWidth}
						height={regionHeight}
					/>
					{#if showAvatars && region.avatars > 0}
						<circle
							class="badge"
							cx={region.left + regionWidth - badge * 1.6}
							cy={region.top + badge * 1.6}
							r={badge}
						/>
						{#if cellPixels >= COUNT_MIN_CELL_PIXELS}
							<text
								class="count"
								x={region.left + regionWidth - badge * 1.6}
								y={region.top + badge * 1.6}
								font-size={badge * 1.2}
							>
								{region.avatars}
							</text>
						{/if}
					{/if}
				</a>
			{/each}
			{#if pin}
				<!-- A pin of a fixed size on screen, its tip on the place. -->
				<g class="pin" transform="translate({pin.x} {pin.y}) scale({PIN_PIXELS / scale / 36})">
					<path d="M0 0 C-4 -10 -13 -16 -13 -24 A13 13 0 1 1 13 -24 C13 -16 4 -10 0 0 Z" />
					<circle cx="0" cy="-24" r="5" />
				</g>
			{/if}
		</svg>

		{#if live}
			<div class="controls">
				<button
					class="control"
					type="button"
					aria-label={m.map_zoom_in()}
					onclick={() => zoom(ZOOM_STEP)}
				>
					+
				</button>
				<button
					class="control"
					type="button"
					aria-label={m.map_zoom_out()}
					onclick={() => zoom(1 / ZOOM_STEP)}
				>
					−
				</button>
			</div>
			<button
				class="avatars"
				type="button"
				aria-pressed={showAvatars}
				onclick={() => (showAvatars = !showAvatars)}
			>
				{m.map_avatars()}
			</button>
		{/if}
	</div>

	{#if live}
		<p id="{id}-keys" class="visually-hidden">{m.map_keys()}</p>
	{/if}

	<!-- Outside the viewport, so its links read as links and not as part of the drawing. -->
	{#if live && place && pin && popup && popupOpen}
		<div class="popup" role="group" aria-label={place.region} {@attach atPin}>
			<button class="close" type="button" aria-label={m.popup_close()} onclick={closePopup}>
				×
			</button>
			{@render popup(place)}
		</div>
	{/if}
</div>

<style>
	.world-map {
		position: relative;
		height: 100%;
		overflow: hidden;
	}

	/* The sea around and between the regions, in the colour of the simulator's water tiles. */
	.viewport {
		position: absolute;
		inset: 0;
		overflow: hidden;
		background: #1d475f;
		cursor: grab;
		touch-action: none;
		user-select: none;
	}

	.viewport.dragging {
		cursor: grabbing;
	}

	.viewport:focus-visible {
		outline-offset: calc(-1 * var(--focus-width));
	}

	svg {
		display: block;
		width: 100%;
		height: 100%;
	}

	/* The click target of a region, over its tiles. */
	.area {
		fill: transparent;
	}

	.badge {
		fill: var(--color-accent);
		stroke: var(--color-surface);
		stroke-width: 1.5px;
		vector-effect: non-scaling-stroke;
	}

	.count {
		fill: var(--color-on-accent);
		font-weight: 600;
		text-anchor: middle;
		dominant-baseline: central;
	}

	.pin {
		pointer-events: none;
	}

	.pin path {
		fill: var(--color-accent);
		stroke: #fff;
		stroke-width: 2px;
		vector-effect: non-scaling-stroke;
	}

	.pin circle {
		fill: #fff;
	}

	.controls {
		position: absolute;
		top: var(--space-3);
		right: var(--space-3);
		display: grid;
		gap: var(--space-1);
	}

	.control {
		display: grid;
		place-items: center;
		width: var(--target-size);
		height: var(--target-size);
		padding: 0;
		border: var(--border-width) solid var(--color-border-subtle);
		border-radius: var(--radius-small);
		background: var(--color-surface);
		color: var(--color-text);
		font-size: 1.25rem;
		font-weight: 700;
		line-height: 1;
		cursor: pointer;
	}

	.control:hover {
		border-color: var(--color-border);
	}

	/* Beside the zoom buttons, clear of the panel on the left or, on a phone, at the foot. */
	.avatars {
		position: absolute;
		top: var(--space-3);
		right: calc(var(--space-3) + var(--target-size) + var(--space-2));
		display: inline-flex;
		gap: var(--space-2);
		align-items: center;
		min-height: var(--target-size);
		padding: var(--space-1) var(--space-3);
		border: var(--border-width) solid var(--color-border-subtle);
		border-radius: var(--radius-round);
		background: var(--color-surface);
		color: var(--color-text-muted);
		font-size: var(--font-size-small);
		font-weight: 600;
		cursor: pointer;
	}

	/* The badge's own dot: filled when the badges show, hollow when they are hidden. */
	.avatars::before {
		content: '';
		width: 0.625rem;
		height: 0.625rem;
		border: 2px solid var(--color-accent);
		border-radius: var(--radius-round);
	}

	.avatars[aria-pressed='true'] {
		color: var(--color-text);
	}

	.avatars[aria-pressed='true']::before {
		background: var(--color-accent);
	}

	.avatars:hover {
		border-color: var(--color-border);
	}

	/* Above the pin, its arrow pointing at it. */
	.popup {
		position: absolute;
		left: var(--pin-x);
		top: var(--pin-y);
		z-index: 1;
		display: grid;
		gap: var(--space-2);
		width: max-content;
		max-width: min(16rem, calc(100% - 2 * var(--space-3)));
		padding: var(--space-3) var(--space-4) var(--space-4);
		border: var(--border-width) solid var(--color-border-subtle);
		border-radius: var(--radius-small);
		background: var(--color-surface);
		box-shadow: 0 4px 16px rgb(0 0 0 / 0.3);
		translate: -50% calc(-100% - var(--space-3));
	}

	.popup::after {
		content: '';
		position: absolute;
		left: 50%;
		bottom: calc(-1 * var(--space-2));
		width: var(--space-4);
		height: var(--space-4);
		border-right: var(--border-width) solid var(--color-border-subtle);
		border-bottom: var(--border-width) solid var(--color-border-subtle);
		background: var(--color-surface);
		translate: -50% 0;
		rotate: 45deg;
	}

	.close {
		position: absolute;
		top: 0;
		right: 0;
		display: grid;
		place-items: center;
		width: 2rem;
		height: 2rem;
		padding: 0;
		border: 0;
		background: none;
		color: var(--color-text-muted);
		font-size: 1.25rem;
		line-height: 1;
		cursor: pointer;
	}

	.close:hover {
		color: var(--color-text);
	}
</style>
