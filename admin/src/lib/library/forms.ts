/** Cosa accettano i moduli del gestionale. Le stesse regole valgono nel browser e sul server. */
import * as v from 'valibot';
import { bookId, FAMILY_NAMES, LOAN_DAYS, MAX_LOAN_DAYS } from './types.ts';

/** I filtri dei campi: mentre si scrive (o si incolla), quello che non ci va non entra proprio. */
const withoutPrefix = (text: string) => text.trim().replace(/^(?:\+|00)39/, '');
export const onlyDigits = (text: string): string => text.replace(/\D/g, '');
/** Un numero italiano: solo cifre, al massimo dieci, anche incollato con il prefisso. */
export const onlyPhone = (text: string): string =>
	// Il prefisso scritto a mano, finché non è completo: tolto subito il "+", il 39 resterebbe nel numero.
	text === '+' || text === '+3' ? text : onlyDigits(withoutPrefix(text)).slice(0, 10);
/** Lettere di ogni lingua, con quel che c'è nei nomi veri: D'Annunzio, Saint-Exupéry, J. R. R. Tolkien. */
export const onlyPerson = (text: string): string => text.replace(/[^\p{L}\p{M}'’ .-]/gu, '');
/** Come una persona, più la virgola che separa gli autori. */
export const onlyAuthors = (text: string): string => text.replace(/[^\p{L}\p{M}'’ .,-]/gu, '');

export const idForm = v.object({ id: bookId });

/** Un nome come quelli dell'elenco; che ci sia davvero lo controlla il server, che l'elenco lo legge. */
const genreText = v.pipe(
	v.string(),
	v.trim(),
	v.maxLength(40, 'Al massimo 40 caratteri.'),
	// L'apostrofo curvo della tastiera del Mac diventa quello dritto: «Libri d’arte» e «Libri d'arte» sono uno.
	v.transform((text) => text.replaceAll('’', "'")),
	v.regex(/^[\p{L}\p{M}' .&-]*$/u, 'Solo lettere, spazi e apostrofi.')
);

const optionalGenre = v.optional(genreText, '');

const genreLabel = v.pipe(genreText, v.minLength(1, 'Scrivi il nome del genere.'));

/** Un genere nuovo, dal "+" in fondo a una famiglia del menu. */
export const genreForm = v.object({
	family: v.picklist(FAMILY_NAMES, 'Famiglia sconosciuta.'),
	name: genreLabel
});
export type GenreForm = v.InferOutput<typeof genreForm>;

/** Un genere con un nome nuovo, dalla matita accanto al genere. */
export const renameGenreForm = v.object({ old: genreLabel, name: genreLabel });
export type RenameGenreForm = v.InferOutput<typeof renameGenreForm>;

/** Un genere da togliere, dal cestino accanto al genere. */
export const removeGenreForm = v.object({ name: genreLabel });

export const bookForm = v.pipe(
	v.object({
		id: bookId,
		title: v.pipe(v.string(), v.trim(), v.minLength(1, 'Il titolo non può essere vuoto.'), v.maxLength(200)),
		/** Più autori separati da virgole, come li mostra la scheda. */
		author: v.pipe(
			v.string(),
			v.trim(),
			v.minLength(1, 'Serve l’autore.'),
			v.maxLength(400),
			v.regex(/^[\p{L}\p{M}'’ .,-]+$/u, 'Solo lettere, senza numeri né simboli.')
		),
		/** Dall'elenco; vuoto se la biblioteca non ne vuole. */
		genre: optionalGenre,
		/** Facoltativo: non tutte le fonti lo conoscono. */
		year: v.pipe(
			v.optional(v.string(), ''),
			v.trim(),
			v.check((value) => value === '' || /^\d{4}$/.test(value), 'Anno di quattro cifre.'),
			v.transform((value) => (value === '' ? null : Number(value))),
			v.nullable(
				v.pipe(v.number(), v.minValue(1450, 'Anno troppo vecchio.'), v.maxValue(2100, 'Anno nel futuro.'))
			)
		),
		/** Quante copie ha la biblioteca. */
		copies: v.pipe(
			v.string(),
			v.trim(),
			v.regex(/^\d{1,2}$/, 'Un numero da 1 a 99.'),
			v.transform(Number),
			v.minValue(1, 'Almeno una copia.')
		)
	})
);
export type BookForm = v.InferOutput<typeof bookForm>;

const personName = v.pipe(
	v.string(),
	v.trim(),
	v.minLength(3, 'Scrivi nome e cognome.'),
	v.maxLength(80),
	v.regex(/^[\p{L}\p{M}'’ .-]+$/u, 'Solo lettere, spazi e apostrofi.')
);

const phoneNumber = v.pipe(
	v.string(),
	v.maxLength(24),
	v.transform((text) => withoutPrefix(text).replace(/[ ./-]/g, '')),
	v.regex(/^\d{9,10}$/, 'Un numero di 9 o 10 cifre.')
);

/** Una pagina aperta da prima non manda i giorni: valgono quelli proposti. */
const loanDays = v.pipe(
	v.optional(v.string(), String(LOAN_DAYS)),
	v.trim(),
	v.regex(/^\d{1,3}$/, 'Scrivi quanti giorni.'),
	v.transform(Number),
	v.minValue(1, 'Almeno un giorno.'),
	v.maxValue(MAX_LOAN_DAYS, 'Al massimo un anno.')
);

/** A chi si dà il libro e per quanto: bastano nome e telefono. */
export const lendForm = v.object({ id: bookId, name: personName, phone: phoneNumber, days: loanDays });

export const loanForm = v.object({ loan: v.pipe(v.string(), v.regex(/^\d{1,18}$/)) });
export const renewForm = v.object({ ...loanForm.entries, days: loanDays });

/** Il nome che il personale dà a un telefono da associare, per riconoscerlo nell'elenco. */
export const deviceForm = v.object({
	name: v.pipe(
		v.string(),
		v.trim(),
		v.minLength(1, 'Dai un nome al telefono.'),
		v.maxLength(40, 'Al massimo 40 caratteri.')
	)
});

export const deviceIdForm = v.object({ device: v.pipe(v.string(), v.regex(/^\d{1,18}$/)) });

export type FieldErrors = Partial<Record<string, string>>;

/** Primo messaggio di errore per ogni campo, pronto da mostrare sotto il campo. */
export function fieldErrors(issues: [v.BaseIssue<unknown>, ...v.BaseIssue<unknown>[]]): FieldErrors {
	const nested = v.flatten(issues).nested ?? {};
	return Object.fromEntries(Object.entries(nested).map(([field, messages]) => [field, messages?.[0]]));
}

/** I dati di un modulo HTML come oggetto di stringhe, da dare in pasto a valibot. */
export function formValues(data: FormData): Record<string, string> {
	return Object.fromEntries(
		[...data.entries()].filter((entry): entry is [string, string] => typeof entry[1] === 'string')
	);
}
