import { mount, unmount } from 'svelte';
import Icons from '$lib/components/Icons.svelte';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * Merge Tailwind classes with clsx
 */
export function cn(...inputs: ClassValue[]) {
	return twMerge(clsx(inputs));
}

/**
 * Shuffle an array in place using Fisher-Yates algorithm
 */
export function shuffleArray<T>(array: T[]): T[] {
	for (let i = array.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[array[i], array[j]] = [array[j], array[i]];
	}
	return array;
}

type ToastType = 'default' | 'success' | 'error' | 'warning' | 'info';

interface ToastOptions {
	type?: ToastType;
	duration?: number;
	dismissible?: boolean;
}

let removeActiveToast: (() => void) | undefined;

/**
 * Show a toast notification
 */
export function showToast(message: string, options: ToastOptions | number | string = {}): void {
	let type: ToastType = 'default';
	let duration: number | undefined;
	let dismissible: boolean | undefined;

	// Legacy support: showToast(msg, duration) or showToast(msg, type)
	if (typeof options === 'number') {
		duration = options;
	} else if (typeof options === 'string') {
		type = options as ToastType;
	} else if (typeof options === 'object') {
		type = options.type ?? 'default';
		duration = options.duration;
		dismissible = options.dismissible;
	}

	// Smart defaults per type
	const defaults: Record<ToastType, { duration: number; dismissible: boolean }> = {
		success: { duration: 2500, dismissible: false },
		info: { duration: 3000, dismissible: false },
		warning: { duration: 5000, dismissible: true },
		error: { duration: 6000, dismissible: true },
		default: { duration: 3000, dismissible: false }
	};

	const typeDefaults = defaults[type] || defaults.default;
	duration = duration ?? typeDefaults.duration;
	dismissible = dismissible ?? typeDefaults.dismissible;

	// Remove existing toast
	removeActiveToast?.();

	// Type icons
	const icons = {
		success: 'check',
		error: 'x',
		warning: 'warning',
		info: 'info',
		default: null
	} as const;

	// Create toast element
	const toast = document.createElement('div');
	toast.className = `toast ${type}`;

	// Correct ARIA: error = alert (assertive), others = status (polite)
	if (type === 'error') {
		toast.setAttribute('role', 'alert');
		toast.setAttribute('aria-live', 'assertive');
	} else {
		toast.setAttribute('role', 'status');
		toast.setAttribute('aria-live', 'polite');
	}

	// Build content with textContent (XSS-safe)
	const mountedIcons: ReturnType<typeof mount>[] = [];
	const icon = icons[type];
	if (icon) {
		const iconSpan = document.createElement('span');
		iconSpan.className = 'toast-icon';
		mountedIcons.push(mount(Icons, { target: iconSpan, props: { name: icon, size: 20 } }));
		toast.appendChild(iconSpan);
	}

	const messageSpan = document.createElement('span');
	messageSpan.className = 'toast-message';
	messageSpan.textContent = message;
	toast.appendChild(messageSpan);

	let autoTimer: ReturnType<typeof setTimeout> | undefined;
	let removalTimer: ReturnType<typeof setTimeout> | undefined;
	const remove = () => {
		clearTimeout(showTimer);
		clearTimeout(autoTimer);
		clearTimeout(removalTimer);
		document.removeEventListener('keydown', handleKeydown);
		for (const component of mountedIcons) void unmount(component);
		toast.remove();
		if (removeActiveToast === remove) removeActiveToast = undefined;
	};
	const dismiss = () => {
		clearTimeout(showTimer);
		clearTimeout(autoTimer);
		document.removeEventListener('keydown', handleKeydown);
		toast.classList.remove('visible');
		removalTimer ??= setTimeout(remove, 300);
	};
	removeActiveToast = remove;

	// Close button for dismissible toasts
	if (dismissible) {
		const closeBtn = document.createElement('button');
		closeBtn.className = 'toast-close';
		closeBtn.setAttribute('aria-label', 'Close notification');
		mountedIcons.push(mount(Icons, { target: closeBtn, props: { name: 'x', size: 16 } }));
		closeBtn.addEventListener('click', dismiss);
		toast.appendChild(closeBtn);
	}

	// Progress bar
	if (duration > 0) {
		const progressBar = document.createElement('div');
		progressBar.className = 'toast-progress';
		progressBar.style.animationDuration = `${duration}ms`;
		toast.appendChild(progressBar);
	}

	document.body.appendChild(toast);

	// Keyboard support: Esc to dismiss
	const handleKeydown = (e: KeyboardEvent) => {
		if (e.key === 'Escape' && dismissible) {
			dismiss();
		}
	};
	if (dismissible) {
		document.addEventListener('keydown', handleKeydown);
	}

	// Show with animation
	const showTimer = setTimeout(() => toast.classList.add('visible'), 10);

	// Auto-dismiss (unless sticky: duration = 0)
	if (duration > 0) {
		autoTimer = setTimeout(dismiss, duration);
	}
}

/**
 * Create a unique ID
 */
export function createId(): string {
	return String(Math.floor(Date.now() + Math.random() * 1000000));
}
