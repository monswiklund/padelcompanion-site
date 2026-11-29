<script lang="ts">
	import TournamentNav from '$lib/components/tournament/TournamentNav.svelte';
	import HistorySection from '$lib/components/tournament/HistorySection.svelte';
	import { onMount } from 'svelte';
	import { fade } from 'svelte/transition';
	import { buildBreadcrumbJsonLd, serializeJsonLd } from '$lib/seo/structuredData';

	const breadcrumbJsonLd = buildBreadcrumbJsonLd([
		{ name: 'Home', url: 'https://padelcompanion.se/' },
		{ name: 'Tournament', url: 'https://padelcompanion.se/tournament/' },
		{ name: 'Tournament History', url: 'https://padelcompanion.se/tournament/history/' }
	]);

	onMount(() => {
		window.scrollTo({ top: 0, behavior: 'instant' });
	});
</script>

<svelte:head>
	<title>Tournament History | Padel Companion</title>
	<meta
		name="description"
		content="View, resume, export, and manage your saved padel tournaments locally or via cloud sync in Padel Companion."
	/>
	<link rel="canonical" href="https://padelcompanion.se/tournament/history/" />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="Padel Companion" />
	<meta property="og:locale" content="en_US" />
	<meta property="og:url" content="https://padelcompanion.se/tournament/history/" />
	<meta property="og:title" content="Tournament History | Padel Companion" />
	<meta
		property="og:description"
		content="View, resume, export, and manage your saved padel tournaments locally or via cloud sync in Padel Companion."
	/>
	<meta property="og:image" content="https://padelcompanion.se/assets/app-icon.jpeg" />
	<meta property="og:image:alt" content="Padel Companion app icon" />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content="Tournament History | Padel Companion" />
	<meta
		name="twitter:description"
		content="View, resume, export, and manage your saved padel tournaments locally or via cloud sync in Padel Companion."
	/>
	<meta name="twitter:image" content="https://padelcompanion.se/assets/app-icon.jpeg" />
	<meta name="twitter:image:alt" content="Padel Companion app icon" />
	{@html '<script type="application/ld+json">' + serializeJsonLd(breadcrumbJsonLd) + '<' + '/script>'}
</svelte:head>

<div class="relative min-h-[70dvh] bg-background pb-24 font-sans text-foreground">
	<TournamentNav />

	<div
		class="relative z-10 mx-auto max-w-[1200px] px-4 pt-10 sm:px-6 lg:px-10 lg:pt-12"
		in:fade={{ duration: 240 }}
	>
		<div>
			<HistorySection standalone />
		</div>
	</div>
</div>
