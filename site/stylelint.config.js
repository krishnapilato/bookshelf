/** @type {import('stylelint').Config} */
export default {
	extends: ['stylelint-config-standard'],
	rules: {
		// Un solo foglio scritto in ordine di pagina: lì l'ordine è voluto, non un incidente.
		'no-descending-specificity': null,
		'declaration-no-important': true,
		'color-named': 'never',
		'max-nesting-depth': 2,
		'selector-max-id': 0,
		'property-no-vendor-prefix': [
			true,
			{ ignoreProperties: ['backdrop-filter', 'user-select', 'touch-callout'] }
		],
		'value-no-vendor-prefix': true
	}
};
