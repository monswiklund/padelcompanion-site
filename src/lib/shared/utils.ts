import { writable } from 'svelte/store';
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
	detail?: string;
	type?: ToastType;
	duration?: number;
	dismissible?: boolean;
}

export const notification = writable<{
	message: string;
	detail?: string;
	type: ToastType;
	duration: number;
	dismissible: boolean;
} | null>(null);

export function showToast(message: string, options: ToastOptions | number | ToastType = {}): void {
	const settings =
		typeof options === 'number'
			? { duration: options }
			: typeof options === 'string'
				? { type: options }
				: options;
	const type = settings.type ?? 'default';
	notification.set({
		message,
		detail: settings.detail,
		type,
		duration: settings.duration ?? (type === 'error' ? 8000 : 5000),
		dismissible: settings.dismissible ?? true
	});
}

/**
 * Create a unique ID
 */
export function createId(): string {
	if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
		return crypto.randomUUID();
	}
	return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
