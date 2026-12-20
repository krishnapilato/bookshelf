/** Chiama una funzione personal_* del database. Se fallisce, l'errore porta in "code" il codice di Postgres. */
export type Rpc = <T = null>(name: string, args: Record<string, unknown>) => Promise<T>;

export function database(url: string, key: string): Rpc {
	return async <T>(name: string, args: Record<string, unknown>) => {
		const response = await fetch(`${url}/rest/v1/rpc/${name}`, {
			method: 'POST',
			headers: { apikey: key, 'content-type': 'application/json' },
			// Un campo che l'app non ha mandato arriva come null, e lo rifiutano le regole delle tabelle.
			body: JSON.stringify(args, (_, value: unknown) => value ?? null),
			signal: AbortSignal.timeout(8000)
		});
		const text = await response.text();
		if (!response.ok) {
			const { code, message } = JSON.parse(text) as { code?: string; message?: string };
			throw Object.assign(new Error(`${name}: ${message}`), { code });
		}
		return (text ? JSON.parse(text) : null) as T;
	};
}
