package main

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

const sample = `/?q=%7Bcluster%3D%22staging-1%22%7D+%7C%7E+%22%28%3Fi%2949f1af17%22&from=1796737641&to=1796737942`

func newServer(t *testing.T) (*httptest.Server, string) {
	dir := t.TempDir()
	srv := httptest.NewServer(store{dir: dir}.handler())
	t.Cleanup(srv.Close)
	return srv, dir
}

func post(t *testing.T, srv *httptest.Server, body string) *http.Response {
	res, err := http.Post(srv.URL+"/goto", "application/json", strings.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	return res
}

func noRedirect() *http.Client {
	return &http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
}

func TestSaveAndFollow(t *testing.T) {
	srv, _ := newServer(t)
	res := post(t, srv, `{"url":"`+sample+`"}`)
	if res.StatusCode != 200 {
		t.Fatalf("save: %d", res.StatusCode)
	}
	id := linkID(sample)
	res, err := noRedirect().Get(srv.URL + "/goto/" + id)
	if err != nil {
		t.Fatal(err)
	}
	if res.StatusCode != http.StatusFound || res.Header.Get("Location") != sample {
		t.Fatalf("got %d %q", res.StatusCode, res.Header.Get("Location"))
	}
}

func TestSameURLSameID(t *testing.T) {
	srv, dir := newServer(t)
	post(t, srv, `{"url":"`+sample+`"}`)
	post(t, srv, `{"url":"`+sample+`"}`)
	files, _ := filepath.Glob(filepath.Join(dir, "*"))
	if len(files) != 1 || filepath.Base(files[0]) != linkID(sample) {
		t.Fatalf("files: %v", files)
	}
	if len(linkID(sample)) != 16 {
		t.Fatal("id length")
	}
}

func TestRejectsOtherURLs(t *testing.T) {
	srv, dir := newServer(t)
	for _, u := range []string{
		"https://evil.example/", "//evil.example/", "/goto/x", "/?", "",
		"/?q=a\r\nLocation: x", "/?" + strings.Repeat("a", maxURLLen),
	} {
		body := `{"url":` + jsonString(u) + `}`
		if res := post(t, srv, body); res.StatusCode != http.StatusBadRequest {
			t.Errorf("%q: got %d", u, res.StatusCode)
		}
	}
	if res := post(t, srv, `not json`); res.StatusCode != http.StatusBadRequest {
		t.Errorf("bad json: %d", res.StatusCode)
	}
	if files, _ := os.ReadDir(dir); len(files) != 0 {
		t.Fatalf("saved %d files", len(files))
	}
}

func TestUnknownAndBadIDs(t *testing.T) {
	srv, _ := newServer(t)
	for _, id := range []string{"0123456789abcdef", "..%2F..%2Fetc", "ABC", "0123456789abcdef0"} {
		res, err := noRedirect().Get(srv.URL + "/goto/" + id)
		if err != nil {
			t.Fatal(err)
		}
		if res.StatusCode != http.StatusNotFound {
			t.Errorf("%s: got %d", id, res.StatusCode)
		}
	}
}

func jsonString(s string) string {
	r := strings.NewReplacer(`\`, `\\`, `"`, `\"`, "\r", `\r`, "\n", `\n`)
	return `"` + r.Replace(s) + `"`
}
