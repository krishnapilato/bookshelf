import * as v from 'valibot';
import { ADDRESS } from '#lib/text.ts';
import { ALL, FILTER_KEYS, FILTER_OPTIONS, noFilters, type FilterKey, type Filters } from './filters.ts';
import { bookId, genreName, plainText } from './types.ts';

/** How to look at the books: the shelf (departure) or the list. */
type View = 'shelf' | 'list';

/** Search, filters and views: they live in the URL, so each shelf can be shared with a link. */
export interface Criteria {
	query: string;
	filters: Filters;
	view: View;
}

const VIEW_PARAM = ADDRESS.view;
const LIST_VALUE = ADDRESS.list;

const MAX_QUERY_LENGTH = 80;
function single(params: URLSearchParams, key: string): string | null {
	const values = params.getAll(key);
	return values.length === 1 ? (values[0] ?? null) : null;
}

export function readOffset(params: URLSearchParams): number {
	const value = single(params, 'da');
	return value && /^\d{1,5}$/.test(value) ? Math.min(20000, Number(value)) : 0;
}

export function queryText(value: string): string {
	return plainText(value).slice(0, MAX_QUERY_LENGTH).toWellFormed().trimEnd();
}

const PARAMS: Record<FilterKey, string> = {
	genre: ADDRESS.genre,
	letter: ADDRESS.letter,
	period: ADDRESS.period
};

/** It reads the URL accepting only predicted values: everything else is ignored, not rejected. */
export function readCriteria(params: URLSearchParams): Criteria {
	const query = queryText(single(params, 'q') ?? '');
	const filters = noFilters();
	for (const key of FILTER_KEYS) {
		const value = single(params, PARAMS[key])?.normalize('NFC').trim();
		// The genus can be any valid name: the list grows with the catalog.
		const valid = key === 'genre' ? v.is(genreName, value) : FILTER_OPTIONS[key].includes(value ?? '');
		if (value && valid) filters[key] = value;
	}
	return { query, filters, view: single(params, VIEW_PARAM) === LIST_VALUE ? 'list' : 'shelf' };
}

const BOOK_PARAM = ADDRESS.book;

/** The open book, if the address appoints a plausible one. */
export function readBook(params: URLSearchParams): string | null {
	const id = single(params, BOOK_PARAM);
	return v.is(bookId, id) ? id : null;
}

/** The address of a book, on the shelf where you look at it. */
export function bookParams(criteria: Criteria, id: string): string {
	const params = writeCriteria(criteria);
	if (v.is(bookId, id)) params.set(BOOK_PARAM, id);
	return params.toString();
}

export function writeCriteria({ query, filters, view }: Criteria): URLSearchParams {
	const params = new URLSearchParams();
	const text = queryText(query);
	if (text) params.set('q', text);
	for (const key of FILTER_KEYS) if (filters[key] !== ALL) params.set(PARAMS[key], filters[key]);
	if (view === 'list') params.set(VIEW_PARAM, LIST_VALUE);
	return params;
}

export function hasCriteria({ query, filters }: Pick<Criteria, 'query' | 'filters'>): boolean {
	return query !== '' || FILTER_KEYS.some((key) => filters[key] !== ALL);
}
