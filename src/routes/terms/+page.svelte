<script lang="ts">
	import { onMount } from 'svelte';
	import { buildBreadcrumbJsonLd, serializeJsonLd } from '$lib/seo/structuredData';

	const breadcrumbJsonLd = buildBreadcrumbJsonLd([
		{ name: 'Home', url: 'https://padelcompanion.se/' },
		{ name: 'Terms of Service', url: 'https://padelcompanion.se/terms/' }
	]);

	onMount(() => {
		window.scrollTo(0, 0);
	});
</script>

<svelte:head>
	<title>Terms of Service | Padel Companion</title>
	<meta
		name="description"
		content="Read the Padel Companion terms of service for web and mobile app usage, accounts, subscriptions, and legal terms."
	/>
	<link rel="canonical" href="https://padelcompanion.se/terms/" />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="Padel Companion" />
	<meta property="og:locale" content="en_US" />
	<meta property="og:url" content="https://padelcompanion.se/terms/" />
	<meta property="og:title" content="Terms of Service | Padel Companion" />
	<meta
		property="og:description"
		content="Read the Padel Companion terms of service for app usage, accounts, subscriptions, and legal terms."
	/>
	<meta property="og:image" content="https://padelcompanion.se/assets/app-icon.jpeg" />
	<meta property="og:image:alt" content="Padel Companion app icon" />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content="Terms of Service | Padel Companion" />
	<meta
		name="twitter:description"
		content="Read the Padel Companion terms of service for app usage, accounts, subscriptions, and legal terms."
	/>
	<meta name="twitter:image" content="https://padelcompanion.se/assets/app-icon.jpeg" />
	<meta name="twitter:image:alt" content="Padel Companion app icon" />
	{@html '<script type="application/ld+json">' + serializeJsonLd(breadcrumbJsonLd) + '<' + '/script>'}
</svelte:head>

<div class="min-h-dvh py-16 lg:py-24">
	<div class="mx-auto max-w-4xl px-5 sm:px-8">
		<article class="prose broadcast-panel animate-fade-in-up p-6 sm:p-10 lg:p-14">
			<span class="production-label mb-5 text-accent-ink">Legal transmission / terms</span>
			<h1 class="mb-2 font-display text-4xl font-semibold text-foreground md:text-5xl">
				Terms of Service
			</h1>
			<p class="mb-12 text-muted-foreground">Last updated: November 27, 2025</p>

			<section class="mb-10">
				<h2 class="mb-4 font-display text-2xl font-bold text-foreground">1. Agreement to Terms</h2>
				<p class="leading-relaxed text-muted-foreground">
					By accessing or using Padel Companion, you agree to be bound by these Terms of Service. If
					you disagree with any part of the terms, you may not access the service.
				</p>
			</section>

			<section class="mb-10">
				<h2 class="mb-4 font-display text-2xl font-bold text-foreground">2. Accounts</h2>
				<p class="leading-relaxed text-muted-foreground">
					When you create an account with us, you must provide us with information that is accurate,
					complete, and current at all times. Failure to do so constitutes a breach of the Terms,
					which may result in immediate termination of your account on our Service.
				</p>
			</section>

			<section class="mb-10">
				<h2 class="mb-4 font-display text-2xl font-bold text-foreground">3. Subscriptions</h2>
				<p class="leading-relaxed text-muted-foreground">
					Some parts of the Service are billed on a subscription basis ("Subscription(s)"). You will
					be billed in advance on a recurring and periodic basis (such as monthly or annually).
					Subscriptions are managed via your Apple ID or Google Play account settings.
				</p>
			</section>

			<section class="mb-10">
				<h2 class="mb-4 font-display text-2xl font-bold text-foreground">
					4. Intellectual Property
				</h2>
				<p class="leading-relaxed text-muted-foreground">
					The Service and its original content, features, and functionality are and will remain the
					exclusive property of Padel Companion and its licensors.
				</p>
			</section>

			<section class="mb-10">
				<h2 class="mb-4 font-display text-2xl font-bold text-foreground">5. Termination</h2>
				<p class="leading-relaxed text-muted-foreground">
					We may terminate or suspend your account immediately, without prior notice or liability,
					for any reason whatsoever, including without limitation if you breach the Terms.
				</p>
			</section>

			<section class="mb-10">
				<h2 class="mb-4 font-display text-2xl font-bold text-foreground">
					6. Limitation of Liability
				</h2>
				<p class="leading-relaxed text-muted-foreground">
					In no event shall Padel Companion, nor its directors, employees, partners, agents,
					suppliers, or affiliates, be liable for any indirect, incidental, special, consequential
					or punitive damages, including without limitation, loss of profits, data, use, goodwill,
					or other intangible losses, resulting from your access to or use of or inability to access
					or use the Service.
				</p>
			</section>

			<section class="mb-10">
				<h2 class="mb-4 font-display text-2xl font-bold text-foreground">7. Governing Law</h2>
				<p class="leading-relaxed text-muted-foreground">
					These Terms shall be governed and construed in accordance with the laws of Sweden, without
					regard to its conflict of law provisions.
				</p>
			</section>

			<section class="mb-10">
				<h2 class="mb-4 font-display text-2xl font-bold text-foreground">8. Changes</h2>
				<p class="leading-relaxed text-muted-foreground">
					We reserve the right, at our sole discretion, to modify or replace these Terms at any
					time.
				</p>
			</section>

			<section class="mb-10">
				<h2 class="mb-4 font-display text-2xl font-bold text-foreground">9. Contact Us</h2>
				<p class="mb-4 leading-relaxed text-muted-foreground">
					If you have any questions about these Terms, please contact us at:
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
