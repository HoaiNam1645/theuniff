package main

import (
	"encoding/hex"
	"os"
	"path/filepath"
	"testing"
)

func TestTwofish(t *testing.T) {
	var zero [16]byte
	if out := newTwofish(zero[:]).encrypt(&zero); hex.EncodeToString(out[:]) != "9f589f5cf6122c32b6bfec2f2ae8c35a" {
		t.Fatalf("published test vector: %x", out)
	}
	key, _ := hex.DecodeString("1d43f2ae000000000000000000000000")
	iv, _ := hex.DecodeString("a885f60d87e90b71c20a81bcc3498af1")
	data := make([]byte, 48)
	for i := range data {
		data[i] = byte(i)
	}
	const want = "5759be0e82ea3627bcde95b0104996271aada4a754167081187c7f619d0f3f1390fba857522f8434298efe504f5a938f"
	if got := hex.EncodeToString(newTwofish(key).cfb1Decrypt(iv, data)); got != want {
		t.Fatalf("CFB-1: %s", got)
	}
}

// Damaged files must give an error, never a crash. Needs EMB_SAMPLE and WILCOM_IMPORT_DLL.
func TestDamaged(t *testing.T) {
	sample := os.Getenv("EMB_SAMPLE")
	if sample == "" {
		t.Skip("EMB_SAMPLE not set")
	}
	dllPath = defaultDLL()
	good, err := os.ReadFile(filepath.Clean(sample))
	if err != nil {
		t.Fatal(err)
	}
	try := func(b []byte) {
		if d, err := open(b, true); err == nil {
			d.pes("x")
			d.render(64, nil)
		}
	}
	for n := 0; n < len(good); n += len(good)/60 + 1 {
		try(good[:n])
	}
	for i := range 300 {
		b := append([]byte{}, good...)
		b[i*7919%len(b)] ^= byte(1 + i%255)
		b[i*4%2048] ^= 0x41
		try(b)
	}
	d, err := open(good, true)
	if err != nil {
		t.Fatal(err)
	}
	saved := append([]Point{}, d.points...)
	for i := range 200 { // damage behind the checksum: labels, colours and coordinates
		d.points = append([]Point{}, saved[:4+i*3]...)
		for k := range d.points {
			switch (k*31 + i*17) % 23 {
			case 0:
				d.points[k].Label = "OSJCEX"[i%6]
			case 1:
				d.points[k].X *= 1 + i*i
			}
		}
		if i%5 == 0 {
			d.Colors = nil
		}
		d.pes("x")
		d.render(64, nil)
	}
}
