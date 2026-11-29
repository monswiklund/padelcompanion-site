import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Load .env.local first so local overrides take precedence over .env while still preserving process.env.
const ENV_PATHS = [
	resolve(process.cwd(), 'backend/.env.local'),
	resolve(process.cwd(), 'backend/.env')
];

function stripSurroundingQuotes(value: string): string {
	if (value.length >= 2) {
		const first = value[0];
		const last = value[value.length - 1];
		if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
			return value.slice(1, -1);
		}
	}
	return value;
}

export function loadEnvFiles(paths: string[] = ENV_PATHS): void {
	for (const envPath of paths) {
		if (!existsSync(envPath)) continue;

		const content = readFileSync(envPath, 'utf8');

		for (const rawLine of content.split(/\r?\n/)) {
			const line = rawLine.trim();
			if (!line || line.startsWith('#')) continue;

			const separatorIndex = line.indexOf('=');
			if (separatorIndex === -1) continue;

			const key = line.slice(0, separatorIndex).trim();
			const rawValue = line.slice(separatorIndex + 1).trim();
			const value = stripSurroundingQuotes(rawValue).replace(/\$\$/g, '$');

			if (key && !(key in process.env)) {
				process.env[key] = value;
			}
		}
	}
}

loadEnvFiles();
