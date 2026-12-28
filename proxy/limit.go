package proxy

import (
	"maps"
	"sync"
	"time"
)

// limiter conta le richieste per chiave in una finestra di tempo. Vive nella memoria dell'istanza, che è
// una sola (--max-instances=1): il tetto che deve durare di più sta nel database.
// Ricorda al massimo maxKeys chiavi: chi ne inventa sempre di nuove non riempie la memoria.
type limiter struct {
	Max    int
	Window time.Duration

	mu    sync.Mutex
	seen  map[string][]time.Time
	clock func() time.Time
}

const maxKeys = 5000

func newLimiter(limit int, window time.Duration) *limiter {
	return &limiter{Max: limit, Window: window, seen: map[string][]time.Time{}, clock: time.Now}
}

// Allow registra una richiesta e dice se rientra nel limite.
func (l *limiter) Allow(key string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := l.clock()
	if _, known := l.seen[key]; !known && len(l.seen) >= maxKeys {
		maps.DeleteFunc(l.seen, func(_ string, times []time.Time) bool { return now.Sub(times[len(times)-1]) >= l.Window })
		if len(l.seen) >= maxKeys {
			return false
		}
	}
	recent := l.seen[key][:0]
	for _, at := range l.seen[key] {
		if now.Sub(at) < l.Window {
			recent = append(recent, at)
		}
	}
	if len(recent) >= l.Max {
		l.seen[key] = recent
		return false
	}
	l.seen[key] = append(recent, now)
	return true
}
