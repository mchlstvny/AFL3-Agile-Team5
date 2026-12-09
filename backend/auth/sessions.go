package auth

import (
	"crypto/rand"
	"sync"
	"time"
)

// Session is a signed-in user. Token is the secret value kept in the
// HttpOnly session cookie.
type Session struct {
	Token     string
	Username  string
	ExpiresAt time.Time
}

// SessionStore keeps sessions in server memory, so a token cannot be forged
// or modified on the client, and a logout or restart ends it immediately.
type SessionStore struct {
	mu      sync.Mutex
	ttl     time.Duration
	now     func() time.Time
	byToken map[string]Session
}

// NewSessionStore returns a store whose sessions last ttl.
func NewSessionStore(ttl time.Duration, now func() time.Time) *SessionStore {
	if now == nil {
		now = time.Now
	}
	return &SessionStore{ttl: ttl, now: now, byToken: make(map[string]Session)}
}

// Create starts a new session for username with a fresh random token.
func (s *SessionStore) Create(username string) Session {
	s.mu.Lock()
	defer s.mu.Unlock()

	now := s.now()
	s.pruneLocked(now)

	sess := Session{
		// At least 128 bits from the OS CSPRNG: not guessable.
		Token:     rand.Text(),
		Username:  username,
		ExpiresAt: now.Add(s.ttl),
	}
	s.byToken[sess.Token] = sess
	return sess
}

// Get returns the live session for token.
func (s *SessionStore) Get(token string) (Session, bool) {
	if token == "" {
		return Session{}, false
	}
	s.mu.Lock()
	defer s.mu.Unlock()

	sess, ok := s.byToken[token]
	if !ok {
		return Session{}, false
	}
	if !s.now().Before(sess.ExpiresAt) {
		delete(s.byToken, token)
		return Session{}, false
	}
	return sess, true
}

// Delete ends the session for token, if any.
func (s *SessionStore) Delete(token string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.byToken, token)
}

func (s *SessionStore) pruneLocked(now time.Time) {
	for token, sess := range s.byToken {
		if !now.Before(sess.ExpiresAt) {
			delete(s.byToken, token)
		}
	}
}
