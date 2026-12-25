// embconv reads Wilcom EMB files and writes their information, a PES and a picture.
//
//	embconv info design.EMB                     information and threads as JSON
//	embconv pes  design.EMB [-o out.pes]
//	embconv png  design.EMB [-o out.png] [-size 2048] [-bg ffffff]
//	embconv all  design.EMB [-o folder]         JSON, PES and PNG
//	embconv serve [-listen 127.0.0.1:8400]
//
// pes, png, all and serve read the key from the user's IMPORT.DLL: -dll or WILCOM_IMPORT_DLL.
package main

import (
	"encoding/hex"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"time"
)

const (
	defaultSize = 2048
	maxSize     = 8192
	maxUpload   = 64 << 20
)

func parseColor(s string) (*[3]byte, error) {
	if s == "" || s == "transparent" {
		return nil, nil
	}
	b, err := hex.DecodeString(strings.TrimPrefix(s, "#"))
	if err != nil || len(b) != 3 {
		return nil, errors.New("the background must look like ffffff")
	}
	return (*[3]byte)(b), nil
}

func checkSize(n int) error {
	if n < 16 || n > maxSize {
		return fmt.Errorf("the size must be 16 to %d", maxSize)
	}
	return nil
}

func asJSON(v any) []byte {
	b, _ := json.MarshalIndent(v, "", "  ")
	return append(b, '\n')
}

func run(cmd string, args []string) error {
	fs := flag.NewFlagSet(cmd, flag.ExitOnError)
	fs.StringVar(&dllPath, "dll", defaultDLL(), "path of Wilcom's IMPORT.DLL")
	out := fs.String("o", "", "output file, or folder for all")
	size := fs.Int("size", defaultSize, "picture width and height, pixels")
	bg := fs.String("bg", "", "picture background, for example ffffff (default transparent)")
	listen := fs.String("listen", "127.0.0.1:8400", "address of the server")
	var files []string
	for fs.Parse(args); fs.NArg() > 0; fs.Parse(args) { // options may follow the file name
		files = append(files, fs.Arg(0))
		args = fs.Args()[1:]
	}
	if cmd == "serve" {
		return serve(*listen)
	}
	if len(files) != 1 {
		return errors.New("give one EMB file")
	}
	back, err := parseColor(*bg)
	if err == nil {
		err = checkSize(*size)
	}
	if err != nil {
		return err
	}
	data, err := os.ReadFile(files[0])
	if err != nil {
		return err
	}
	d, err := open(data, cmd != "info")
	if err != nil {
		return err
	}
	name := strings.TrimSuffix(filepath.Base(files[0]), filepath.Ext(files[0]))
	target := func(ext string) string {
		switch {
		case cmd == "all":
			return filepath.Join(*out, name+ext)
		case *out != "":
			return *out
		}
		return name + ext
	}
	write := func(ext string, b []byte, err error) error {
		if err != nil {
			return err
		}
		fmt.Println(target(ext))
		return os.WriteFile(target(ext), b, 0o644)
	}
	if cmd == "all" && *out != "" {
		if err := os.MkdirAll(*out, 0o755); err != nil {
			return err
		}
	}
	if cmd == "info" {
		_, err = os.Stdout.Write(asJSON(d))
		return err
	}
	if cmd == "all" {
		if err := write(".json", asJSON(d), nil); err != nil {
			return err
		}
	}
	if cmd != "png" {
		b, err := d.pes(name)
		if err := write(".pes", b, err); err != nil {
			return err
		}
	}
	if cmd != "pes" {
		b, err := d.render(*size, back)
		return write(".png", b, err)
	}
	return nil
}

func defaultDLL() string {
	if p := os.Getenv("WILCOM_IMPORT_DLL"); p != "" {
		return p
	}
	exe, _ := os.Executable()
	return filepath.Join(filepath.Dir(exe), "IMPORT.DLL")
}

// serve answers POST /info, /pes, /png and /preview; the body is the EMB file.
func serve(listen string) error {
	if _, err := keyTable(); err != nil {
		return err
	}
	slots := make(chan struct{}, max(1, runtime.NumCPU())) // pictures take 16 MB each
	handle := func(stitches bool, contentType string, make func(*Design, url.Values) ([]byte, error)) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) {
			data, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxUpload))
			if err != nil {
				http.Error(w, "cannot read the upload", http.StatusBadRequest)
				return
			}
			slots <- struct{}{}
			defer func() { <-slots }()
			d, err := open(data, stitches)
			var b []byte
			if err == nil {
				b, err = make(d, r.URL.Query())
			}
			if err != nil {
				http.Error(w, err.Error(), http.StatusUnprocessableEntity)
				return
			}
			w.Header().Set("Content-Type", contentType)
			w.Header().Set("Content-Length", strconv.Itoa(len(b)))
			w.Write(b)
		}
	}
	mux := http.NewServeMux()
	mux.HandleFunc("POST /info", handle(false, "application/json", func(d *Design, _ url.Values) ([]byte, error) {
		return asJSON(d), nil
	}))
	mux.HandleFunc("POST /preview", handle(false, "image/jpeg", func(d *Design, _ url.Values) ([]byte, error) {
		if d.preview == nil {
			return nil, errors.New("no preview stored in this EMB")
		}
		return d.preview, nil
	}))
	mux.HandleFunc("POST /pes", handle(true, "application/octet-stream", func(d *Design, q url.Values) ([]byte, error) {
		name := q.Get("name")
		if ext := filepath.Ext(name); strings.EqualFold(ext, ".emb") {
			name = strings.TrimSuffix(name, ext)
		}
		return d.pes(name)
	}))
	mux.HandleFunc("POST /png", handle(true, "image/png", func(d *Design, q url.Values) ([]byte, error) {
		size := defaultSize
		if s := q.Get("size"); s != "" {
			size, _ = strconv.Atoi(s)
		}
		if err := checkSize(size); err != nil {
			return nil, err
		}
		bg, err := parseColor(q.Get("bg"))
		if err != nil {
			return nil, err
		}
		return d.render(size, bg)
	}))
	log.Printf("listening on http://%s", listen)
	s := &http.Server{Addr: listen, Handler: mux, ReadTimeout: time.Minute, WriteTimeout: 2 * time.Minute}
	return s.ListenAndServe()
}

func main() {
	if len(os.Args) > 1 {
		switch os.Args[1] {
		case "info", "pes", "png", "all", "serve":
			if err := run(os.Args[1], os.Args[2:]); err != nil {
				fmt.Fprintln(os.Stderr, "embconv:", err)
				os.Exit(1)
			}
			return
		}
	}
	fmt.Fprintln(os.Stderr, "usage: embconv info|pes|png|all design.EMB [-o out] [-size 2048] [-bg ffffff] [-dll IMPORT.DLL]\n       embconv serve [-listen 127.0.0.1:8400] [-dll IMPORT.DLL]")
	os.Exit(2)
}
