package main

import (
	"bytes"
	"encoding/json"
	"io"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"testing"
	"time"
)

// TestMain lets a test start the real program: with VESQIRA_TEST_MAIN set, this binary is the server.
func TestMain(m *testing.M) {
	if os.Getenv("VESQIRA_TEST_MAIN") != "" {
		main()
		return
	}
	os.Exit(m.Run())
}

// The workers open only absolute paths, so a data folder given (or defaulted) relative to the working directory must still give an
// analysis a result that can be registered.
func TestAnalysisWithRelativeDataFolder(t *testing.T) {
	if err := exec.Command("python3", "-c", "import astropy").Run(); err != nil {
		if os.Getenv("VESQIRA_REQUIRE_WORKER") != "" {
			t.Fatalf("python3 with astropy is required: %v", err)
		}
		t.Skip("python3 with astropy not available; set VESQIRA_REQUIRE_WORKER=1 to make this fatal")
	}
	repo, err := filepath.Abs("../..")
	if err != nil {
		t.Fatal(err)
	}
	for _, c := range []struct {
		name, derived string
		args          []string
	}{
		{"relative --data-dir", "data/derived", []string{"--data-dir", "data"}},
		{"no --data-dir", "derived", nil},
	} {
		t.Run(c.name, func(t *testing.T) {
			t.Parallel()
			cwd, err := filepath.EvalSymlinks(t.TempDir())
			if err != nil {
				t.Fatal(err)
			}
			src := filepath.Join(cwd, "src")
			if err := os.Mkdir(src, 0o700); err != nil {
				t.Fatal(err)
			}
			gen := exec.Command("python3", filepath.Join(repo, "fixtures/generate.py"), src)
			gen.Dir = filepath.Join(repo, "fixtures")
			if out, err := gen.CombinedOutput(); err != nil {
				t.Fatalf("%v\n%s", err, out)
			}

			l, err := net.Listen("tcp", "127.0.0.1:0")
			if err != nil {
				t.Fatal(err)
			}
			addr := l.Addr().String()
			l.Close()
			var logs bytes.Buffer
			cmd := exec.Command(os.Args[0], append([]string{"--addr", addr, "--plane-worker", filepath.Join(repo, "services/scientific-worker/plane_worker.py"), "--root", "src"}, c.args...)...)
			cmd.Dir, cmd.Env, cmd.Stdout, cmd.Stderr = cwd, append(os.Environ(), "VESQIRA_TEST_MAIN=1"), &logs, &logs
			if err := cmd.Start(); err != nil {
				t.Fatal(err)
			}
			t.Cleanup(func() {
				_ = cmd.Process.Signal(os.Interrupt)
				_ = cmd.Wait()
				if t.Failed() {
					t.Logf("server output:\n%s", logs.String())
				}
			})
			for deadline := time.Now().Add(20 * time.Second); ; time.Sleep(50 * time.Millisecond) {
				if conn, err := net.Dial("tcp", addr); err == nil {
					conn.Close()
					break
				}
				if time.Now().After(deadline) {
					t.Fatal("the server did not start")
				}
			}

			post := func(path string, in any, out any) {
				t.Helper()
				b, _ := json.Marshal(in)
				res, err := http.Post("http://"+addr+path, "application/json", bytes.NewReader(b))
				if err != nil {
					t.Fatal(err)
				}
				defer res.Body.Close()
				body, _ := io.ReadAll(res.Body)
				if res.StatusCode != http.StatusCreated {
					t.Fatalf("POST %s: %d %s", path, res.StatusCode, body)
				}
				if err := json.Unmarshal(body, out); err != nil {
					t.Fatal(err)
				}
			}
			type dataset struct {
				ID   int64  `json:"id"`
				Path string `json:"path"`
			}
			var cube dataset
			post("/api/datasets", map[string]any{"path": filepath.Join(src, "hi_cube.fits")}, &cube)
			var result struct {
				Dataset dataset `json:"dataset"`
			}
			post("/api/analysis", map[string]any{"op": "slab", "datasetId": cube.ID, "params": map[string]string{"chanStart": "0", "chanEnd": "2"}}, &result)
			if got, want := filepath.Dir(result.Dataset.Path), filepath.Join(cwd, c.derived); got != want {
				t.Errorf("the result was registered in %q, want %q", got, want)
			}
		})
	}
}
