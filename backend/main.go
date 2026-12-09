// Command backend serves the CEdX Favorites prototype: a login-only JSON API
// plus the static frontend, from one origin.
//
// Settings (environment variables):
//
//	ADDR           listen address          (default 127.0.0.1:8080)
//	DB_PATH        SQLite database file    (default cedx.db)
//	STATIC_DIR     frontend files to serve (default ../frontend/public)
//	COOKIE_SECURE  auto | true | false     (default auto: Secure over HTTPS)
package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"syscall"
	"time"

	"github.com/mchlstvny/Agile-AFL3-Team5/backend/auth"
	"github.com/mchlstvny/Agile-AFL3-Team5/backend/db"
	"github.com/mchlstvny/Agile-AFL3-Team5/backend/server"
)

func main() {
	if err := run(); err != nil {
		slog.Error("server stopped", "err", err)
		os.Exit(1)
	}
}

func run() error {
	addr := env("ADDR", "127.0.0.1:8080")
	dbPath := env("DB_PATH", "cedx.db")
	staticDir := env("STATIC_DIR", filepath.Join("..", "frontend", "public"))
	cookieSecure, err := server.ParseCookieSecurity(os.Getenv("COOKIE_SECURE"))
	if err != nil {
		return err
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	store, err := db.Open(dbPath)
	if err != nil {
		return err
	}
	defer store.Close()
	if err := store.Migrate(ctx); err != nil {
		return err
	}
	if err := store.SeedDemoUser(ctx); err != nil {
		return err
	}

	authSvc, err := auth.New(store, auth.Config{})
	if err != nil {
		return err
	}
	handler, err := server.New(server.Config{StaticDir: staticDir, CookieSecure: cookieSecure}, authSvc)
	if err != nil {
		return err
	}

	srv := &http.Server{
		Addr:              addr,
		Handler:           handler,
		ReadHeaderTimeout: 5 * time.Second, // slow-header (Slowloris) protection
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      15 * time.Second,
		IdleTimeout:       60 * time.Second,
		MaxHeaderBytes:    16 << 10,
	}

	serveErr := make(chan error, 1)
	go func() { serveErr <- srv.ListenAndServe() }()
	fmt.Printf("Server jalan di %s\n", displayURL(addr))

	select {
	case err := <-serveErr:
		if errors.Is(err, http.ErrServerClosed) {
			return nil
		}
		return err
	case <-ctx.Done():
	}

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	return srv.Shutdown(shutdownCtx)
}

func env(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

// displayURL turns a listen address into a URL to open in the browser.
func displayURL(addr string) string {
	host, port, err := net.SplitHostPort(addr)
	if err != nil {
		return "http://" + addr
	}
	if host == "" || host == "0.0.0.0" || host == "127.0.0.1" || host == "::" || host == "::1" {
		host = "localhost"
	}
	return "http://" + net.JoinHostPort(host, port)
}
