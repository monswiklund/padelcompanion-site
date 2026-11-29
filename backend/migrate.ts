import './src/loadEnv.ts';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import pg from 'pg';
import { getPgConfigFromEnv } from './src/utils/pgConfig.ts';

const { Client } = pg;

async function migrate() {
	const pgConfig = getPgConfigFromEnv(true);
	if (!pgConfig) {
		throw new Error('PostgreSQL configuration missing. Set DATABASE_URL or PGHOST.');
	}

	const migrationsDir = resolve(process.cwd(), 'backend', 'migrations');
	const migrationFiles = readdirSync(migrationsDir)
		.filter((name) => name.endsWith('.sql'))
		.sort();

	const client = new Client(pgConfig);

	try {
		await client.connect();
		console.log('Connected to database for migration.');

		await client.query(`
			CREATE TABLE IF NOT EXISTS schema_migrations (
				filename TEXT PRIMARY KEY,
				applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
			);
		`);

		const appliedRes = await client.query<{ filename: string }>(
			'SELECT filename FROM schema_migrations'
		);
		const applied = new Set(appliedRes.rows.map((row) => row.filename));

		for (const file of migrationFiles) {
			if (applied.has(file)) {
				console.log(`Skipping already applied migration: ${file}`);
				continue;
			}

			const sql = readFileSync(join(migrationsDir, file), 'utf8');
			console.log(`Applying migration: ${file}`);

			await client.query('BEGIN');
			try {
				await client.query(sql);
				await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [file]);
				await client.query('COMMIT');
			} catch (err) {
				await client.query('ROLLBACK');
				throw err;
			}
		}

		console.log('Migration completed successfully.');
	} catch (err) {
		console.error('Migration failed:', err);
		throw err;
	} finally {
		await client.end();
	}
}

await migrate();
