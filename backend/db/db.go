// Package db owns the prototype's SQLite database: a single users table
// (username + bcrypt password hash) and the one mock account.
//
// Every query uses ? placeholders, so user input is always sent to SQLite as
// data and never becomes part of the SQL text (no SQL injection).
package db

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"net/url"

	_ "modernc.org/sqlite" // pure-Go SQLite driver: no cgo/gcc needed
)

// ErrNotFound is returned when no user has the given username.
var ErrNotFound = errors.New("db: user not found")

// DemoUsername is the only account in the prototype (mock data).
const DemoUsername = "bima01"

// demoUserBcrypt is the bcrypt (cost 12) hash of the demo account's mock
// password. Only the hash is stored, so the plain password is not in the repo.
const demoUserBcrypt = "$2a$12$Ip.U1Sh.ikhrQIrVlZ7iKezb9M6rboV3a.LfGfun/w1LykJ8NRQ.m"

const schema = `
CREATE TABLE IF NOT EXISTS users (
	username      TEXT PRIMARY KEY CHECK (length(username) BETWEEN 3 AND 32),
	password_hash TEXT NOT NULL
) STRICT;`

// Store wraps the SQLite connection pool.
type Store struct {
	db *sql.DB
}

// Open opens (and creates if needed) the SQLite database file at path.
func Open(path string) (*Store, error) {
	if path == "" {
		return nil, errors.New("db: empty database path")
	}
	// Without a "file:" prefix the driver opens path as a plain file name and
	// applies these pragmas to every pooled connection.
	params := url.Values{}
	params.Add("_pragma", "busy_timeout(5000)")
	params.Add("_pragma", "journal_mode(WAL)")

	conn, err := sql.Open("sqlite", path+"?"+params.Encode())
	if err != nil {
		return nil, fmt.Errorf("db: open %s: %w", path, err)
	}
	if err := conn.Ping(); err != nil {
		conn.Close()
		return nil, fmt.Errorf("db: open %s: %w", path, err)
	}
	return &Store{db: conn}, nil
}

// Close closes the database.
func (s *Store) Close() error {
	return s.db.Close()
}

// Migrate creates the users table if it does not exist yet.
func (s *Store) Migrate(ctx context.Context) error {
	if _, err := s.db.ExecContext(ctx, schema); err != nil {
		return fmt.Errorf("db: migrate: %w", err)
	}
	return nil
}

// AddUser inserts a user with an already-hashed password. An existing
// username is left unchanged. There is no HTTP route to this: the prototype
// has no registration; it is used by the seed and by tests.
func (s *Store) AddUser(ctx context.Context, username, passwordHash string) error {
	_, err := s.db.ExecContext(ctx,
		`INSERT INTO users (username, password_hash) VALUES (?, ?)
		 ON CONFLICT (username) DO NOTHING`,
		username, passwordHash)
	if err != nil {
		return fmt.Errorf("db: add user: %w", err)
	}
	return nil
}

// SeedDemoUser makes sure the mock account exists.
func (s *Store) SeedDemoUser(ctx context.Context) error {
	return s.AddUser(ctx, DemoUsername, demoUserBcrypt)
}

// PasswordHash returns the stored bcrypt hash for username, or ErrNotFound.
func (s *Store) PasswordHash(ctx context.Context, username string) (string, error) {
	var hash string
	err := s.db.QueryRowContext(ctx,
		`SELECT password_hash FROM users WHERE username = ?`, username,
	).Scan(&hash)
	if errors.Is(err, sql.ErrNoRows) {
		return "", ErrNotFound
	}
	if err != nil {
		return "", fmt.Errorf("db: look up user: %w", err)
	}
	return hash, nil
}
