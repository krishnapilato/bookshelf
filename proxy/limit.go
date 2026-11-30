package proxy

import (
	"sync"
	"time"
)

// limiter conta le richieste per chiave in una finestra di tempo. Vive nella memoria di un'istanza: con pochi
// telefoni e un'istanza quasi sempre sola basta, e un abuso vero si ferma comunque alla prima finestra.
type limiter struct {
	Max    int
	Window time.Duration

	mu    sync.Mutex
	seen  map[string][]time.Time
	clock func() time.Time
}

func newLimiter(limit int, window time.Duration) *limiter {
	return &limiter{Max: limit, Window: window, seen: map[string][]time.Time{}, clock: time.Now}
}

// Allow registra una richiesta e dice se rientra nel limite.
func (l *limiter) Allow(key string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := l.clock()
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
