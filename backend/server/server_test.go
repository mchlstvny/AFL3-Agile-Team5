package server_test

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"

	"golang.org/x/crypto/bcrypt"

	"github.com/mchlstvny/Agile-AFL3-Team5/backend/auth"
	"github.com/mchlstvny/Agile-AFL3-Team5/backend/db"
	"github.com/mchlstvny/Agile-AFL3-Team5/backend/server"
)

const (
	testUser     = "student01"
	testPassword = "correct horse battery staple"
	secret       = "TOP-SECRET-CONTENT"
)

// newApp builds the real handler on a temporary database and a fixture
// static folder. The folder above the static folder holds secret.txt, which
// must never be served.
func newApp(t *testing.T) http.Handler {
	t.Helper()
	ctx := context.Background()
	root := t.TempDir()

	store, err := db.Open(filepath.Join(root, "test.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { store.Close() })
	if err := store.Migrate(ctx); err != nil {
		t.Fatal(err)
	}
	if err := store.SeedDemoUser(ctx); err != nil {
		t.Fatal(err)
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(testPassword), bcrypt.MinCost)
	if err != nil {
		t.Fatal(err)
	}
	if err := store.AddUser(ctx, testUser, string(hash)); err != nil {
		t.Fatal(err)
	}

	svc, err := auth.New(store, auth.Config{HashCost: bcrypt.MinCost})
	if err != nil {
		t.Fatal(err)
	}

	public := filepath.Join(root, "public")
	writeFiles(t, root, map[string]string{
		"secret.txt":          secret, // outside the static folder
		"public/index.html":   "<!doctype html><title>Dashboard</title>",
		"public/login.html":   "<!doctype html><title>Log in</title>",
		"public/service.html": "<!doctype html><title>Service page</title>",
		"public/css/app.css":  "body { color: white; }",
		"public/js/app.js":    "export const ok = true;",
		"public/.secret":      secret,
		"public/notes.txt":    secret,
	})

	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	h, err := server.New(server.Config{StaticDir: public, Logger: logger}, svc)
	if err != nil {
		t.Fatal(err)
	}
	return h
}

func writeFiles(t *testing.T, root string, files map[string]string) {
	t.Helper()
	for name, content := range files {
		p := filepath.Join(root, filepath.FromSlash(name))
		if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(p, []byte(content), 0o644); err != nil {
			t.Fatal(err)
		}
	}
}

func send(h http.Handler, r *http.Request) *http.Response {
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, r)
	return rec.Result()
}

func body(t *testing.T, resp *http.Response) string {
	t.Helper()
	b, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatal(err)
	}
	return string(b)
}

func loginReq(username, password string) *http.Request {
	b, _ := json.Marshal(map[string]string{"username": username, "password": password})
	r := httptest.NewRequest(http.MethodPost, "/api/login", bytes.NewReader(b))
	r.Header.Set("Content-Type", "application/json")
	return r
}

func sessionCookie(resp *http.Response) *http.Cookie {
	for _, c := range resp.Cookies() {
		if c.Name == "cedx_session" {
			return c
		}
	}
	return nil
}

// login signs testUser in and returns the session cookie.
func login(t *testing.T, h http.Handler) *http.Cookie {
	t.Helper()
	resp := send(h, loginReq(testUser, testPassword))
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("login status = %d, body %s", resp.StatusCode, body(t, resp))
	}
	c := sessionCookie(resp)
	if c == nil {
		t.Fatal("login set no session cookie")
	}
	return c
}

func get(h http.Handler, path string, c *http.Cookie) *http.Response {
	r := httptest.NewRequest(http.MethodGet, path, nil)
	if c != nil {
		r.AddCookie(c)
	}
	return send(h, r)
}

