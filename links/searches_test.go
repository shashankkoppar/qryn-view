package main

import (
	"encoding/json"
	"net/http"
	"strings"
	"testing"
)

func saveSearchReq(t *testing.T, url, body, email string) *http.Response {
	req, _ := http.NewRequest("POST", url+"/searches", strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	if email != "" {
		req.Header.Set("X-Forwarded-Email", email)
	}
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	return res
}

func listSearchesReq(t *testing.T, url string) []search {
	res, err := http.Get(url + "/searches")
	if err != nil {
		t.Fatal(err)
	}
	var out []search
	if err := json.NewDecoder(res.Body).Decode(&out); err != nil {
		t.Fatal(err)
	}
	return out
}

func TestSearchesSaveListReplaceDelete(t *testing.T) {
	srv, _ := newServer(t)
	if got := listSearchesReq(t, srv.URL); len(got) != 0 {
		t.Fatalf("empty list: %v", got)
	}
	if res := saveSearchReq(t, srv.URL, `{"name":" Checkout errors ","url":"/?q=%7Bapp%3D%22checkout%22%7D"}`, "a@example.com"); res.StatusCode != 200 {
		t.Fatalf("save: %d", res.StatusCode)
	}
	saveSearchReq(t, srv.URL, `{"name":"alerts","url":"/?q=x"}`, "")
	// same name (any case): replaces
	saveSearchReq(t, srv.URL, `{"name":"checkout ERRORS","url":"/?q=y"}`, "b@example.com")
	got := listSearchesReq(t, srv.URL)
	if len(got) != 2 || got[0].Name != "alerts" || got[1].Name != "checkout ERRORS" || got[1].URL != "/?q=y" || got[1].By != "b@example.com" {
		t.Fatalf("list: %+v", got)
	}
	req, _ := http.NewRequest("DELETE", srv.URL+"/searches/"+got[1].ID, nil)
	res, _ := http.DefaultClient.Do(req)
	if res.StatusCode != http.StatusNoContent {
		t.Fatalf("delete: %d", res.StatusCode)
	}
	res, _ = http.DefaultClient.Do(req)
	if res.StatusCode != http.StatusNotFound {
		t.Fatalf("delete again: %d", res.StatusCode)
	}
	if got := listSearchesReq(t, srv.URL); len(got) != 1 {
		t.Fatalf("after delete: %v", got)
	}
}

func TestSearchesRejectBadInput(t *testing.T) {
	srv, _ := newServer(t)
	for _, body := range []string{
		`{"name":"","url":"/?q=x"}`,
		`{"name":"x","url":"https://evil.example/"}`,
		`{"name":"` + strings.Repeat("a", 101) + `","url":"/?q=x"}`,
		`{"name":"a\nb","url":"/?q=x"}`,
		`not json`,
	} {
		if res := saveSearchReq(t, srv.URL, body, ""); res.StatusCode != http.StatusBadRequest {
			t.Errorf("%s: %d", body, res.StatusCode)
		}
	}
	req, _ := http.NewRequest("DELETE", srv.URL+"/searches/../../etc", nil)
	if res, _ := http.DefaultClient.Do(req); res.StatusCode == http.StatusNoContent {
		t.Error("path traversal deleted something")
	}
}
