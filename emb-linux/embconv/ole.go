package main

import (
	"encoding/binary"
	"errors"
	"strings"
	"unicode/utf16"
)

// Minimal reader for OLE compound files, the container of an EMB.

var le = binary.LittleEndian

const (
	oleMagic   = "\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"
	maxRegular = 0xFFFFFFFA
)

var errOLE = errors.New("damaged EMB container")

// readOLE returns every stream of the container by name.
func readOLE(b []byte) (map[string][]byte, error) {
	if len(b) < 512 || string(b[:8]) != oleMagic {
		return nil, errors.New("not a Wilcom EMB file")
	}
	shift, miniShift := le.Uint16(b[30:]), le.Uint16(b[32:])
	if (shift != 9 && shift != 12) || miniShift != 6 {
		return nil, errOLE
	}
	size := 1 << shift
	sector := func(n uint32) ([]byte, error) {
		at := (int64(n) + 1) << shift
		if n >= maxRegular || at >= int64(len(b)) {
			return nil, errOLE
		}
		return b[at:min(at+int64(size), int64(len(b)))], nil
	}
	words := func(out []uint32, s []byte) []uint32 {
		for i := 0; i+4 <= len(s); i += 4 {
			out = append(out, le.Uint32(s[i:]))
		}
		return out
	}

	// the first 109 FAT sectors are listed in the header, the rest in the DIFAT chain
	list := words(nil, b[76:512])
	limit := len(b)/size + 2
	for n, hops := le.Uint32(b[68:]), 0; n < maxRegular; hops++ {
		s, err := sector(n)
		if err != nil || hops > limit || len(s) < size {
			return nil, errOLE
		}
		w := words(nil, s)
		list = append(list, w[:len(w)-1]...)
		n = w[len(w)-1]
	}
	var fat []uint32
	for _, n := range list {
		if n >= maxRegular {
			continue
		}
		s, err := sector(n)
		if err != nil {
			return nil, err
		}
		fat = words(fat, s)
	}
	chain := func(n uint32) ([]byte, error) {
		var out []byte
		for hops := 0; n < maxRegular; hops++ {
			s, err := sector(n)
			if err != nil || hops > limit || int(n) >= len(fat) {
				return nil, errOLE
			}
			out = append(out, s...)
			n = fat[n]
		}
		return out, nil
	}

	dir, err := chain(le.Uint32(b[48:]))
	if err != nil {
		return nil, err
	}
	rawMini, err := chain(le.Uint32(b[60:]))
	if err != nil {
		return nil, err
	}
	miniFAT := words(nil, rawMini)
	cutoff := uint64(le.Uint32(b[56:]))
	var mini []byte
	out := map[string][]byte{}
	for i := 0; i+128 <= len(dir); i += 128 {
		e := dir[i : i+128]
		n := int(le.Uint16(e[64:]))
		if n < 2 || n > 64 || (e[66] != 2 && e[66] != 5) {
			continue
		}
		start, length := le.Uint32(e[116:]), le.Uint64(e[120:])
		if shift == 9 {
			length &= 0xFFFFFFFF
		}
		if length > uint64(len(b)) {
			return nil, errOLE
		}
		if e[66] == 5 { // the root entry holds the small streams
			if mini, err = chain(start); err != nil {
				return nil, err
			}
			continue
		}
		var data []byte
		if length >= cutoff {
			if data, err = chain(start); err != nil {
				return nil, err
			}
		} else {
			for m := start; m < maxRegular && uint64(len(data)) < length; {
				at := int(m) << 6
				if int(m) >= len(miniFAT) || at >= len(mini) {
					return nil, errOLE
				}
				data = append(data, mini[at:min(at+64, len(mini))]...)
				m = miniFAT[m]
			}
		}
		if uint64(len(data)) < length {
			return nil, errOLE
		}
		u := make([]uint16, n/2-1)
		for k := range u {
			u[k] = le.Uint16(e[2*k:])
		}
		name := strings.TrimRight(string(utf16.Decode(u)), "\x00")
		if _, dup := out[name]; !dup {
			out[name] = data[:length]
		}
	}
	return out, nil
}
