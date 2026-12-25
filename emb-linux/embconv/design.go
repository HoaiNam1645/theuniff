package main

import (
	"bytes"
	"compress/zlib"
	"errors"
	"fmt"
	"io"
	"math"
	"strconv"
	"strings"
)

// Point labels, as Wilcom's own writers treat the points.
const (
	origin = 'O'
	stitch = 'S'
	jump   = 'J'
	color  = 'C'
	end    = 'E'
	drop   = 'X' // not written
)

// Point is in 1/180 mm, y down.
type Point struct {
	X, Y      int
	Label     byte
	Connector bool // sewn between two objects without a cut; Wilcom's pictures leave it out
}

type Thread struct {
	Sequence     int    `json:"sequence"`
	Code         string `json:"code"`
	OriginalCode string `json:"original_code"`
	Name         string `json:"name"`
	Chart        string `json:"chart"`
	Stitches     int    `json:"stitch_count"`
	Hex          string `json:"rgb_hex"`
	rgb          [3]byte
}

type Info struct {
	Stitches int     `json:"stitch_count"`
	Trims    int     `json:"trims"`
	Width    float64 `json:"width_mm"`
	Height   float64 `json:"height_mm"`
	Colors   int     `json:"color_count"`
	Stops    int     `json:"stops"`
	Machine  string  `json:"machine"`
}

type Design struct {
	Info    Info     `json:"info"`
	Colors  []Thread `json:"colors"`
	points  []Point
	preview []byte
}

// readInfo reads the unencrypted part of an EMB: figures, threads and the stored preview.
func readInfo(streams map[string][]byte) (d *Design, err error) {
	defer func() {
		if recover() != nil {
			d, err = nil, errors.New("damaged design information")
		}
	}()
	raw := streams["\x05WilcomDesignInformationDDD"]
	if raw == nil {
		return nil, errors.New("no design information in this EMB")
	}
	ints, texts := map[uint32]int{}, map[uint32]string{}
	start := int(le.Uint32(raw[44:]))
	for k := range int(le.Uint32(raw[start+4:])) {
		id, at := le.Uint32(raw[start+8+8*k:]), start+int(le.Uint32(raw[start+12+8*k:]))
		switch le.Uint16(raw[at:]) {
		case 3:
			ints[id] = int(int32(le.Uint32(raw[at+4:])))
		case 5:
			ints[id] = int(math.Round(math.Float64frombits(le.Uint64(raw[at+4:]))))
		case 30, 65:
			n := int(le.Uint32(raw[at+4:]))
			texts[id] = cp1252(raw[at+8 : at+8+n])
		}
	}
	d = &Design{Colors: []Thread{}}
	seen := map[string]bool{}
	for line := range strings.SplitSeq(texts[34], "\n") {
		f := strings.Split(line, "\t")
		if len(f) < 10 {
			continue
		}
		if _, err := strconv.Atoi(strings.TrimSpace(f[0])); err != nil {
			continue
		}
		n, _ := strconv.Atoi(strings.TrimSpace(f[3]))
		bgr, _ := strconv.Atoi(strings.TrimSpace(f[9]))
		t := Thread{Sequence: len(d.Colors) + 1, Code: shortCode(f[5], f[7]), OriginalCode: f[5], Name: f[6], Chart: f[7],
			Stitches: n, rgb: [3]byte{byte(bgr), byte(bgr >> 8), byte(bgr >> 16)}}
		t.Hex = fmt.Sprintf("#%02X%02X%02X", t.rgb[0], t.rgb[1], t.rgb[2])
		seen[t.Hex] = true
		d.Colors = append(d.Colors, t)
	}
	mm := func(id uint32) float64 { // from 1/180 mm, to the exact nearest 0.1
		v, _ := strconv.ParseFloat(strconv.FormatFloat(float64(ints[id])/180, 'f', 1, 64), 64)
		return v
	}
	d.Info = Info{Stitches: ints[6], Trims: ints[5], Width: mm(17), Height: mm(16), Colors: len(seen), Stops: len(d.Colors),
		Machine: strings.TrimRight(texts[19], "\x00")}
	if s := streams["TRUEVIEW_ICON"]; len(s) > 4 {
		if z, err := zlib.NewReader(bytes.NewReader(s[4:])); err == nil {
			if jpg, err := io.ReadAll(io.LimitReader(z, 4<<20)); err == nil && bytes.HasPrefix(jpg, []byte("\xff\xd8")) {
				d.preview = jpg
			}
		}
	}
	return d, nil
}

// shortCode turns this shop's '27-7878' and '7878-27' into '27'.
func shortCode(code, chart string) string {
	a, b, ok := strings.Cut(code, "-")
	x, e1 := strconv.ParseUint(a, 10, 32)
	y, e2 := strconv.ParseUint(b, 10, 32)
	if ok && e1 == nil && e2 == nil && (chart == "Metro Pro" || chart == "Lemiex") {
		return strconv.FormatUint(min(x, y), 10)
	}
	return code
}

const cp1252High = "€\ufffd‚ƒ„…†‡ˆ‰Š‹Œ\ufffdŽ\ufffd\ufffd‘’“”•–—˜™š›œ\ufffdžŸ"

