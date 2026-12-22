package main

// Saved searches, like Kibana's: a name and a query, shared by everyone who
// can open the logs UI.
//
//	GET    /searches        [{"id", "name", "url", "by", "updated"}, ...] by name
//	POST   /searches        {"name": "...", "url": "/?q=..."} saves (same name: replaces)
//	DELETE /searches/<id>
//
// One file per search in LINKS_DIR/searches, named by the id: the first 16 hex
// characters of the SHA-256 of the lower-cased name. "by" is the user's email
// from an auth proxy such as oauth2-proxy (X-Forwarded-Email), when present.

import (
	"encoding/json"
	"errors"
	"io/fs"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"
	"unicode/utf8"
)

const (
	maxNameLen  = 100
	maxSearches = 1000
)

type search struct {
	ID      string    `json:"id"`
	Name    string    `json:"name"`
	URL     string    `json:"url"`
	By      string    `json:"by,omitempty"`
	Updated time.Time `json:"updated"`
}

func searchID(name string) string { return linkID(strings.ToLower(strings.TrimSpace(name))) }

func validName(n string) bool {
	n = strings.TrimSpace(n)
	if n == "" || utf8.RuneCountInString(n) > maxNameLen {
		return false
	}
	for _, c := range n {
		if c < 0x20 || c == 0x7f {
			return false
		}
	}
	return true
}

func (s store) searchDir() string { return filepath.Join(s.dir, "searches") }

func (s store) listSearches() ([]search, error) {
	entries, err := os.ReadDir(s.searchDir())
	if errors.Is(err, fs.ErrNotExist) {
		return []search{}, nil
	}
	if err != nil {
		return nil, err
	}
	out := []search{}
	for _, e := range entries {
		if !idRe.MatchString(e.Name()) {
			continue // temp files
		}
		b, err := os.ReadFile(filepath.Join(s.searchDir(), e.Name()))
		if err != nil {
			continue
		}
		var x search
		if json.Unmarshal(b, &x) == nil && validURL(x.URL) {
			out = append(out, x)
		}
	}
	sort.Slice(out, func(i, j int) bool { return strings.ToLower(out[i].Name) < strings.ToLower(out[j].Name) })
	return out, nil
}

func (s store) saveSearch(x search) error {
	if err := os.MkdirAll(s.searchDir(), 0o755); err != nil {
		return err
	}
	path := filepath.Join(s.searchDir(), x.ID)
	if _, err := os.Stat(path); errors.Is(err, fs.ErrNotExist) {
		if n, _ := os.ReadDir(s.searchDir()); len(n) >= maxSearches {
			return errTooMany
		}
	}
	b, err := json.Marshal(x)
	if err != nil {
		return err
	}
	tmp, err := os.CreateTemp(s.searchDir(), ".tmp-")
	if err != nil {
		return err
	}
	defer os.Remove(tmp.Name())
	if _, err := tmp.Write(b); err != nil {
		tmp.Close()
		return err
	}
	if err := tmp.Close(); err != nil {
		return err
	}
	return os.Rename(tmp.Name(), path)
}

var errTooMany = errors.New("too many saved searches")

func (s store) searchRoutes(mux *http.ServeMux) {
	mux.HandleFunc("GET /searches", func(w http.ResponseWriter, _ *http.Request) {
		list, err := s.listSearches()
		if err != nil {
			log.Printf("list searches: %v", err)
			http.Error(w, "couldn't read saved searches", http.StatusInternalServerError)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-store")
		json.NewEncoder(w).Encode(list)
	})
	mux.HandleFunc("POST /searches", func(w http.ResponseWriter, r *http.Request) {
		var req struct{ Name, URL string }
		r.Body = http.MaxBytesReader(w, r.Body, 2*maxURLLen)
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil || !validName(req.Name) || !validURL(req.URL) {
			http.Error(w, "name (1-100 characters) and url (/?q=...) are required", http.StatusBadRequest)
			return
		}
		x := search{
			ID:      searchID(req.Name),
			Name:    strings.TrimSpace(req.Name),
			URL:     req.URL,
			By:      r.Header.Get("X-Forwarded-Email"),
			Updated: time.Now().UTC(),
		}
		if err := s.saveSearch(x); err != nil {
			if errors.Is(err, errTooMany) {
				http.Error(w, err.Error(), http.StatusInsufficientStorage)
				return
			}
			log.Printf("save search: %v", err)
			http.Error(w, "couldn't save the search", http.StatusInternalServerError)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(x)
	})
	mux.HandleFunc("DELETE /searches/{id}", func(w http.ResponseWriter, r *http.Request) {
		id := r.PathValue("id")
		if !idRe.MatchString(id) {
			http.NotFound(w, r)
			return
		}
		err := os.Remove(filepath.Join(s.searchDir(), id))
		if errors.Is(err, fs.ErrNotExist) {
			http.NotFound(w, r)
			return
		}
		if err != nil {
			log.Printf("delete search %s: %v", id, err)
			http.Error(w, "couldn't delete the search", http.StatusInternalServerError)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	})
}
