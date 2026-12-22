/**
 * Il sollecito per un ritardo, già scritto. Sempre in italiano, la lingua di chi legge,
 * qualunque sia quella del gestionale. Si apre in WhatsApp o negli SMS: il gestionale non invia nulla
 * da solo, così non servono servizi a pagamento né numeri da verificare.
 */
import { formatDay } from './format.ts';

const LIBRARY = {
	// Come sul sito dei lettori. Nessun numero, finché la biblioteca non ne pubblica uno.
	name: 'Biblioteca Comunale'
} as const;

/** Il numero in formato internazionale: senza prefisso si intende un numero italiano. */
export function internationalNumber(phone: string): string {
	const trimmed = phone.trim();
	const digits = trimmed.replace(/\D/g, '');
	if (trimmed.startsWith('+')) return `+${digits}`;
	if (digits.startsWith('00')) return `+${digits.slice(2)}`;
	return `+39${digits}`;
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? '';

export function reminderMessage(name: string, title: string, dueOn: string): string {
	return (
		`Ciao ${firstName(name)}, è la ${LIBRARY.name}: «${title}» doveva tornare il ${formatDay(dueOn, 'it')}. ` +
		'Puoi riportarlo quando passi; se ti serve ancora, chiedi al banco.'
	);
}
