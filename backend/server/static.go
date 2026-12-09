package server

import (
	"io"
	"io/fs"
	"net/http"
	"path"
	"regexp"
	"strings"
)

// assetPath accepts only lower-case paths of safe characters that end in a
// known file type. Everything else is a 404 before the disk is touched,
// which rules out dot-files, "..", directory listings, and Windows quirks
// such as case-insensitive names ("/LOGIN.HTML") or trailing dots
// ("/service.html.") that could otherwise slip past the page check.
var assetPath = regexp.MustCompile(`^(?:/[a-z0-9][a-z0-9_-]*)*/[a-z0-9][a-z0-9_.-]*\.(?:html|css|js|svg|png|ico)$`)

// contentTypes is set explicitly: Windows can map extensions to wrong MIME
// types in its registry, and nosniff makes browsers enforce them.
var contentTypes = map[string]string{
	".html": "text/html; charset=utf-8",
	".css":  "text/css; charset=utf-8",
	".js":   "text/javascript; charset=utf-8",
	".svg":  "image/svg+xml",
	".png":  "image/png",
	".ico":  "image/x-icon",
}

// fileName maps a request path to a file in the static folder.
func fileName(urlPath string) (string, bool) {
	if urlPath == "/" {
		return "index.html", true
	}
	if !assetPath.MatchString(urlPath) {
		return "", false
	}
	return strings.TrimPrefix(urlPath, "/"), true
}

type staticFiles struct {
	fsys fs.FS
}

func (s *staticFiles) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	name, ok := fileName(r.URL.Path)
	if !ok {
		http.NotFound(w, r)
		return
	}
	f, err := s.fsys.Open(name)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	defer f.Close()

	info, err := f.Stat()
	if err != nil || !info.Mode().IsRegular() {
		http.NotFound(w, r)
		return
	}
	content, ok := f.(io.ReadSeeker)
	if !ok {
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}

	ext := path.Ext(name)
	w.Header().Set("Content-Type", contentTypes[ext])
	if ext == ".html" {
		w.Header().Set("Cache-Control", "no-store") // never show a cached page after logout
	} else {
		w.Header().Set("Cache-Control", "no-cache") // revalidate, so edits show up
	}
	http.ServeContent(w, r, name, info.ModTime(), content)
}
