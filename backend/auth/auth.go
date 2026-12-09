// Package auth checks passwords, issues sessions and slows down guessing.
package auth

import (
	"context"
	"errors"
	"fmt"
	"regexp"
	"time"

	"golang.org/x/crypto/bcrypt"

	"github.com/mchlstvny/Agile-AFL3-Team5/backend/db"
)

const (
	// DefaultHashCost is the bcrypt cost of stored passwords.
	DefaultHashCost = 12
	// MaxPasswordBytes is bcrypt's input limit; longer passwords never match.
	MaxPasswordBytes = 72
)

// ErrInvalidCredentials is returned for every wrong username/password
// combination, so callers cannot tell an unknown user from a wrong password.
var ErrInvalidCredentials = errors.New("auth: invalid username or password")

// RateLimitedError means there were too many attempts; retry after RetryAfter.
type RateLimitedError struct {
	RetryAfter time.Duration
}

func (e *RateLimitedError) Error() string {
	return fmt.Sprintf("auth: too many login attempts, retry in %s", e.RetryAfter.Round(time.Second))
}

// usernamePattern is the only username shape ever looked up.
var usernamePattern = regexp.MustCompile(`^[A-Za-z0-9._-]{3,32}$`)

// UserStore looks up stored password hashes. It returns db.ErrNotFound for
// unknown users.
type UserStore interface {
	PasswordHash(ctx context.Context, username string) (string, error)
}

// Config tunes the service; zero values use the defaults.
type Config struct {
	SessionTTL         time.Duration    // default 8h
	MaxFailuresPerUser int              // default 5
	MaxFailuresPerIP   int              // default 20
	FailureWindow      time.Duration    // default 15m
	HashCost           int              // bcrypt cost of the dummy hash; default 12
	Now                func() time.Time // default time.Now
}

// Service performs logins and manages sessions.
type Service struct {
	users     UserStore
	sessions  *SessionStore
	perUser   *Limiter
	perIP     *Limiter
	dummyHash []byte
	ttl       time.Duration
	now       func() time.Time
}

// New builds a Service.
func New(users UserStore, cfg Config) (*Service, error) {
	if users == nil {
		return nil, errors.New("auth: nil user store")
	}
	if cfg.SessionTTL <= 0 {
		cfg.SessionTTL = 8 * time.Hour
	}
	if cfg.MaxFailuresPerUser <= 0 {
		cfg.MaxFailuresPerUser = 5
	}
	if cfg.MaxFailuresPerIP <= 0 {
		cfg.MaxFailuresPerIP = 20
	}
	if cfg.FailureWindow <= 0 {
		cfg.FailureWindow = 15 * time.Minute
	}
	if cfg.HashCost == 0 {
		cfg.HashCost = DefaultHashCost
	}
	if cfg.Now == nil {
		cfg.Now = time.Now
	}

	// Compared against when the user does not exist, so that case costs as
	// much time as a wrong password and response times reveal nothing.
	dummy, err := bcrypt.GenerateFromPassword([]byte("not-a-real-password"), cfg.HashCost)
	if err != nil {
		return nil, fmt.Errorf("auth: dummy hash: %w", err)
	}

	return &Service{
		users:     users,
		sessions:  NewSessionStore(cfg.SessionTTL, cfg.Now),
		perUser:   NewLimiter(cfg.MaxFailuresPerUser, cfg.FailureWindow),
		perIP:     NewLimiter(cfg.MaxFailuresPerIP, cfg.FailureWindow),
		dummyHash: dummy,
		ttl:       cfg.SessionTTL,
		now:       cfg.Now,
	}, nil
}

// SessionTTL is how long a new session lasts.
func (s *Service) SessionTTL() time.Duration {
	return s.ttl
}

// Login checks the credentials and starts a new session. It returns
// ErrInvalidCredentials, a *RateLimitedError, or another error when
// something internal failed.
func (s *Service) Login(ctx context.Context, username, password, clientIP string) (Session, error) {
	now := s.now()
	validUsername := usernamePattern.MatchString(username)

	// Limits are checked (and the attempt counted) before any bcrypt work,
	// so blocked guesses are cheap and parallel bursts cannot bypass them.
	if wait := s.perIP.Attempt(clientIP, now); wait > 0 {
		return Session{}, &RateLimitedError{RetryAfter: wait}
	}
	if validUsername {
		if wait := s.perUser.Attempt(username, now); wait > 0 {
			return Session{}, &RateLimitedError{RetryAfter: wait}
		}
	}

	ok, err := s.checkPassword(ctx, username, password, validUsername)
	if err != nil {
		// Not the caller's fault: give the attempt back.
		s.perIP.Refund(clientIP)
		if validUsername {
			s.perUser.Refund(username)
		}
		return Session{}, err
	}
	if !ok {
		return Session{}, ErrInvalidCredentials
	}

	s.perIP.Refund(clientIP)
	s.perUser.Reset(username)
	// Always a brand-new token: an old or planted session id is never reused.
	return s.sessions.Create(username), nil
}

func (s *Service) checkPassword(ctx context.Context, username, password string, validUsername bool) (bool, error) {
	if !validUsername || password == "" || len(password) > MaxPasswordBytes {
		s.burnTime()
		return false, nil
	}
	hash, err := s.users.PasswordHash(ctx, username)
	if errors.Is(err, db.ErrNotFound) {
		s.burnTime()
		return false, nil
	}
	if err != nil {
		return false, err
	}
	return bcrypt.CompareHashAndPassword([]byte(hash), []byte(password)) == nil, nil
}

// burnTime runs one bcrypt comparison that always fails, so every kind of
// login failure takes about the same time.
func (s *Service) burnTime() {
	_ = bcrypt.CompareHashAndPassword(s.dummyHash, []byte("x"))
}

// Session returns the live session for token.
func (s *Service) Session(token string) (Session, bool) {
	return s.sessions.Get(token)
}

// Logout ends the session for token.
func (s *Service) Logout(token string) {
	s.sessions.Delete(token)
}