func TestLoginSuccessSetsHardenedCookie(t *testing.T) {
	h := newApp(t)
	resp := send(h, loginReq(testUser, testPassword))

	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d", resp.StatusCode)
	}
	if got := resp.Header.Get("Content-Type"); got != "application/json; charset=utf-8" {
		t.Errorf("Content-Type = %q", got)
	}
	if got := strings.TrimSpace(body(t, resp)); got != `{"username":"student01"}` {
		t.Errorf("body = %s", got)
	}

	c := sessionCookie(resp)
	if c == nil {
		t.Fatal("no session cookie")
	}
	if !c.HttpOnly {
		t.Error("cookie is not HttpOnly")
	}
	if c.SameSite != http.SameSiteStrictMode {
		t.Errorf("SameSite = %v, want Strict", c.SameSite)
	}
	if c.Path != "/" {
		t.Errorf("Path = %q", c.Path)
	}
	if c.MaxAge != 8*60*60 {
		t.Errorf("MaxAge = %d, want 8h", c.MaxAge)
	}
	if len(c.Value) < 26 {
		t.Errorf("token %q is too short", c.Value)
	}

	me := get(h, "/api/me", c)
	if me.StatusCode != http.StatusOK || strings.TrimSpace(body(t, me)) != `{"username":"student01"}` {
		t.Fatalf("/api/me after login = %d", me.StatusCode)
	}
}

func TestLoginFailuresAreIndistinguishable(t *testing.T) {
	h := newApp(t)
	wrongPass := send(h, loginReq(testUser, "not the password"))
	unknownUser := send(h, loginReq("nobody01", testPassword))

	for name, resp := range map[string]*http.Response{"wrong password": wrongPass, "unknown user": unknownUser} {
		if resp.StatusCode != http.StatusUnauthorized {
			t.Errorf("%s: status = %d, want 401", name, resp.StatusCode)
		}
		if sessionCookie(resp) != nil {
			t.Errorf("%s: a session cookie was set", name)
		}
	}
	if a, b := body(t, wrongPass), body(t, unknownUser); a != b {
		t.Errorf("bodies differ:\n%s\n%s", a, b)
	}
}

func TestLoginRejectsSQLInjection(t *testing.T) {
	h := newApp(t)
	payloads := []struct{ user, pass string }{
		{`' OR '1'='1`, `' OR '1'='1`},
		{`' OR 1=1 --`, "anything"},
		{testUser + `' --`, "anything"},
		{testUser + `'; DROP TABLE users; --`, "anything"},
		{testUser, `' OR '1'='1`},
		{`" OR ""="`, `" OR ""="`},
	}
	for _, p := range payloads {
		resp := send(h, loginReq(p.user, p.pass))
		if resp.StatusCode != http.StatusUnauthorized {
			t.Errorf("login(%q, %q) status = %d, want 401", p.user, p.pass, resp.StatusCode)
		}
		if sessionCookie(resp) != nil {
			t.Errorf("login(%q, %q) set a session cookie", p.user, p.pass)
		}
	}
	// The users table is untouched: the real account still works.
	login(t, h)
}

func TestLoginNeverReflectsInput(t *testing.T) {
	h := newApp(t)
	payload := `<script>alert(1)</script>`
	resp := send(h, loginReq(payload, payload))
	b := body(t, resp)
	if strings.Contains(b, "<script") || strings.Contains(b, "alert(1)") {
		t.Fatalf("response reflects the input: %s", b)
	}
	if got := resp.Header.Get("Content-Type"); !strings.HasPrefix(got, "application/json") {
		t.Errorf("Content-Type = %q", got)
	}
}

func TestLoginRequestValidation(t *testing.T) {
	h := newApp(t)
	cases := []struct {
		name        string
		contentType string
		body        string
		want        int
	}{
		{"no content type", "", `{"username":"student01","password":"x"}`, http.StatusUnsupportedMediaType},
		{"form post", "application/x-www-form-urlencoded", `username=student01&password=x`, http.StatusUnsupportedMediaType},
		{"text plain", "text/plain", `{"username":"student01","password":"x"}`, http.StatusUnsupportedMediaType},
		{"malformed JSON", "application/json", `{"username":`, http.StatusBadRequest},
		{"unknown field", "application/json", `{"username":"a","password":"b","admin":true}`, http.StatusBadRequest},
		{"two objects", "application/json", `{"username":"a","password":"b"}{}`, http.StatusBadRequest},
		{"wrong types", "application/json", `{"username":1,"password":["x"]}`, http.StatusBadRequest},
		{"too large", "application/json", `{"username":"` + strings.Repeat("a", 5000) + `","password":"x"}`, http.StatusRequestEntityTooLarge},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			r := httptest.NewRequest(http.MethodPost, "/api/login", strings.NewReader(tc.body))
			if tc.contentType != "" {
				r.Header.Set("Content-Type", tc.contentType)
			}
			resp := send(h, r)
			if resp.StatusCode != tc.want {
				t.Fatalf("status = %d, want %d (%s)", resp.StatusCode, tc.want, body(t, resp))
			}
			if sessionCookie(resp) != nil {
				t.Fatal("a session cookie was set")
			}
		})
	}
}

