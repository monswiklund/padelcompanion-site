// Shared theme utilities used across every route.

const STORAGE_KEY = 'padelcompanion-theme';

type Theme = 'dark' | 'light';

export function initTheme(): Theme {
	const saved = localStorage.getItem(STORAGE_KEY);
	const isDark = saved === 'dark';
	document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');

	return isDark ? 'dark' : 'light';
}

export function toggleTheme(): Theme {
	const current = document.documentElement.getAttribute('data-theme');
	const next: Theme = current === 'dark' ? 'light' : 'dark';
	document.documentElement.setAttribute('data-theme', next);
	localStorage.setItem(STORAGE_KEY, next);
	return next;
}

export function getTheme(): Theme {
	return (document.documentElement.getAttribute('data-theme') as Theme) || 'light';
}

export function updateThemeIcon(button: HTMLElement | null, theme: Theme): void {
	if (!button) return;
	const icon = button.querySelector('.theme-icon');
	if (icon) {
		icon.textContent = theme === 'dark' ? '🌙' : '☀️';
	}
}
