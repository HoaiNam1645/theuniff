package main

import (
	"bytes"
	"compress/zlib"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"os"
	"sync"
)

// Decryption of the DesignDocument stream. The key table is rebuilt from the user's own
// IMPORT.DLL, which is read as data and never executed; no Wilcom key is stored here.

const (
	keyMask  = 0xebf228b6
	rc4Drop  = 0x7e8
	k2VA     = 0x18063bb20
	k2Len    = 0x41
	k3VA     = 0x18063bb70
	k3Len    = 0x40
	maxPlain = 256 << 20 // refuse a design that inflates to more than this
)

type rc4 struct {
	s    [256]byte
	i, j byte
}

func newRC4(key []byte) *rc4 {
	c := &rc4{}
	for i := range c.s {
		c.s[i] = byte(i)
	}
	var j byte
	for i := range c.s {
		j += key[i%len(key)] + c.s[i]
		c.s[i], c.s[j] = c.s[j], c.s[i]
	}
	for i := 0; i < rc4Drop; i++ {
		c.next()
	}
	return c
}

func (c *rc4) next() byte {
	c.i++
	c.j += c.s[c.i]
	c.s[c.i], c.s[c.j] = c.s[c.j], c.s[c.i]
	return c.s[c.s[c.i]+c.s[c.j]]
}

// dllString reads n printable bytes at a virtual address of a 64-bit PE file.
func dllString(d []byte, va uint64, n int) (s []byte, err error) {
	bad := errors.New("unsupported IMPORT.DLL build")
	defer func() {
		if recover() != nil {
			s, err = nil, bad
		}
	}()
	pe := int(le.Uint32(d[0x3c:]))
	rva := va - le.Uint64(d[pe+48:])
	table := pe + 24 + int(le.Uint16(d[pe+20:]))
	for i := 0; i < int(le.Uint16(d[pe+6:])); i++ {
		h := d[table+40*i:]
		vsize, addr, rsize, raw := le.Uint32(h[8:]), uint64(le.Uint32(h[12:])), le.Uint32(h[16:]), uint64(le.Uint32(h[20:]))
		if rva < addr || rva >= addr+uint64(max(vsize, rsize)) {
			continue
		}
		at := int(rva - addr + raw)
		s = d[at : at+n]
		for _, c := range bytes.TrimRight(s, "\x00") {
			if c < 32 || c > 126 {
				return nil, bad
			}
		}
		return s, nil
	}
	return nil, bad
}

var dllPath string // set by the command line or WILCOM_IMPORT_DLL

var keyTable = sync.OnceValues(func() (*[512][k3Len]byte, error) {
	d, err := os.ReadFile(dllPath)
	if err != nil {
		return nil, fmt.Errorf("cannot read IMPORT.DLL (set -dll or WILCOM_IMPORT_DLL): %w", err)
	}
	k2, err := dllString(d, k2VA, k2Len)
	if err != nil {
		return nil, err
	}
	k3, err := dllString(d, k3VA, k3Len)
	if err != nil {
		return nil, err
	}
	c := newRC4(k2)
	var t [512][k3Len]byte
	var cur [k3Len]byte
	copy(cur[:], k3)
	for i := range t {
		for n := range cur {
			cur[n] ^= c.next()
		}
		t[i] = cur
	}
	return &t, nil
})

func decryptDesign(streams map[string][]byte) ([]byte, error) {
	aux, doc := streams["AUX_INFO"], streams["DesignDocument"]
	if len(doc) < 8 {
		return nil, errors.New("this EMB holds no design")
	}
	var plain []byte
	switch {
	case len(aux) == 9: // older files
		if s15 := le.Uint32(aux[1:]); s15 != 0 {
			return nil, fmt.Errorf("unsupported EMB encryption (mode 2, %d)", s15)
		}
		key, _ := hex.DecodeString(fmt.Sprintf("1d43f2ae%08x%08x%08x", 0, 0, 0))
		iv, _ := hex.DecodeString("a885f60d87e90b71c20a81bcc3498af1")
		plain = newTwofish(key).cfb1Decrypt(iv, doc)
	case len(aux) >= 17:
		s15, mode, idx := le.Uint32(aux[1:]), le.Uint32(aux[9:]), le.Uint32(aux[13:])
		if mode != 3 || s15 != 0 {
			return nil, fmt.Errorf("unsupported EMB encryption (mode %d, %d)", mode, s15)
		}
		t, err := keyTable()
		if err != nil {
			return nil, err
		}
		key := append([]byte{}, t[idx%512][:]...)
		for i := 0; i < 3; i++ { // seed, s15 and 0, each masked; all three are zero here
			key = le.AppendUint32(key, keyMask)
		}
		c := newRC4(key)
		plain = make([]byte, len(doc))
		for i, v := range doc {
			plain[i] = v ^ c.next()
		}
	default:
		return nil, errors.New("unsupported EMB version")
	}
	size := le.Uint32(plain)
	if size > maxPlain {
		return nil, errors.New("cannot decrypt this EMB")
	}
	z, err := zlib.NewReader(bytes.NewReader(plain[4:]))
	if err != nil {
		return nil, errors.New("cannot decrypt this EMB")
	}
	raw, err := io.ReadAll(io.LimitReader(z, int64(size)+1))
	if err != nil || len(raw) != int(size) {
		return nil, errors.New("cannot decrypt this EMB")
	}
	return raw, nil
}
