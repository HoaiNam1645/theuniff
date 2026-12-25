package main

import "math/bits"

// Twofish-128 (Schneier et al., 1998) in 1-bit CFB mode, used by older EMB files.

var qt = [2][4][16]byte{
	{{8, 1, 7, 13, 6, 15, 3, 2, 0, 11, 5, 9, 14, 12, 10, 4}, {14, 12, 11, 8, 1, 2, 3, 5, 15, 4, 10, 6, 7, 0, 9, 13},
		{11, 10, 5, 14, 6, 13, 9, 0, 12, 8, 15, 3, 2, 4, 7, 1}, {13, 7, 15, 4, 1, 2, 6, 14, 9, 11, 3, 0, 8, 5, 12, 10}},
	{{2, 8, 11, 13, 15, 7, 6, 14, 3, 1, 9, 4, 0, 10, 12, 5}, {1, 14, 2, 11, 4, 12, 3, 7, 6, 13, 10, 5, 15, 9, 0, 8},
		{4, 12, 7, 5, 1, 6, 9, 10, 0, 14, 13, 8, 2, 11, 3, 15}, {11, 9, 5, 1, 12, 3, 13, 14, 6, 4, 7, 15, 2, 0, 8, 10}},
}

var mds = [4][4]int{{0x01, 0xEF, 0x5B, 0x5B}, {0x5B, 0xEF, 0xEF, 0x01}, {0xEF, 0x5B, 0x01, 0xEF}, {0xEF, 0x01, 0xEF, 0x5B}}

var rs = [4][8]int{{0x01, 0xA4, 0x55, 0x87, 0x5A, 0x58, 0xDB, 0x9E}, {0xA4, 0x56, 0x82, 0xF3, 0x1E, 0xC6, 0x68, 0xE5},
	{0x02, 0xA1, 0xFC, 0xC1, 0x47, 0xAE, 0x3D, 0x19}, {0xA4, 0x55, 0x87, 0x5A, 0x58, 0xDB, 0x9E, 0x03}}

// which q box each input byte goes through, first to last
var qChain = [4][3]int{{0, 0, 1}, {1, 0, 0}, {0, 1, 1}, {1, 1, 0}}

var qBox = func() (q [2][256]byte) {
	for n := range q {
		for x := range 256 {
			a, b := byte(x>>4), byte(x&15)
			mix := func() {
				a, b = a^b, a^(b>>1|b<<3)&15^(a<<3)&15
			}
			mix()
			a, b = qt[n][0][a], qt[n][1][b]
			mix()
			q[n][x] = qt[n][3][b]<<4 | qt[n][2][a]
		}
	}
	return
}()

func gfMul(a, b, poly int) (r int) {
	for ; b > 0; b >>= 1 {
		if b&1 != 0 {
			r ^= a
		}
		if a <<= 1; a&0x100 != 0 {
			a ^= poly
		}
	}
	return
}

func mdsColumn(i int, y byte) (v uint32) {
	for r := range 4 {
		v |= uint32(gfMul(mds[r][i], int(y), 0x169)) << (8 * r)
	}
	return
}

func keyed(i int, x byte, l0, l1 uint32) uint32 {
	c := qChain[i]
	y := qBox[c[0]][x] ^ byte(l1>>(8*i))
	y = qBox[c[1]][y] ^ byte(l0>>(8*i))
	return mdsColumn(i, qBox[c[2]][y])
}

type twofish struct {
	k [40]uint32
	t [4][256]uint32
}

func newTwofish(key []byte) *twofish {
	c := &twofish{}
	var m [4]uint32
	for i := range m {
		m[i] = le.Uint32(key[4*i:])
	}
	var s [2]uint32
	for i := range s {
		for r := range 4 {
			acc := 0
			for n := range 8 {
				acc ^= gfMul(rs[r][n], int(key[8*i+n]), 0x14D)
			}
			s[i] |= uint32(acc) << (8 * r)
		}
	}
	h := func(x byte, l0, l1 uint32) (v uint32) {
		for i := range 4 {
			v ^= keyed(i, x, l0, l1)
		}
		return
	}
	for i := range 20 {
		a := h(byte(2*i), m[0], m[2])
		b := bits.RotateLeft32(h(byte(2*i+1), m[1], m[3]), 8)
		c.k[2*i], c.k[2*i+1] = a+b, bits.RotateLeft32(a+2*b, 9)
	}
	for i := range 4 {
		for x := range 256 {
			c.t[i][x] = keyed(i, byte(x), s[1], s[0])
		}
	}
	return c
}

func (c *twofish) g(x uint32) uint32 {
	return c.t[0][byte(x)] ^ c.t[1][byte(x>>8)] ^ c.t[2][byte(x>>16)] ^ c.t[3][x>>24]
}

func (c *twofish) encrypt(b *[16]byte) (out [16]byte) {
	var r [4]uint32
	for i := range r {
		r[i] = le.Uint32(b[4*i:]) ^ c.k[i]
	}
	for n := range 16 {
		t0, t1 := c.g(r[0]), c.g(bits.RotateLeft32(r[1], 8))
		x := bits.RotateLeft32(r[2]^(t0+t1+c.k[2*n+8]), -1)
		y := bits.RotateLeft32(r[3], 1) ^ (t0 + 2*t1 + c.k[2*n+9])
		r = [4]uint32{x, y, r[0], r[1]}
	}
	for i := range r {
		le.PutUint32(out[4*i:], r[(i+2)%4]^c.k[4+i])
	}
	return
}

func (c *twofish) cfb1Decrypt(iv, data []byte) []byte {
	var reg [16]byte
	copy(reg[:], iv)
	out := make([]byte, len(data))
	for n := range len(data) * 8 {
		x := c.encrypt(&reg)
		sh := 7 - n&7
		bit := data[n>>3] >> sh & 1
		out[n>>3] |= (bit ^ x[0]>>7) << sh
		for i := range 15 {
			reg[i] = reg[i]<<1 | reg[i+1]>>7
		}
		reg[15] = reg[15]<<1 | bit
	}
	return out
}
