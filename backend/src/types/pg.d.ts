declare module 'pg' {
	export interface PoolConfig {
		connectionString?: string;
		host?: string;
		port?: number;
		user?: string;
		password?: string;
		database?: string;
		ssl?: boolean | { ca?: string; rejectUnauthorized?: boolean };
		max?: number;
		connectionTimeoutMillis?: number;
		query_timeout?: number;
		idleTimeoutMillis?: number;
	}

	export interface QueryConfig {
		text: string;
		values?: unknown[];
		query_timeout?: number;
	}

	export interface QueryResult<R = Record<string, any>> {
		rows: R[];
		rowCount: number | null;
	}

	export class Pool {
		constructor(config?: PoolConfig);
		on(event: 'error', listener: (err: Error) => void): this;
		query<R = Record<string, any>>(
			queryTextOrConfig: string | QueryConfig,
			values?: unknown[]
		): Promise<QueryResult<R>>;
		end(): Promise<void>;
	}

	export class Client {
		constructor(config?: PoolConfig);
		connect(): Promise<void>;
		query<R = Record<string, any>>(
			queryTextOrConfig: string | QueryConfig,
			values?: unknown[]
		): Promise<QueryResult<R>>;
		end(): Promise<void>;
	}

	namespace pg {
		export type { PoolConfig, QueryConfig, QueryResult };
		export { Pool, Client };
	}

	export default pg;
}
