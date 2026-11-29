/**
 * Storage Service
 * Centralized wrapper for localStorage with type safety and error handling.
 */

export const StorageService = {
	/**
	 * Get an item from storage
	 */
	getItem<T>(key: string, defaultValue: T | null = null): T | null {
		if (typeof localStorage === 'undefined') return defaultValue;

		try {
			const item = localStorage.getItem(key);
			if (item === null) return defaultValue;
			return JSON.parse(item) as T;
		} catch (e) {
			console.warn(`[Storage] Failed to load key "${key}":`, e);
			return defaultValue;
		}
	},

	/**
	 * Save an item to storage
	 */
	setItem<T>(key: string, value: T): boolean {
		if (typeof localStorage === 'undefined') return false;

		try {
			localStorage.setItem(key, JSON.stringify(value));
			return true;
		} catch (e) {
			console.error(`[Storage] Failed to save key "${key}":`, e);
			return false;
		}
	},

	/**
	 * Remove an item from storage
	 */
	removeItem(key: string): void {
		if (typeof localStorage === 'undefined') return;

		try {
			localStorage.removeItem(key);
		} catch (e) {
			console.warn(`[Storage] Failed to remove key "${key}":`, e);
		}
	},

	/**
	 * Get a string item from storage, supporting both raw strings and JSON-encoded strings.
	 */
	getString(key: string): string | null {
		if (typeof localStorage === 'undefined') return null;

		try {
			const raw = localStorage.getItem(key);
			if (raw === null) return null;
			if (raw.startsWith('"')) {
				try {
					const parsed = JSON.parse(raw);
					return typeof parsed === 'string' ? parsed : raw;
				} catch {
					return raw;
				}
			}
			return raw;
		} catch (e) {
			console.warn(`[Storage] Failed to read string key "${key}":`, e);
			return null;
		}
	},

	/**
	 * Save a string item to storage.
	 */
	setString(key: string, value: string): boolean {
		if (typeof localStorage === 'undefined') return false;

		try {
			localStorage.setItem(key, value);
			return true;
		} catch (e) {
			console.error(`[Storage] Failed to save string key "${key}":`, e);
			return false;
		}
	},

	/**
	 * Clear all items (use with caution)
	 */
	clear(): void {
		if (typeof localStorage === 'undefined') return;

		try {
			localStorage.clear();
		} catch (e) {
			console.warn('[Storage] Failed to clear storage:', e);
		}
	}
};