func TestCrossOriginLoginIsBlocked(t *testing.T) {
	h := newApp(t)

	crossSite := loginReq(testUser, testPassword)
	crossSite.Header.Set("Sec-Fetch-Site", "cross-site")
	if resp := send(h, crossSite); resp.StatusCode != http.StatusForbidden {
		t.Errorf("Sec-Fetch-Site cross-site: status = %d, want 403", resp.StatusCode)
	}

	foreignOrigin := loginReq(testUser, testPassword)
	foreignOrigin.Header.Set("Origin", "https://evil.example")
	if resp := send(h, foreignOrigin); resp.StatusCode != http.StatusForbidden {
		t.Errorf("foreign Origin: status = %d, want 403", resp.StatusCode)
	}

	sameOrigin := loginReq(testUser, testPassword)
	sameOrigin.Header.Set("Sec-Fetch-Site", "same-origin")
	if resp := send(h, sameOrigin); resp.StatusCode != http.StatusOK {
		t.Errorf("same-origin: status = %d, want 200", resp.StatusCode)
	}
}

func TestLoginIsRateLimited(t *testing.T) {
	h := newApp(t)
	for i := 1; i <= 5; i++ {
		if resp := send(h, loginReq(testUser, "wrong")); resp.StatusCode != http.StatusUnauthorized {
			t.Fatalf("attempt %d: status = %d, want 401", i, resp.StatusCode)
		}
	}
	resp := send(h, loginReq(testUser, testPassword))
	if resp.StatusCode != http.StatusTooManyRequests {
		t.Fatalf("6th attempt: status = %d, want 429", resp.StatusCode)
	}
	if secs, err := strconv.Atoi(resp.Header.Get("Retry-After")); err != nil || secs <= 0 {
		t.Errorf("Retry-After = %q", resp.Header.Get("Retry-After"))
	}
	if sessionCookie(resp) != nil {
		t.Error("a blocked attempt got a session cookie")
	}
}

func TestLogoutEndsSession(t *testing.T) {
	h := newApp(t)
	c := login(t, h)

	r := httptest.NewRequest(http.MethodPost, "/api/logout", nil)
	r.AddCookie(c)
	resp := send(h, r)
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("logout status = %d", resp.StatusCode)
	}
	if cleared := sessionCookie(resp); cleared == nil || cleared.MaxAge >= 0 || cleared.Value != "" {
		t.Errorf("logout did not clear the cookie: %+v", cleared)
	}
	if me := get(h, "/api/me", c); me.StatusCode != http.StatusUnauthorized {
		t.Fatalf("/api/me with the old cookie = %d, want 401", me.StatusCode)
	}
}

func TestMeRequiresAValidSession(t *testing.T) {
	h := newApp(t)
	if resp := get(h, "/api/me", nil); resp.StatusCode != http.StatusUnauthorized {
		t.Errorf("no cookie: status = %d", resp.StatusCode)
	}
	forged := &http.Cookie{Name: "cedx_session", Value: "AAAAAAAAAAAAAAAAAAAAAAAAAA"}
	if resp := get(h, "/api/me", forged); resp.StatusCode != http.StatusUnauthorized {
		t.Errorf("forged cookie: status = %d", resp.StatusCode)
	}
}

func TestSecurityHeadersOnEveryResponse(t *testing.T) {
	h := newApp(t)
	c := login(t, h)
	paths := []string{"/api/me", "/login.html", "/", "/css/app.css", "/js/app.js", "/missing.js", "/api/nope"}
	for _, p := range paths {
		resp := get(h, p, c)
		csp := resp.Header.Get("Content-Security-Policy")
		for _, want := range []string{"default-src 'self'", "script-src 'self'", "object-src 'none'", "frame-ancestors 'none'", "require-trusted-types-for 'script'"} {
			if !strings.Contains(csp, want) {
				t.Errorf("%s: CSP %q lacks %q", p, csp, want)
			}
		}
		checks := map[string]string{
			"X-Content-Type-Options": "nosniff",
			"X-Frame-Options":        "DENY",
			"Referrer-Policy":        "no-referrer",
		}
		for k, want := range checks {
			if got := resp.Header.Get(k); got != want {
				t.Errorf("%s: %s = %q, want %q", p, k, got, want)
			}
		}
	}
}

