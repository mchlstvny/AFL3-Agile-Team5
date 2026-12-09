package server

import (
	"net/http"
	"strings"
)

// contentSecurityPolicy only lets the page load its own files: no inline
// scripts or styles, no plugins, no framing, and with Trusted Types the
// browser refuses raw HTML string sinks such as innerHTML.
const contentSecurityPolicy = "default-src 'self'; " +
	"script-src 'self'; " +
	"style-src 'self'; " +
	"img-src 'self'; " +
	"font-src 'self'; " +
	"connect-src 'self'; " +
	"object-src 'none'; " +
	"base-uri 'none'; " +
	"form-action 'self'; " +
	"frame-ancestors 'none'; " +
	"require-trusted-types-for 'script'"

// securityHeaders adds browser protections to every response.
func securityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("Content-Security-Policy", contentSecurityPolicy)
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("X-Frame-Options", "DENY")
		h.Set("Referrer-Policy", "no-referrer")
		h.Set("Cross-Origin-Opener-Policy", "same-origin")
		h.Set("Cross-Origin-Resource-Policy", "same-origin")
		h.Set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()")
		if r.TLS != nil {
			h.Set("Strict-Transport-Security", "max-age=31536000")
		}
		next.ServeHTTP(w, r)
	})
}

const loginPage = "login.html"

// requireSessionForPages sends signed-out visitors of app pages to the login
// page, and signed-in visitors of the login page into the app. Scripts and
// styles stay public: they hold no user data.
func (a *api) requireSessionForPages(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		name, ok := fileName(r.URL.Path)
		if ok && strings.HasSuffix(name, ".html") {
			_, signedIn := a.currentSession(r)
			switch {
			case name == loginPage && signedIn:
				seeOther(w, r, "/")
				return
			case name != loginPage && !signedIn:
				seeOther(w, r, "/"+loginPage)
				return
			}
		}
		next.ServeHTTP(w, r)
	})
}

func seeOther(w http.ResponseWriter, r *http.Request, target string) {
	w.Header().Set("Cache-Control", "no-store")
	http.Redirect(w, r, target, http.StatusSeeOther)
}
