package proxy

import "strings"

// normalizeISBN accetta un ISBN-13 o un ISBN-10 con trattini e spazi e restituisce l'ISBN-13, oppure "" se il
// codice non è valido (cifra di controllo compresa). I telefoni leggono quasi sempre l'EAN-13 del codice a barre.
func normalizeISBN(raw string) string {
	digits := strings.Map(func(r rune) rune {
		switch {
		case r >= '0' && r <= '9':
			return r
		case r == 'X' || r == 'x':
			return 'X'
		case r == '-' || r == ' ':
			return -1
		}
		return '?'
	}, raw)
	switch len(digits) {
	case 13:
		if strings.ContainsAny(digits, "X?") || (!strings.HasPrefix(digits, "978") && !strings.HasPrefix(digits, "979")) {
			return ""
		}
		if isbn13Check(digits[:12]) != digits[12] {
			return ""
		}
		return digits
	case 10:
		if strings.Contains(digits[:9], "X") || strings.Contains(digits, "?") || !isbn10Valid(digits) {
			return ""
		}
		body := "978" + digits[:9]
		return body + string(isbn13Check(body))
	}
	return ""
}

// isbn10 è la forma a dieci cifre di un ISBN-13, quella stampata sui libri fino al 2006, o "" per i 979, che non l'hanno.
func isbn10(isbn string) string {
	body, ok := strings.CutPrefix(isbn, "978")
	if !ok {
		return ""
	}
	body = body[:9]
	for _, check := range "0123456789X" {
		if code := body + string(check); isbn10Valid(code) {
			return code
		}
	}
	return ""
}

func isbn13Check(first12 string) byte {
	sum := 0
	for i := range 12 {
		d := int(first12[i] - '0')
		if i%2 == 1 {
			d *= 3
		}
		sum += d
	}
	return byte('0' + (10-sum%10)%10)
}

func isbn10Valid(code string) bool {
	sum := 0
	for i := range 10 {
		var d int
		if code[i] == 'X' {
			d = 10
		} else {
			d = int(code[i] - '0')
		}
		sum += d * (10 - i)
	}
	return sum%11 == 0
}
