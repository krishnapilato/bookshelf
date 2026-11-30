import * as v from 'valibot';
import { genreName, type Entry, type Status } from './types.ts';

/** Ricerca, filtri e pagina: vivono nell'URL, così ricaricare o condividere un link non perde nulla. */
export interface Criteria {
	query: string;
	status: Status | 'all';
	genre: string;
	letter: string | null;
	recent: boolean;
	/** Divide la tabella in gruppi; se ne apre uno alla volta, la sezione. */
	group: Grouping;
	section: string | null;
	/** "Nuovo prestito": si sceglie un libro e la scheda si apre sul nome di chi lo prende. */
	lending: boolean;
	page: number;
}

/** Sempre venti libri per pagina: una scelta in meno, e la pagina ha sempre la stessa forma. */
export const PAGE_SIZE = 20;

export const STATUS_FILTERS: { value: Criteria['status']; label: string; param: string }[] = [
	{ value: 'all', label: 'Tutti', param: '' },
	{ value: 'available', label: 'Disponibili', param: 'disponibili' },
	{ value: 'loan', label: 'In prestito', param: 'prestito' },
	{ value: 'late', label: 'In ritardo', param: 'ritardo' }
];

export const GROUPINGS = [
	{ value: 'none', label: 'Tutti', param: '' },
	{ value: 'status', label: 'Stato', param: 'stato' },
	{ value: 'genre', label: 'Genere', param: 'genere' }
] as const;
type Grouping = (typeof GROUPINGS)[number]['value'];

/** Al banco contano prima i ritardi, poi il resto. */
const STATUS_SECTIONS = ['late', 'loan', 'available'] as const;

/** La sezione dei libri appena scansionati, a cui la biblioteca non ha ancora dato un genere. */
const NO_GENRE = 'senza-genere';

export interface Section {
	key: string;
	label: string;
}

/** Le sezioni di un raggruppamento; per genere sono i generi del catalogo, più chi non ne ha. */
export function sectionsOf(group: Grouping, genres: readonly string[] = []): Section[] {
	if (group === 'genre') {
		return [
			...genres.map((genre) => ({ key: genre, label: genre })),
			{ key: NO_GENRE, label: 'Senza genere' }
		];
	}
	if (group === 'none') return [];
	return STATUS_SECTIONS.map((status) => {
		const { param, label } = STATUS_FILTERS.find((s) => s.value === status) ?? { param: '', label: '' };
		return { key: param, label };
	});
}

/** Le sezioni di un libro: per genere possono essere due. */
export function sectionsOfEntry({ book, status }: Entry, group: Grouping): string[] {
	if (group === 'genre') return book.genres.length > 0 ? book.genres : [NO_GENRE];
	return [STATUS_FILTERS.find((s) => s.value === status)?.param ?? ''];
}

/** Un genere letto dall'URL: qualsiasi nome valido, perché l'elenco cresce con il catalogo. */
function readGenre(value: string | null): string | null {
	const result = v.safeParse(genreName, value ?? '');
	return result.success ? result.output : null;
}

/** Lo stato che una sezione rappresenta: serve a ordinarla come il filtro corrispondente. */
export function sectionStatus(criteria: Criteria): Criteria['status'] {
	if (criteria.group !== 'status') return criteria.status;
	return STATUS_FILTERS.find((s) => s.param === criteria.section)?.value ?? criteria.status;
}

export const LETTERS = Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i));
const MAX_QUERY_LENGTH = 80;
const MAX_PAGE = 10_000;

export function defaultCriteria(): Criteria {
	return {
		query: '',
		status: 'all',
		genre: 'all',
		letter: null,
		recent: false,
		group: 'none',
		section: null,
		lending: false,
		page: 1
	};
}

/** Come si guarda la tabella: gruppi, sezione aperta, "Nuovo prestito". Non sono filtri. */
function readView(params: URLSearchParams): Pick<Criteria, 'group' | 'section' | 'lending'> {
	const group = GROUPINGS.find((g) => g.param && g.param === params.get('gruppi'))?.value ?? 'none';
	const wanted = params.get('sezione');
	const section =
		group === 'genre'
			? wanted === NO_GENRE
				? NO_GENRE
				: readGenre(wanted)
			: (sectionsOf(group).find((s) => s.key === wanted)?.key ?? null);
	return { group, section, lending: params.get('presta') === '1' };
}

function writeView(params: URLSearchParams, { group, section, lending }: Criteria): void {
	if (lending) params.set('presta', '1');
	const param = GROUPINGS.find((g) => g.value === group)?.param;
	if (!param) return;
	params.set('gruppi', param);
	if (section) params.set('sezione', section);
}

/** Legge l'URL accettando solo valori previsti: tutto il resto viene ignorato, non rifiutato. */
export function readCriteria(params: URLSearchParams): Criteria {
	const criteria = defaultCriteria();
	criteria.query = (params.get('q') ?? '')
		.replace(/\p{Cc}/gu, ' ')
		.trim()
		.slice(0, MAX_QUERY_LENGTH);
	criteria.status = STATUS_FILTERS.find((s) => s.param && s.param === params.get('stato'))?.value ?? 'all';
	criteria.genre = readGenre(params.get('genere')) ?? 'all';
	criteria.letter = LETTERS.find((l) => l === params.get('lettera')) ?? null;
	criteria.recent = params.get('recenti') === '1';
	Object.assign(criteria, readView(params));
	const page = Number.parseInt(params.get('pagina') ?? '1', 10);
	criteria.page = Number.isFinite(page) ? Math.min(Math.max(page, 1), MAX_PAGE) : 1;
	return criteria;
}

export function writeCriteria(criteria: Criteria): URLSearchParams {
	const params = new URLSearchParams();
	if (criteria.query) params.set('q', criteria.query);
	const status = STATUS_FILTERS.find((s) => s.value === criteria.status)?.param;
	if (status) params.set('stato', status);
	if (criteria.genre !== 'all') params.set('genere', criteria.genre);
	if (criteria.letter) params.set('lettera', criteria.letter);
	if (criteria.recent) params.set('recenti', '1');
	writeView(params, criteria);
	if (criteria.page > 1) params.set('pagina', String(criteria.page));
	return params;
}

/** Quanti filtri sono attivi (ricerca, raggruppamento e pagina non contano). */
export function activeFilters(criteria: Criteria): number {
	return [
		criteria.status !== 'all',
		criteria.genre !== 'all',
		criteria.letter !== null,
		criteria.recent
	].filter(Boolean).length;
}
