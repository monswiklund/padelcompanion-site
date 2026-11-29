<script lang="ts">
	import { onMount } from 'svelte';
	import { buildBreadcrumbJsonLd, serializeJsonLd } from '$lib/seo/structuredData';

	const breadcrumbJsonLd = buildBreadcrumbJsonLd([
		{ name: 'Home', url: 'https://padelcompanion.se/' },
		{ name: 'Privacy Policy', url: 'https://padelcompanion.se/privacy/' }
	]);

	onMount(() => {
		window.scrollTo(0, 0);
	});
</script>

<svelte:head>
	<title>Privacy Policy | Padel Companion</title>
	<meta
		name="description"
		content="Read the Padel Companion privacy policy for app data, local browser storage, analytics, subscriptions, and account deletion."
	/>
	<link rel="canonical" href="https://padelcompanion.se/privacy/" />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="Padel Companion" />
	<meta property="og:locale" content="en_US" />
	<meta property="og:url" content="https://padelcompanion.se/privacy/" />
	<meta property="og:title" content="Privacy Policy | Padel Companion" />
	<meta
		property="og:description"
		content="Read the Padel Companion privacy policy for app data, analytics, subscriptions, and account deletion."
	/>
	<meta property="og:image" content="https://padelcompanion.se/assets/app-icon.jpeg" />
	<meta property="og:image:alt" content="Padel Companion app icon" />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content="Privacy Policy | Padel Companion" />
	<meta
		name="twitter:description"
		content="Read the Padel Companion privacy policy for app data, analytics, subscriptions, and account deletion."
	/>
	<meta name="twitter:image" content="https://padelcompanion.se/assets/app-icon.jpeg" />
	<meta name="twitter:image:alt" content="Padel Companion app icon" />
	{@html '<script type="application/ld+json">' + serializeJsonLd(breadcrumbJsonLd) + '<' + '/script>'}
</svelte:head>

<div class="min-h-dvh py-16 lg:py-24">
	<div class="mx-auto max-w-4xl px-5 sm:px-8">
		<article class="prose broadcast-panel animate-fade-in-up p-6 sm:p-10 lg:p-14">
			<span class="production-label mb-5 text-accent-ink">Legal transmission / privacy</span>
			<h1 class="mb-2 font-display text-4xl font-semibold text-foreground md:text-5xl">
				Privacy Policy
			</h1>
			<p class="mb-12 text-muted-foreground">Last updated: November 27, 2025</p>

			<section class="mb-10">
				<h2 class="mb-4 font-display text-2xl font-bold text-foreground">Introduction</h2>
				<p class="leading-relaxed text-muted-foreground">
					Padel Companion ("we," "our," or "us") is committed to protecting your privacy. This
					Privacy Policy explains how we collect, use, disclose, and safeguard your information when
					you use our mobile application (the "App").
				</p>
			</section>

			<section class="mb-10">
				<h2 class="mb-4 font-display text-2xl font-bold text-foreground">Information We Collect</h2>
				<h3 class="mb-3 font-display text-xl font-semibold text-foreground">Personal Data</h3>
				<p class="mb-4 leading-relaxed text-muted-foreground">
					We may collect personally identifiable information that you voluntarily provide to us when
					you register with the App, such as:
				</p>
				<ul class="mb-6 list-inside list-disc space-y-2 pl-4 text-muted-foreground">
					<li>Name / Display Name</li>
					<li>Email address</li>
					<li>Profile information</li>
				</ul>

				<h3 class="mb-3 font-display text-xl font-semibold text-foreground">Usage Data</h3>
				<p class="mb-4 leading-relaxed text-muted-foreground">
					We automatically collect certain information when you access the App, including:
				</p>
				<ul class="list-inside list-disc space-y-2 pl-4 text-muted-foreground">
					<li>Device type and operating system</li>
					<li>App usage statistics (e.g., match scores, game modes played)</li>
					<li>Crash reports and performance data</li>
				</ul>
			</section>

			<section class="mb-10">
				<h2 class="mb-4 font-display text-2xl font-bold text-foreground">
					How We Use Your Information
				</h2>
				<p class="mb-4 leading-relaxed text-muted-foreground">
					We use the information we collect to:
				</p>
				<ul class="list-inside list-disc space-y-2 pl-4 text-muted-foreground">
					<li>Create and manage your account</li>
					<li>Provide and improve the App's functionality (e.g., syncing scores across devices)</li>
					<li>Process in-app purchases and subscriptions</li>
					<li>Respond to your support requests</li>
					<li>Monitor and analyze usage and trends to improve user experience</li>
				</ul>
			</section>

			<section class="mb-10">
				<h2 class="mb-4 font-display text-2xl font-bold text-foreground">Third-Party Services</h2>
				<p class="mb-4 leading-relaxed text-muted-foreground">
					We use the following third-party services which may collect information used to identify
					you:
				</p>
				<ul class="list-inside list-disc space-y-3 pl-4 text-muted-foreground">
					<li>
						<strong class="font-display text-foreground">Google Firebase:</strong> For authentication,
						database (Firestore), cloud functions, and analytics.
					</li>
					<li>
						<strong class="font-display text-foreground">RevenueCat:</strong> For managing in-app subscriptions
						and purchases.
					</li>
					<li>
						<strong class="font-display text-foreground">Simple Analytics:</strong> For privacy-friendly
						website analytics. Simple Analytics does not use cookies, does not collect personal information,
						and does not track users.
					</li>
				</ul>
			</section>

			<section class="mb-10">
				<h2 class="mb-4 font-display text-2xl font-bold text-foreground">Data Retention</h2>
				<p class="leading-relaxed text-muted-foreground">
					We retain your personal information only for as long as is necessary for the purposes set
					out in this Privacy Policy. You can request deletion of your account and data at any time.
				</p>
			</section>

			<section class="mb-10">
				<h2 class="mb-4 font-display text-2xl font-bold text-foreground">Your Rights</h2>
				<p class="mb-4 leading-relaxed text-muted-foreground">You have the right to:</p>
				<ul class="list-inside list-disc space-y-2 pl-4 text-muted-foreground">
					<li>Access the personal data we hold about you</li>
					<li>Request correction of inaccurate data</li>
					<li>Request deletion of your account and all associated data</li>
				</ul>
			</section>

			<section class="mb-10">
				<h2 class="mb-4 font-display text-2xl font-bold text-foreground">
					Changes to This Privacy Policy
				</h2>
				<p class="leading-relaxed text-muted-foreground">
					We may update our Privacy Policy from time to time. We will notify you of any changes by
					posting the new Privacy Policy on this page.
				</p>
			</section>

			<section class="mb-10">
				<h2 class="mb-4 font-display text-2xl font-bold text-foreground">Contact Us</h2>
				<p class="mb-4 leading-relaxed text-muted-foreground">
					If you have any questions about this Privacy Policy, please contact us at:
				</p>
				<p>
					<a
						href="mailto:wiklund.labs@gmail.com"
						class="inline-flex min-h-[44px] items-center font-semibold text-accent-ink transition-colors hover:text-accent-light"
					>
						wiklund.labs@gmail.com
					</a>
				</p>
			</section>
		</article>
	</div>
</div>
