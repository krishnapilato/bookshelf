/** Che cosa è andato storto con una passkey, detto a chi sta al banco. Il codice resta, per chi deve aiutarlo. */
import { translate, type Lang, type Text } from '../i18n/translate.ts';

interface PasskeyError {
	name?: string;
	code?: string | undefined;
	status?: number | undefined;
	message: string;
}

const MESSAGES: Record<string, Text> = {
	ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED: 'Questo computer ha già una passkey per il gestionale.',
	ERROR_INVALID_DOMAIN: 'Le passkey sono legate a un altro indirizzo: apri il gestionale dal suo sito.',
	ERROR_INVALID_RP_ID: 'Le passkey sono legate a un altro indirizzo: apri il gestionale dal suo sito.',
	ERROR_AUTHENTICATOR_MISSING_USER_VERIFICATION_SUPPORT:
		'Su questo computer non c’è un’impronta, un volto o un PIN con cui confermare.',
	passkey_disabled: 'Le passkey non sono attive per questa biblioteca.',
	webauthn_challenge_expired: 'È passato troppo tempo: riprova.',
	too_many_passkeys: 'Hai già il numero massimo di passkey: togline una.'
};

/** Chiudere la finestra del browser non è un errore: si sta zitti, o si spiega solo come riprovare. */
export function isCancelled({ name, code, message }: PasskeyError): boolean {
	return (
		code === 'ERROR_CEREMONY_ABORTED' ||
		name === 'NotAllowedError' ||
		/not allowed|timed out|abort/i.test(message)
	);
}

export function passkeyMessage(error: PasskeyError, lang: Lang): string {
	if (isCancelled(error))
		return translate(lang, 'Non è stata confermata: nessuna passkey scelta, o finestra chiusa.');
	const known = MESSAGES[error.code ?? ''];
	if (known) return translate(lang, known);
	if (/support webauthn/i.test(error.message))
		return translate(lang, 'Questo browser non conosce le passkey.');
	const code = error.code ?? (error.status ? String(error.status) : error.message);
	return translate(lang, 'Non ha funzionato. Codice per chi ti aiuta: {code}', { code: code.slice(0, 80) });
}
