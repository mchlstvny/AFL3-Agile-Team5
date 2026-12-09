package server

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"math"
	"mime"
	"net"
	"net/http"
	"strconv"

	"github.com/mchlstvny/Agile-AFL3-Team5/backend/auth"
)

const (
	sessionCookie = "cedx_session"
	maxBodyBytes  = 4 << 10 // 4 KiB is plenty for a username and password
)

type api struct {
	auth         *auth.Service
	cookieSecure CookieSecurity
	log          *slog.Logger
}

type loginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

type userResponse struct {
	Username string `json:"username"`
}

type errorResponse struct {
	Error string `json:"error"`
}

// login handles POST /api/login.
func (a *api) login(w http.ResponseWriter, r *http.Request) {
	if !isJSON(r) {
		writeError(w, http.StatusUnsupportedMediaType, "Content-Type must be application/json.")
		return
	}
	var req loginRequest
	if err := decodeJSON(w, r, &req); err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			writeError(w, http.StatusRequestEntityTooLarge, "Request body is too large.")
			return
		}
		writeError(w, http.StatusBadRequest, "Invalid request body.")
		return
	}

	ip := clientIP(r)
	sess, err := a.auth.Login(r.Context(), req.Username, req.Password, ip)
	var limited *auth.RateLimitedError
	switch {
	case errors.As(err, &limited):
		a.log.Warn("login rate limited", "ip", ip)
		w.Header().Set("Retry-After", strconv.Itoa(int(math.Ceil(limited.RetryAfter.Seconds()))))
		writeError(w, http.StatusTooManyRequests, "Too many failed attempts. Please try again later.")
		return
	case errors.Is(err, auth.ErrInvalidCredentials):
		// The attempted username is not logged: people sometimes type their
		// password into that field.
		a.log.Info("login failed", "ip", ip)
		writeError(w, http.StatusUnauthorized, "Invalid username or password.")
		return
	case err != nil:
		a.log.Error("login error", "err", err)
		writeError(w, http.StatusInternalServerError, "Something went wrong. Please try again.")
		return
	}

	a.log.Info("login succeeded", "username", sess.Username, "ip", ip)
	http.SetCookie(w, a.cookie(r, sess.Token, int(a.auth.SessionTTL().Seconds())))
	writeJSON(w, http.StatusOK, userResponse{Username: sess.Username})
}

// logout handles POST /api/logout.
func (a *api) logout(w http.ResponseWriter, r *http.Request) {
	if c, err := r.Cookie(sessionCookie); err == nil {
		a.auth.Logout(c.Value)
	}
	http.SetCookie(w, a.cookie(r, "", -1))
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(http.StatusNoContent)
}

// me handles GET /api/me: who is signed in.
func (a *api) me(w http.ResponseWriter, r *http.Request) {
	sess, ok := a.currentSession(r)
	if !ok {
		if _, err := r.Cookie(sessionCookie); err == nil {
			http.SetCookie(w, a.cookie(r, "", -1)) // drop a stale cookie
		}
		writeError(w, http.StatusUnauthorized, "Not signed in.")
		return
	}
	writeJSON(w, http.StatusOK, userResponse{Username: sess.Username})
}

func apiNotFound(w http.ResponseWriter, _ *http.Request) {
	writeError(w, http.StatusNotFound, "Not found.")
}

func health(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	fmt.Fprintln(w, "ok")
}

func (a *api) currentSession(r *http.Request) (auth.Session, bool) {
	c, err := r.Cookie(sessionCookie)
	if err != nil {
		return auth.Session{}, false
	}
	return a.auth.Session(c.Value)
}

// cookie builds the session cookie; maxAge < 0 deletes it.
func (a *api) cookie(r *http.Request, value string, maxAge int) *http.Cookie {
	secure := a.cookieSecure == SecureAlways || (a.cookieSecure == SecureAuto && r.TLS != nil)
	return &http.Cookie{
		Name:     sessionCookie,
		Value:    value,
		Path:     "/",
		MaxAge:   maxAge,
		HttpOnly: true,                    // JavaScript (and so XSS) cannot read it
		SameSite: http.SameSiteStrictMode, // never sent on cross-site requests
		Secure:   secure,
	}
}

func isJSON(r *http.Request) bool {
	mediaType, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
	return err == nil && mediaType == "application/json"
}

// decodeJSON reads exactly one JSON object with only known fields from a
// size-limited body.
func decodeJSON(w http.ResponseWriter, r *http.Request, dst any) error {
	r.Body = http.MaxBytesReader(w, r.Body, maxBodyBytes)
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(dst); err != nil {
		return err
	}
	if err := dec.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			return err
		}
		return errors.New("body must hold a single JSON object")
	}
	return nil
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	h := w.Header()
	h.Set("Content-Type", "application/json; charset=utf-8")
	h.Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	// encoding/json escapes <, > and & so the output is inert even if a
	// browser were tricked into reading it as HTML.
	_ = json.NewEncoder(w).Encode(v)
}

func writeError(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, errorResponse{Error: message})
}

// clientIP is the address of the direct peer. X-Forwarded-For is ignored
// on purpose: anyone can set it, so it would let attackers dodge the limit.
func clientIP(r *http.Request) string {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}
