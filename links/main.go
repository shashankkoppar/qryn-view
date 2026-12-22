// qryn-view-links: short links for the logs UI, like Kibana's /goto/<id>.
//
//	POST /goto        {"url": "/?q=...&from=...&to=..."} -> {"id": "...", "path": "/goto/<id>"}
//	GET  /goto/<id>   302 to the saved URL
//	GET  /healthz
//	/searches         saved searches (searches.go)
//
// The UI's Share button saves the link it built (shortLink.ts) and copies
// /goto/<id>. Links are files in LINKS_DIR (a volume), one per link, named by the
// id: the first 16 hex characters of the URL's SHA-256, so sharing the same
// view twice gives the same link. Only relative "/?..." URLs are accepted, so
// a link can't redirect anywhere else. Runs next to the UI (the same
// image), behind nginx, and listens on localhost by default.
package main

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io/fs"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"
)

const (
	maxURLLen = 8 << 10
	idLen     = 16
)

var idRe = regexp.MustCompile(`^[0-9a-f]{16}$`)

type link struct {
	URL     string    `json:"url"`
	Created time.Time `json:"created"`
}

type store struct{ dir string }

// linkID is the id of a URL: the same URL always gets the same id.
func linkID(url string) string {
	sum := sha256.Sum256([]byte(url))
	return hex.EncodeToString(sum[:])[:idLen]
}

// validURL accepts only the UI's own relative links ("/?q=..."): no other
// paths or hosts (so no open redirect), no control characters.
func validURL(u string) bool {
	if len(u) < 3 || len(u) > maxURLLen || !strings.HasPrefix(u, "/?") {
		return false
	}
	for _, c := range u {
		if c < 0x20 || c == 0x7f {
			return false
		}
	}
	return true
}

func (s store) save(url string) (string, error) {
	id := linkID(url)
	path := filepath.Join(s.dir, id)
	if _, err := os.Stat(path); err == nil {
		return id, nil // already saved (same URL, same id)
	}
	b, err := json.Marshal(link{URL: url, Created: time.Now().UTC()})
	if err != nil {
		return "", err
	}
	// write to a temp file, then rename: a reader never sees half a link
	tmp, err := os.CreateTemp(s.dir, ".tmp-")
	if err != nil {
		return "", err
	}
	defer os.Remove(tmp.Name())
	if _, err := tmp.Write(b); err != nil {
		tmp.Close()
		return "", err
	}
	if err := tmp.Close(); err != nil {
		return "", err
	}
	return id, os.Rename(tmp.Name(), path)
}

func (s store) load(id string) (string, error) {
	if !idRe.MatchString(id) {
		return "", fs.ErrNotExist
	}
	b, err := os.ReadFile(filepath.Join(s.dir, id))
	if err != nil {
		return "", err
	}
	var l link
	if err := json.Unmarshal(b, &l); err != nil {
		return "", err
	}
	if !validURL(l.URL) {
		return "", errors.New("bad saved link")
	}
	return l.URL, nil
}

func (s store) handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) {
		w.Write([]byte("ok\n"))
	})
	mux.HandleFunc("POST /goto", func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			URL string `json:"url"`
		}
		r.Body = http.MaxBytesReader(w, r.Body, 2*maxURLLen)
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil || !validURL(req.URL) {
			http.Error(w, "url must be a logs UI link (/?q=...)", http.StatusBadRequest)
			return
		}
		id, err := s.save(req.URL)
		if err != nil {
			log.Printf("save: %v", err)
			http.Error(w, "couldn't save the link", http.StatusInternalServerError)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]string{"id": id, "path": "/goto/" + id})
	})
	mux.HandleFunc("GET /goto/{id}", func(w http.ResponseWriter, r *http.Request) {
		url, err := s.load(r.PathValue("id"))
		if errors.Is(err, fs.ErrNotExist) {
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.WriteHeader(http.StatusNotFound)
			w.Write([]byte(`<!doctype html><title>Link not found</title><p>This logs link doesn't exist (or was deleted). <a href="/">Open the logs</a>`))
			return
		}
		if err != nil {
			log.Printf("load %s: %v", r.PathValue("id"), err)
			http.Error(w, "couldn't read the link", http.StatusInternalServerError)
			return
		}
		http.Redirect(w, r, url, http.StatusFound)
	})
	s.searchRoutes(mux)
	return mux
}

func env(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}

func main() {
	dir := env("LINKS_DIR", "/data/links")
	addr := env("LINKS_ADDR", "127.0.0.1:8090")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		log.Fatalf("links dir: %v", err)
	}
	srv := &http.Server{
		Addr:              addr,
		Handler:           store{dir: dir}.handler(),
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       30 * time.Second,
		WriteTimeout:      30 * time.Second,
	}
	log.Printf("qryn-view-links on %s, links in %s", addr, dir)
	log.Fatal(srv.ListenAndServe())
}