func TestPagesRequireASession(t *testing.T) {
	h := newApp(t)

	for _, p := range []string{"/", "/index.html", "/service.html"} {
		resp := get(h, p, nil)
		if resp.StatusCode != http.StatusSeeOther || resp.Header.Get("Location") != "/login.html" {
			t.Errorf("signed out %s: status %d, Location %q; want 303 to /login.html", p, resp.StatusCode, resp.Header.Get("Location"))
		}
	}
	for _, p := range []string{"/login.html", "/css/app.css", "/js/app.js"} {
		if resp := get(h, p, nil); resp.StatusCode != http.StatusOK {
			t.Errorf("signed out %s: status %d, want 200", p, resp.StatusCode)
		}
	}

	c := login(t, h)
	dash := get(h, "/", c)
	if dash.StatusCode != http.StatusOK || !strings.Contains(body(t, dash), "Dashboard") {
		t.Errorf("signed in /: status %d", dash.StatusCode)
	}
	if cc := dash.Header.Get("Cache-Control"); cc != "no-store" {
		t.Errorf("signed in /: Cache-Control = %q, want no-store", cc)
	}
	if resp := get(h, "/service.html", c); resp.StatusCode != http.StatusOK {
		t.Errorf("signed in /service.html: status %d", resp.StatusCode)
	}
	if resp := get(h, "/login.html", c); resp.StatusCode != http.StatusSeeOther || resp.Header.Get("Location") != "/" {
		t.Errorf("signed in /login.html: status %d, want 303 to /", resp.StatusCode)
	}
}

func TestStaticRefusesUnsafePaths(t *testing.T) {
	h := newApp(t)
	c := login(t, h)
	paths := []string{
		"/.secret",
		"/notes.txt",
		"/css/",
		"/css",
		"/LOGIN.HTML",
		"/Service.html",
		"/service.html.",
		"/service.html%20",
		"/service.html::$DATA",
		"/../secret.txt",
		"/%2e%2e/secret.txt",
		"/js/../../secret.txt",
		"/%2e%2e%5csecret.txt",
	}
	for _, p := range paths {
		resp := get(h, p, c)
		if resp.StatusCode == http.StatusOK {
			t.Errorf("%s was served (200)", p)
		}
		if strings.Contains(body(t, resp), secret) {
			t.Errorf("%s leaked the secret file", p)
		}
	}
}

func TestStaticContentTypes(t *testing.T) {
	h := newApp(t)
	want := map[string]string{
		"/js/app.js":   "text/javascript; charset=utf-8",
		"/css/app.css": "text/css; charset=utf-8",
		"/login.html":  "text/html; charset=utf-8",
	}
	for p, ct := range want {
		resp := get(h, p, nil)
		if got := resp.Header.Get("Content-Type"); got != ct {
			t.Errorf("%s: Content-Type = %q, want %q", p, got, ct)
		}
	}
}

func TestUnknownAPIRoutesAndMethods(t *testing.T) {
	h := newApp(t)
	if resp := get(h, "/api/nope", nil); resp.StatusCode != http.StatusNotFound {
		t.Errorf("GET /api/nope = %d, want 404", resp.StatusCode)
	}
	r := httptest.NewRequest(http.MethodDelete, "/api/me", nil)
	if resp := send(h, r); resp.StatusCode != http.StatusMethodNotAllowed {
		t.Errorf("DELETE /api/me = %d, want 405", resp.StatusCode)
	}
}

func TestHealth(t *testing.T) {
	h := newApp(t)
	resp := get(h, "/health", nil)
	if resp.StatusCode != http.StatusOK || strings.TrimSpace(body(t, resp)) != "ok" {
		t.Fatalf("/health = %d", resp.StatusCode)
	}
}
