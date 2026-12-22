import { PREFERENCES } from '#lib/library/preferences.ts';
import type { LayoutServerLoad } from './$types';

/** Tema e lingua servono a ogni pagina, anche a quella di accesso. */
export const load: LayoutServerLoad = ({ locals, depends }) => {
	depends(PREFERENCES);
	return { lang: locals.lang, theme: locals.theme };
};
