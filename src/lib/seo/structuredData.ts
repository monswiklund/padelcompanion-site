const SITE_URL = 'https://padelcompanion.se';
const SITE_NAME = 'Padel Companion';
const APP_ICON_URL = `${SITE_URL}/assets/app-icon.jpeg`;
const APP_STORE_URL = 'https://apps.apple.com/se/app/padel-companion/id6755152442';

const CREATOR = {
	'@type': 'Organization',
	name: SITE_NAME,
	url: `${SITE_URL}/`,
	logo: APP_ICON_URL
};

export interface BreadcrumbItem {
	name: string;
	url: string;
}

export interface ModeJsonLdOptions {
	name: string;
	description: string;
	url: string;
	featureList: string[];
}

export interface FaqJsonLdItem {
	question: string;
	answer: string;
}

/**
 * Serialize JSON-LD safely for embedding inside a `<script type="application/ld+json">` tag.
 */
export function serializeJsonLd(
	data: Record<string, unknown> | Array<Record<string, unknown>>
): string {
	return JSON.stringify(data).replace(/</g, '\\u003c');
}

export function buildBreadcrumbJsonLd(items: BreadcrumbItem[]): Record<string, unknown> {
	return {
		'@context': 'https://schema.org',
		'@type': 'BreadcrumbList',
		itemListElement: items.map((item, index) => ({
			'@type': 'ListItem',
			position: index + 1,
			name: item.name,
			item: item.url
		}))
	};
}

export function buildFaqJsonLd(items: FaqJsonLdItem[]): Record<string, unknown> {
	return {
		'@context': 'https://schema.org',
		'@type': 'FAQPage',
		mainEntity: items.map((item) => ({
			'@type': 'Question',
			name: item.question,
			acceptedAnswer: {
				'@type': 'Answer',
				text: item.answer
			}
		}))
	};
}

export function buildModeJsonLd(opts: ModeJsonLdOptions): Record<string, unknown> {
	return {
		'@context': 'https://schema.org',
		'@type': 'WebApplication',
		name: opts.name,
		description: opts.description,
		url: opts.url,
		applicationCategory: 'SportsApplication',
		applicationSubCategory: 'Browser Utility',
		operatingSystem: 'Any',
		browserRequirements: 'Requires JavaScript and a modern web browser',
		isAccessibleForFree: true,
		inLanguage: 'en',
		image: APP_ICON_URL,
		featureList: opts.featureList,
		offers: {
			'@type': 'Offer',
			price: '0',
			priceCurrency: 'EUR'
		},
		creator: CREATOR,
		isPartOf: {
			'@type': 'WebSite',
			name: SITE_NAME,
			url: `${SITE_URL}/`
		}
	};
}

export function buildHomeJsonLd(): Array<Record<string, unknown>> {
	return [
		{
			'@context': 'https://schema.org',
			'@type': 'WebSite',
			name: SITE_NAME,
			url: `${SITE_URL}/`,
			description:
				'Free browser-based padel tournament generator for Americano, Mexicano, Winners Court, Division, and Knockout Bracket formats, plus the iPhone and Apple Watch companion app.',
			inLanguage: 'en',
			publisher: CREATOR
		},
		buildModeJsonLd({
			name: 'Padel Companion Tournament Generator',
			description:
				'Free browser padel tournament generator supporting Americano, Mexicano, Winners Court, Division & Playoffs, and Knockout Bracket formats with live QR scoreboards and offline storage.',
			url: `${SITE_URL}/tournament/generator/`,
			featureList: [
				'Americano and Mexicano round scheduling for 4 to 32 players',
				'Winners Court live ladder with automatic court promotion',
				'Division & Playoffs league groups and seeded finals',
				'Single, dual, and double elimination knockout brackets',
				'Live QR code scoreboards and TV display view',
				'Offline-ready local browser storage with no account required'
			]
		}),
		{
			'@context': 'https://schema.org',
			'@type': 'SoftwareApplication',
			name: 'Padel Companion for iPhone & Apple Watch',
			description:
				'Track padel matches directly from your Apple Watch and iPhone, sync live scores, and keep personal match statistics.',
			operatingSystem: 'iOS, watchOS',
			applicationCategory: 'SportsApplication',
			url: APP_STORE_URL,
			downloadUrl: APP_STORE_URL,
			installUrl: APP_STORE_URL,
			sameAs: APP_STORE_URL,
			image: APP_ICON_URL,
			isAccessibleForFree: true,
			offers: {
				'@type': 'Offer',
				price: '0',
				priceCurrency: 'EUR'
			},
			author: CREATOR
		},
		buildFaqJsonLd([
			{
				question: 'Do I need an account to run a padel tournament on Padel Companion?',
				answer:
					'No. The browser tournament generator is completely free with no account required, and stores your tournament progress locally so it also works offline.'
			},
			{
				question: 'Which padel tournament formats are supported?',
				answer:
					'Padel Companion supports Americano, Mexicano, Fixed Teams, Winners Court, Division & Playoffs, and Single/Dual/Double Elimination Knockout Brackets.'
			},
			{
				question: 'Can players follow live scores on their phones?',
				answer:
					'Yes. Organizers can share a live QR scoreboard link so players can view court assignments, standings, and submit or follow scores from any phone or TV screen.'
			},
			{
				question: 'What does the iPhone and Apple Watch app do?',
				answer:
					'The iOS and watchOS companion app lets you score individual matches right from your wrist on Apple Watch and sync personal match history and stats to your iPhone.'
			}
		])
	];
}
