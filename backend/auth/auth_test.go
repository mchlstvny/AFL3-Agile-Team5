package auth

import (
	"context"
	"errors"
	"strings"
	"sync"
	"testing"
	"time"

	"golang.org/x/crypto/bcrypt"

	"github.com/mchlstvny/Agile-AFL3-Team5/backend/db"
)

const (
	testUser     = "student01"
	testPassword = "correct horse battery staple"
	testIP       = "192.0.2.10"
)

type fakeClock struct {
	mu sync.Mutex
	t  time.Time
}

func newFakeClock() *fakeClock {
	return &fakeClock{t: time.Date(2026, 12, 10, 9, 0, 0, 0, time.UTC)}
}

func (c *fakeClock) Now() time.Time {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.t
}

func (c *fakeClock) Advance(d time.Duration) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.t = c.t.Add(d)
}

// fakeUsers is an in-memory UserStore.
type fakeUsers struct {
	hashes map[string]string
	err    error
}

func (f *fakeUsers) PasswordHash(_ context.Context, username string) (string, error) {
	if f.err != nil {
		return "", f.err
	}
	h, ok := f.hashes[username]
	if !ok {
		return "", db.ErrNotFound
	}
	return h, nil
}

func newTestService(t *testing.T, clock *fakeClock) (*Service, *fakeUsers) {
	t.Helper()
	hash, err := bcrypt.GenerateFromPassword([]byte(testPassword), bcrypt.MinCost)
	if err != nil {
		t.Fatal(err)
	}
	users := &fakeUsers{hashes: map[string]string{testUser: string(hash)}}
	svc, err := New(users, Config{HashCost: bcrypt.MinCost, Now: clock.Now})
	if err != nil {
		t.Fatal(err)
	}
	return svc, users
}

func TestLoginSuccessCreatesSession(t *testing.T) {
	svc, _ := newTestService(t, newFakeClock())

	sess, err := svc.Login(context.Background(), testUser, testPassword, testIP)
	if err != nil {
		t.Fatalf("Login: %v", err)
	}
	if sess.Username != testUser || sess.Token == "" {
		t.Fatalf("session = %+v", sess)
	}
	got, ok := svc.Session(sess.Token)
	if !ok || got.Username != testUser {
		t.Fatalf("Session(token) = %+v, %v", got, ok)
	}
}

func TestEveryLoginGetsANewToken(t *testing.T) {
	svc, _ := newTestService(t, newFakeClock())
	a, err := svc.Login(context.Background(), testUser, testPassword, testIP)
	if err != nil {
		t.Fatal(err)
	}
	b, err := svc.Login(context.Background(), testUser, testPassword, testIP)
	if err != nil {
		t.Fatal(err)
	}
	if a.Token == b.Token {
		t.Fatal("two logins returned the same token")
	}
}

func TestAllCredentialFailuresLookTheSame(t *testing.T) {
	cases := map[string]struct{ user, pass string }{
		"wrong password":     {testUser, "wrong password"},
		"unknown user":       {"nobody01", testPassword},
		"malformed username": {"<script>alert(1)</script>", testPassword},
		"sql injection":      {"' OR '1'='1", "' OR '1'='1"},
		"empty password":     {testUser, ""},
		"too long password":  {testUser, strings.Repeat("a", MaxPasswordBytes+1)},
	}
	for name, tc := range cases {
		t.Run(name, func(t *testing.T) {
			svc, _ := newTestService(t, newFakeClock())
			_, err := svc.Login(context.Background(), tc.user, tc.pass, testIP)
			if err != ErrInvalidCredentials {
				t.Fatalf("err = %v, want exactly ErrInvalidCredentials", err)
			}
		})
	}
}

func TestStoreErrorIsNotReportedAsBadCredentials(t *testing.T) {
	svc, users := newTestService(t, newFakeClock())
	users.err = errors.New("disk on fire")

	_, err := svc.Login(context.Background(), testUser, testPassword, testIP)
	if err == nil || errors.Is(err, ErrInvalidCredentials) {
		t.Fatalf("err = %v, want the store error", err)
	}
}

func TestPerUserLimitBlocksEvenTheRightPassword(t *testing.T) {
	clock := newFakeClock()
	svc, _ := newTestService(t, clock)
	ctx := context.Background()

	for i := 0; i < 5; i++ {
		// Different IPs: only the per-user limit is involved.
		ip := "198.51.100." + string(rune('1'+i))
		if _, err := svc.Login(ctx, testUser, "wrong", ip); err != ErrInvalidCredentials {
			t.Fatalf("attempt %d: err = %v", i+1, err)
		}
	}
	_, err := svc.Login(ctx, testUser, testPassword, "198.51.100.9")
	var limited *RateLimitedError
	if !errors.As(err, &limited) || limited.RetryAfter <= 0 {
		t.Fatalf("6th attempt err = %v, want RateLimitedError", err)
	}

	clock.Advance(15 * time.Minute)
	if _, err := svc.Login(ctx, testUser, testPassword, "198.51.100.9"); err != nil {
		t.Fatalf("after the window: %v", err)
	}
}

func TestPerIPLimitCoversManyUsernames(t *testing.T) {
	svc, _ := newTestService(t, newFakeClock())
	ctx := context.Background()

	for i := 0; i < 20; i++ {
		user := "guess" + strings.Repeat("x", i%5) + string(rune('a'+i))
		if _, err := svc.Login(ctx, user, "wrong", testIP); err != ErrInvalidCredentials {
			t.Fatalf("attempt %d: err = %v", i+1, err)
		}
	}
	var limited *RateLimitedError
	if _, err := svc.Login(ctx, testUser, testPassword, testIP); !errors.As(err, &limited) {
		t.Fatalf("21st attempt from one IP: err = %v, want RateLimitedError", err)
	}
}

func TestSuccessfulLoginClearsUserFailures(t *testing.T) {
	svc, _ := newTestService(t, newFakeClock())
	ctx := context.Background()

	for i := 0; i < 4; i++ {
		svc.Login(ctx, testUser, "wrong", testIP)
	}
	if _, err := svc.Login(ctx, testUser, testPassword, testIP); err != nil {
		t.Fatal(err)
	}
	for i := 0; i < 4; i++ {
		if _, err := svc.Login(ctx, testUser, "wrong", testIP); err != ErrInvalidCredentials {
			t.Fatalf("attempt %d after success: err = %v (counter was not reset)", i+1, err)
		}
	}
}

// Parallel guesses must not get past the limit by all checking before any
// failure is recorded.
func TestLimitHoldsUnderParallelAttempts(t *testing.T) {
	svc, _ := newTestService(t, newFakeClock())
	ctx := context.Background()

	var wg sync.WaitGroup
	var mu sync.Mutex
	checked := 0
	for i := 0; i < 50; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, err := svc.Login(ctx, testUser, "wrong", testIP)
			if err == ErrInvalidCredentials {
				mu.Lock()
				checked++
				mu.Unlock()
			}
		}()
	}
	wg.Wait()
	if checked != 5 {
		t.Fatalf("%d passwords were checked, want exactly 5 (the per-user limit)", checked)
	}
}

func TestLogoutEndsSession(t *testing.T) {
	svc, _ := newTestService(t, newFakeClock())
	sess, err := svc.Login(context.Background(), testUser, testPassword, testIP)
	if err != nil {
		t.Fatal(err)
	}
	svc.Logout(sess.Token)
	if _, ok := svc.Session(sess.Token); ok {
		t.Fatal("session still valid after logout")
	}
}
