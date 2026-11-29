<script lang="ts">
	import { page } from '$app/stores';
	import { initTheme, toggleTheme } from '$lib/shared/theme';
	import Icons from '$lib/components/Icons.svelte';
	import {
		getLastTournamentRoute,
		isRememberedTournamentRoute,
		rememberTournamentRoute
	} from '$lib/tournament/navigation';
	import { fade } from 'svelte/transition';

	let isNavOpen = $state(false);
	let theme = $state<'dark' | 'light'>('light');
	let tournamentLink = $state('/tournament/generator');

	const navItems = [
		{ href: '/tournament/generator', label: 'Generator' },
		{ href: '/tournament/history', label: 'History' },
		{ href: '/support', label: 'Rules & support' }
	];

	$effect(() => {
		theme = initTheme();
		tournamentLink = getLastTournamentRoute();
	});

	$effect(() => {
		const pathname = $page.url.pathname;
		if (isRememberedTournamentRoute(pathname)) {
			rememberTournamentRoute(pathname);
			tournamentLink = pathname;
		}
	});

	function handleToggleTheme() {
		theme = toggleTheme();
		window.dispatchEvent(new CustomEvent('themeChanged', { detail: { theme } }));
	}

	function closeNav() {
		isNavOpen = false;
	}

	function isCurrent(href: string) {
		const pathname = String($page.url.pathname);
		const normalizedPath = pathname === '/' ? pathname : pathname.replace(/\/+$/, '');
		const normalizedHref = href === '/' ? href : href.replace(/\/+$/, '');
		return href === '/tournament/generator'
			? normalizedPath.startsWith('/tournament/') && normalizedPath !== '/tournament/history'
			: normalizedPath === normalizedHref;
	}

	const isInTournamentApp = $derived.by(() => {
		const normalizedPath = String($page.url.pathname).replace(/\/+$/, '');
		return normalizedPath.startsWith('/tournament/') && normalizedPath !== '/tournament/history';
	});
</script>

<svelte:window onkeydown={(event) => event.key === 'Escape' && closeNav()} />
<header class="fixed inset-x-0 top-0 z-[500] border-b border-border bg-card text-foreground">
	<div class="page-shell flex h-[4.5rem] items-center justify-between gap-4">
		<a
			href="/"
			class="flex min-h-11 shrink-0 items-center gap-2.5 font-semibold tracking-tight"
			onclick={closeNav}
		>
			<span class="brand-court" aria-hidden="true"><i></i></span>
			<span class="brand-word">Padel Companion</span>
		</a>
		<nav aria-label="Primary navigation" class="hidden items-center gap-1 md:flex">
			{#each navItems as item}
				<a
					href={item.href}
					aria-current={isCurrent(item.href) ? 'page' : undefined}
					class="flex min-h-11 items-center rounded-xl px-4 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted aria-[current=page]:bg-mint aria-[current=page]:text-foreground"
					>{item.label}</a
				>
			{/each}
		</nav>
		<div class="flex items-center gap-2">
			<button
				type="button"
				class="grid h-11 w-11 place-items-center text-muted-foreground hover:bg-muted"
				onclick={handleToggleTheme}
				aria-label={theme === 'dark' ? 'Use light theme' : 'Use dark theme'}
				><Icons name={theme === 'dark' ? 'moon' : 'sun'} size={18} /></button
			>
			{#if !isInTournamentApp}
				<a
					href={tournamentLink}
					class="hidden min-h-11 items-center rounded-xl bg-accent px-4 text-sm font-semibold text-accent-foreground lg:flex"
					>Open tournament <span aria-hidden="true" class="ml-3"
						><Icons name="arrow-up-right" size={16} /></span
					></a
				>
			{/if}
			<button
				type="button"
				class="min-h-11 px-2 text-sm font-semibold md:hidden"
				onclick={() => (isNavOpen = !isNavOpen)}
				aria-controls="mobile-navigation"
				aria-expanded={isNavOpen}>{isNavOpen ? 'Close' : 'Menu'}</button
			>
		</div>
	</div>
	{#if isNavOpen}
		<nav
			id="mobile-navigation"
			aria-label="Mobile navigation"
			transition:fade={{ duration: 150 }}
			class="page-shell border-t border-border py-4 md:hidden"
		>
			<a
				href="/"
				class="flex min-h-12 items-center rounded-xl px-4 text-sm hover:bg-muted"
				onclick={closeNav}>Home</a
			>
			{#each navItems as item}
				<a
					href={item.href}
					aria-current={isCurrent(item.href) ? 'page' : undefined}
					class="flex min-h-12 items-center rounded-xl px-4 text-sm hover:bg-muted aria-[current=page]:bg-mint"
					onclick={closeNav}>{item.label}</a
				>
			{/each}
		</nav>
	{/if}
</header>

<style>
	.brand-word {
		font: 700 clamp(1.35rem, 2vw, 1.75rem)/1 var(--font-display);
		letter-spacing: -0.025em;
		text-transform: uppercase;
	}
	.brand-court {
		width: 2.35rem;
		height: 1.8rem;
		position: relative;
		background: var(--court-blue);
		border: 3px solid var(--court-blue);
		border-radius: 0.22rem;
		outline: 1px solid var(--court-white);
		outline-offset: -4px;
	}
	.brand-court::before,
	.brand-court::after {
		content: '';
		position: absolute;
		background: var(--court-white);
	}
	.brand-court::before {
		left: 50%;
		height: 100%;
		width: 1px;
	}
	.brand-court::after {
		inset: 49% 15% auto;
		height: 1px;
	}
	.brand-court i {
		position: absolute;
		width: 0.5rem;
		height: 0.5rem;
		right: 13%;
		top: 14%;
		background: var(--ball);
		border-radius: 50%;
		z-index: 1;
	}
</style>