var cp1252Table = []rune(cp1252High)

func cp1252(b []byte) string {
	r := make([]rune, len(b))
	for i, c := range b {
		if r[i] = rune(c); c >= 0x80 && c < 0xA0 {
			r[i] = cp1252Table[c-0x80]
		}
	}
	return string(r)
}

func toCP1252(s string) []byte {
	var out []byte
	for _, r := range s {
		c := byte('?')
		if r < 0x80 || (r >= 0xA0 && r < 0x100) {
			c = byte(r)
		} else {
			for i, h := range cp1252Table {
				if h == r && r != 0xFFFD {
					c = byte(0x80 + i)
				}
			}
		}
		out = append(out, c)
	}
	return out
}

// axis undoes Wilcom's second-order delta coding of one coordinate.
type axis struct {
	p, d, a int
	neg     bool
}

func (x *axis) decode(code int) int {
	if code&8 == 0 {
		x.d += zigzag(code)
	} else {
		u := code&7 | code>>4<<3
		q := u >> 2
		if u&2 != 0 {
			q = ^q
		}
		if x.d = x.a + q; x.neg != (u&1 != 0) {
			x.d = ^x.d
		}
	}
	x.neg, x.a = x.d < 0, x.d
	if x.neg {
		x.a = ^x.d
	}
	x.p += x.d
	return x.p
}

func zigzag(v int) int { return v>>1 ^ -(v & 1) }

type cursor struct {
	b []byte
	i int
}

func (c *cursor) byte() int { c.i++; return int(c.b[c.i-1]) }

func (c *cursor) varint() (v int) {
	for s := 0; ; s += 7 {
		b := c.byte()
		if v |= b & 0x7f << s; b < 0x80 {
			return
		}
	}
}

// readPoints decodes the machine points and labels them with the colour changes.
func readPoints(raw []byte) (pts []Point, err error) {
	defer func() {
		if recover() != nil {
			pts, err = nil, errors.New("damaged design data")
		}
	}()
	var h [29]int
	for i := range h {
		h[i] = int(le.Uint32(raw[4*i:]))
	}
	if h[0] != 0x193866de {
		return nil, errors.New("unknown design data")
	}
	c := cursor{b: raw[h[6] : h[6]+h[7]]}
	var x, y axis
	var ys []int // with the jump flag in bit 0
	for range h[5] {
		b := c.byte()
		cx, cy := b&15, b>>4
		if cx&8 != 0 {
			cx |= c.varint() << 4
		}
		if cy&8 != 0 {
			cy |= c.varint() << 4
		}
		px, py := x.decode(cx), y.decode(cy)
		p := Point{X: px, Y: -(py >> 1), Label: stitch}
		if py&1 != 0 {
			p.Label = jump
		}
		pts, ys = append(pts, p), append(ys, py)
	}
	n := len(pts)
	if n < 4 {
		return nil, errors.New("the design has no stitches")
	}

	const fnColor, fnNeedle, fnTravel = 3, 5, 102
	at := map[int]map[int]bool{}
	c = cursor{b: raw[h[11] : h[11]+h[12]]}
	newer := h[4] > 0x13
	if newer {
		c.i += 9 * c.byte()
		macros := zigzag(c.varint())
		c.varint()
		c.i += 16 * macros
	}
	pos := 0
	for range h[13] {
		v := c.varint()
		pos += v >> 1
		c.byte()
		kind := c.byte()
		if newer {
			c.byte()
		}
		c.varint()
		if v&1 != 0 {
			c.i += 9
		}
		if at[pos] == nil {
			at[pos] = map[int]bool{}
		}
		at[pos][kind] = true
	}

	still := func(k int) bool { return k > 0 && k < n && pts[k].X == pts[k-1].X && ys[k] == ys[k-1] || k == 0 }
	pts[0].Label, pts[1].Label = origin, origin
	for k := 0; k < n; k++ { // colour changes: still points before a colour function
		if !at[k][fnTravel] {
			continue
		}
		for k+1 < n && at[k+1][fnTravel] {
			k++
		}
		if k < n {
			pts[k].Connector = true
		}
		for range 2 {
			for k < n && still(k) && at[k+1][fnColor] {
				pts[k].Label = color
				k++
			}
			if k+1 < n && still(k+1) && at[k+2][fnColor] {
				k++
			}
		}
	}
	for k := 3; k < n-1; k++ {
		if still(k) && at[k][fnNeedle] && pts[k].Label == stitch {
			pts[k].Label = color
			for _, j := range [2]int{k - 1, k + 1} {
				if still(j) && pts[j].Label == stitch {
					pts[j].Label = drop
				}
			}
		}
	}
	pts[n-1].Label = end
	return pts, nil
}

// open reads an EMB. Without stitches it needs no IMPORT.DLL.
func open(b []byte, stitches bool) (*Design, error) {
	streams, err := readOLE(b)
	if err != nil {
		return nil, err
	}
	d, err := readInfo(streams)
	if err != nil || !stitches {
		return d, err
	}
	raw, err := decryptDesign(streams)
	if err != nil {
		return nil, err
	}
	d.points, err = readPoints(raw)
	return d, err
}
