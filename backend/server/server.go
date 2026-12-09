// Package server wires the JSON login API, the security middleware and the
// static frontend into one http.Handler, served from a single origin.
package server

import (
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"strings"

	"github.com/mchlstvny/Agile-AFL3-Team5/backend/auth"
)

// CookieSecurity controls the Secure flag of the session cookie.
type CookieSecurity int

const (
	// SecureAuto marks the cookie Secure when the request came over TLS.
	SecureAuto CookieSecurity = iota
	// SecureAlways always marks it Secure (e.g. behind an HTTPS proxy).
	SecureAlways
	// SecureNever never marks it Secure (plain-HTTP testing only).
	SecureNever
)

// ParseCookieSecurity reads the COOKIE_SECURE setting: auto, true or false.
func ParseCookieSecurity(s string) (CookieSecurity, error) {
	switch strings.ToLower(strings.TrimSpace(s)) {
	case "", "auto":
		return SecureAuto, nil
	case "true", "1", "yes":
		return SecureAlways, nil
	case "false", "0", "no":
		return SecureNever, nil
	}
	return SecureAuto, fmt.Errorf("server: COOKIE_SECURE must be auto, true or false, got %q", s)
}

// Config configures the handler.
type Config struct {
	// StaticDir is the folder of frontend files to serve (frontend/public).
	StaticDir    string
	CookieSecure CookieSecurity
	Logger       *slog.Logger
}

// New returns the application's root handler.
func New(cfg Config, authSvc *auth.Service) (http.Handler, error) {
	if authSvc == nil {
		return nil, errors.New("server: nil auth service")
	}
	info, err := os.Stat(cfg.StaticDir)
	if err != nil {
		return nil, fmt.Errorf("server: static dir: %w", err)
	}
	if !info.IsDir() {
		return nil, fmt.Errorf("server: static dir %s is not a directory", cfg.StaticDir)
	}
	logger := cfg.Logger
	if logger == nil {
		logger = slog.Default()
	}

	a := &api{auth: authSvc, cookieSecure: cfg.CookieSecure, log: logger}
	static := &staticFiles{fsys: os.DirFS(cfg.StaticDir)}

	mux := http.NewServeMux()
	mux.HandleFunc("POST /api/login", a.login)
	mux.HandleFunc("POST /api/logout", a.logout)
	mux.HandleFunc("GET /api/me", a.me)
	mux.HandleFunc("GET /api/", apiNotFound)
	mux.HandleFunc("GET /health", health)
	mux.Handle("GET /", a.requireSessionForPages(static))

	// CSRF protection from the standard library: rejects state-changing
	// requests (POST, ...) that a browser sends from another origin.
	csrf := http.NewCrossOriginProtection()
	csrf.SetDenyHandler(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		writeError(w, http.StatusForbidden, "Cross-origin request blocked.")
	}))

	return securityHeaders(csrf.Handler(mux)), nil
}
