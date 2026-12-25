package main

import (
	"bytes"
	"encoding/hex"
	"errors"
	"math"
)

// PES writer (version 1, as EmbroideryStudio exports it): a PES part with the thread codes
// and names, and the PEC part that the machine sews.

// Brother's palette as ES uses it: entry 0 is unused, later entries are never chosen.
var brother = [54]uint32{0, 0x0E1F7C, 0x0A55A3, 0x008777, 0x4B6BAF, 0xED171F, 0xD15C00, 0x913697, 0xE49ACB, 0x915FAC,
	0x9ED67D, 0xE8A900, 0xFEBA35, 0xFFFF00, 0x70BC1F, 0xBA9800, 0xA8A8A8, 0x7D6F00, 0xFFFFB3, 0x4F5556,
	0x000000, 0x0B3D91, 0x770176, 0x293133, 0x2A1301, 0xF64A8A, 0xB27624, 0xFCBBC5, 0xFE370F, 0xF0F0F0,
	0x6A1C8A, 0xA8DDC4, 0x2584BB, 0xFEB343, 0xFFF36B, 0xD0A660, 0xD15400, 0x66BA49, 0x134A46, 0x878787,
	0xD8CCC6, 0x435607, 0xFDD9DE, 0xF993BC, 0x003822, 0xB2AFD4, 0x686AB0, 0xEFE3B9, 0xF73866, 0xB54B64,
	0x132B1A, 0xC70156, 0xFE9E32, 0xA8DEEB}

func brotherIndex(c [3]byte) byte {
	best, at := math.MaxInt, 0
	for i, p := range brother[1:] {
		r, g, b := int(c[0])-int(p>>16), int(c[1])-int(p>>8&255), int(c[2])-int(p&255)
		if d := r*r + g*g + b*b; d < best {
			best, at = d, i+1
		}
	}
	return byte(at)
}

// pesPage is the fixed page and hoop description between the name and the threads.
var pesPage, _ = hex.DecodeString("0000000000000000ff001701db006d005600000000c800c80007006400070013" +
	"000100000000006400010001000000000001000a0000000000000000803f0000" +
	"0000000000000000803f000000000000000000000000000000000400000000000000")

type buffer struct{ bytes.Buffer }

func (b *buffer) u16(v ...int) {
	for _, x := range v {
		b.Write([]byte{byte(x), byte(x >> 8)})
	}
}

func (b *buffer) text(s string) {
	t := toCP1252(s)
	t = t[:min(len(t), 255)]
	b.WriteByte(byte(len(t)))
	b.Write(t)
}

// tenth is 1/180 mm in 0.1 mm, half away from zero.
func tenth(v int) int { return int(math.Round(float64(v) / 18)) }

type xy struct{ x, y int }

type segment struct {
	jump  bool
	color int
	pts   []xy
}

const (
	maxMove   = 2047 // of one PEC record, 0.1 mm
	maxTie    = 20.0 // length of the tie-in, 0.1 mm
	thumbW    = 48
	thumbH    = 38
	thumbSize = thumbW / 8 * thumbH
)

// stops is the thread of every colour block: one more than there are colour changes.
func (d *Design) stops() []Thread {
	n := 1
	for _, p := range d.points {
		if p.Label == color {
			n++
		}
	}
	out := append([]Thread{}, d.Colors[:min(n, len(d.Colors))]...)
	for len(out) < n {
		t := Thread{Hex: "#000000"}
		if len(out) > 0 {
			t = out[len(out)-1]
		}
		out = append(out, t)
	}
	return out
}

func (d *Design) pes(name string) ([]byte, error) {
	threads := d.stops()
	if len(threads) > 256 {
		return nil, errors.New("too many colour changes for a PES file")
	}
	// ES rounds every point from the first point of the design
	o := d.points[0]
	at := func(p Point) xy { return xy{tenth(p.X - o.X), tenth(p.Y - o.Y)} }

	segs := segments(d.points, at)
	lo, hi := segs[0].pts[0], segs[0].pts[0]
	for _, s := range segs {
		for _, p := range s.pts {
			lo, hi = xy{min(lo.x, p.x), min(lo.y, p.y)}, xy{max(hi.x, p.x), max(hi.y, p.y)}
		}
	}
	w, h := hi.x-lo.x, hi.y-lo.y
	if max(-lo.x, hi.x, -lo.y, hi.y, w, h) > math.MaxInt16-1000 {
		return nil, errors.New("the design is too large for a PES file")
	}

	var b buffer
	b.WriteString("#PES0100\x00\x00\x00\x00\x01\x0010")
	b.text(name)
	b.Write(pesPage)
	b.u16(len(threads))
	for _, t := range threads {
		b.text(t.OriginalCode)
		b.Write(t.rgb[:])
		b.Write(make([]byte, 5))
		b.text(t.Name)
		b.text(t.Chart)
		b.WriteByte(0)
	}
	b.u16(1, 0xffff, 0, 7)
	b.WriteString("CEmbOne")
	box := []int{1000 - w/2, 1000 - h/2, 1000 + w/2, 1000 + h/2}
	b.u16(box...)
	b.u16(box...)
	for _, v := range []float32{1, 0, 0, 1, 1000 + float32(o.X)/18, 1000 + float32(o.Y)/18} {
		b.Write(le.AppendUint32(nil, math.Float32bits(v)))
	}
	b.u16(1, lo.x, hi.y, w, h, 0, 0, 0, 0)
	b.u16(len(segs), 0xffff, 0, 7)
	b.WriteString("CSewSeg")
	var starts []int
	for i, s := range segs {
		if i > 0 {
			b.u16(0x8003)
		}
		kind := 0
		if s.jump {
			kind = 1
		}
		if len(starts) == 0 || starts[len(starts)-1] != s.color {
			starts = append(starts, i, s.color)
		}
		b.u16(kind, s.color, 0xffff, len(s.pts), len(s.pts)>>16)
		for _, p := range s.pts {
			b.u16(p.x, p.y)
		}
	}
	b.u16(len(starts) / 2)
	b.u16(starts...)
	b.Write(make([]byte, 16))
	for i := range threads {
		b.u16(0, 0, i, 0, 1, 0)
	}
	pec := b.Len()
	d.pec(&b, name, threads, segs, lo, w, h)
	out := b.Bytes()
	le.PutUint32(out[8:], uint32(pec))
	return out, nil
}

// segments splits the points into runs of stitches and runs of jumps, one thread each.
func segments(pts []Point, at func(Point) xy) []segment {
	var out []segment
	prev, thread := at(pts[1]), 0
	add := func(isJump, fresh bool, p xy) {
		if fresh || len(out) == 0 || out[len(out)-1].jump != isJump {
			out = append(out, segment{isJump, thread, []xy{prev}})
		}
		s := &out[len(out)-1]
		s.pts = append(s.pts, p)
		prev = p
	}
	for _, p := range pts[2 : len(pts)-1] {
		switch p.Label {
		case color:
			thread++
			add(false, true, at(p))
		case jump:
			add(true, false, at(p))
		case stitch: // a travel ends where the needle goes down, and the stitches start there
			landing := len(out) > 0 && out[len(out)-1].jump
			add(landing, false, at(p))
			if landing {
				out = append(out, segment{false, thread, []xy{prev}})
			}
		}
	}
	if len(out) == 0 {
		add(false, true, prev)
	}
	return out
}

func (d *Design) pec(b *buffer, name string, threads []Thread, segs []segment, lo xy, w, h int) {
	n := len(threads)
	label := toCP1252(name)
	label = append(label[:min(len(label), 8)], bytes.Repeat([]byte{' '}, 16)...)[:16]
	head := append([]byte("LA:"), label...)
	head = append(head, "\r           \xff\xff\x00\x06&    d \x00 \x00\xff  "...)
	head = append(head, byte(n-1))
	for _, t := range threads {
		head = append(head, brotherIndex(t.rgb))
	}
	head = append(head, bytes.Repeat([]byte{' '}, max(0, 512-len(head)))...)
	b.Write(head[:512])

	start := b.Len()
	b.Write([]byte{0, 0, 0, 0, 0, 0x31, 0xff, 0xf0})
	b.u16(w, h, 480, 432)
	first, rec := d.pecStitches()
	for _, v := range []int{first.x - lo.x, first.y - lo.y} {
		b.Write([]byte{0x90 | byte(v>>8&15), byte(v)})
	}
	b.Write(rec)
	size := b.Len() - start
	copy(b.Bytes()[start+2:], []byte{byte(size), byte(size >> 8), byte(size >> 16)})

	b.Write(thumbnail(segs, -1, lo, w, h))
	for i := range threads {
		b.Write(thumbnail(segs, i, lo, w, h))
	}

	// Wilcom's own addition: the palette again, a 48 x 24 picture of each thread code (left
	// blank here) and the true colours. Wilcom's palette in this place has entries above 64
	// that are not known, so a few colours get the nearest basic entry instead.
	const codePicture = 48 / 8 * 24
	b.Write(head[48 : 48+128])
	b.Write(make([]byte, codePicture*n))
	for _, t := range threads {
		b.Write(t.rgb[:])
	}
	b.u16(0)
	b.Write(bytes.Repeat([]byte{0xfe, 0xff, 0xff}, n))
}

// pecStitches writes the sewing records and returns where the needle first goes down.
func (d *Design) pecStitches() (xy, []byte) {
	pts, o := d.points, d.points[0]
	at := func(p Point) xy { return xy{tenth(p.X - o.X), tenth(p.Y - o.Y)} }
	k, last := 2, len(pts)-1
	origin := pts[1]
	for k < last && pts[k].Label != stitch {
		if pts[k].Label == color {
			break
		}
		origin = pts[k]
		k++
	}
	if k > 2 && k < last && pts[k].Label == stitch { // the opening travel ends at the first stitch
		origin = pts[k]
		k++
	}
	// ES drops a tie-in the design already has and writes its own over the first stitch
	for i := k; i < min(k+4, last) && pts[i].Label == stitch; i++ {
		if pts[i].X == origin.X && pts[i].Y == origin.Y {
			k = i + 1
		}
	}
	first := at(origin)
	pos := first
	var out []byte
	coord := func(v, flag int) {
		if flag == 0 && v > -64 && v < 63 {
			out = append(out, byte(v)&0x7f)
			return
		}
		v &= 0xfff
		out = append(out, byte(0x80|flag|v>>8), byte(v))
	}
	var move func(p xy, flag int)
	move = func(p xy, flag int) {
		dx, dy := p.x-pos.x, p.y-pos.y
		if m := max(dx, -dx, dy, -dy); m > maxMove { // longer than a record can hold
			move(xy{pos.x + dx*maxMove/m, pos.y + dy*maxMove/m}, 0x20)
			move(p, flag)
			return
		}
		coord(dx, flag)
		coord(dy, flag)
		pos = p
	}
	if k < last && pts[k].Label == stitch {
		x, y := float64(pts[k].X-origin.X)/18, float64(pts[k].Y-origin.Y)/18
		if l := math.Hypot(x, y); l > maxTie {
			x, y = x*maxTie/l, y*maxTie/l
		}
		full := xy{first.x + int(math.Round(x)), first.y + int(math.Round(y))}
		if math.Hypot(x, y) < maxTie { // the tie-in reaches exactly to the first stitch
			full = at(pts[k])
		}
		half := func(v int) int { return int(math.Floor(float64(v)/2 + 0.5)) }
		mid := xy{first.x + half(full.x-first.x), first.y + half(full.y-first.y)}
		for _, p := range []xy{mid, full, mid, first} {
			move(p, 0)
		}
	}
	travel, changes := false, 0
	for i := k; i < last; i++ {
		p := pts[i]
		switch p.Label {
		case color:
			out = append(out, 0xfe, 0xb0, byte(2-changes%2))
			changes++
		case jump: // a travel is one trimmed move to where the needle next goes down
			if q := at(p); travel && max(q.x-pos.x, pos.x-q.x, q.y-pos.y, pos.y-q.y) > maxMove {
				move(at(pts[i-1]), 0x20)
			}
			travel = true
		case stitch:
			flag := 0
			if travel {
				flag = 0x20
			}
			move(at(p), flag)
			travel = false
		}
	}
	return first, append(out, 0xff)
}

// thumbnail draws the 48 x 38 machine-screen picture of one thread (-1: all) in its frame.
func thumbnail(segs []segment, thread int, lo xy, w, h int) []byte {
	out := make([]byte, thumbSize)
	set := func(x, y int) { out[y*thumbW/8+x/8] |= 1 << (x % 8) }
	for i := 4; i < 44; i++ {
		set(i, 1)
		set(i, 36)
	}
	for i := 4; i < 34; i++ {
		set(1, i)
		set(46, i)
	}
	for _, x := range []int{2, 3} {
		for _, y := range []int{5 - x, 32 + x} {
			set(x, y)
			set(47-x, y)
		}
	}
	const boxW, boxH = 38, 30
	scale := min(boxW/float64(max(w, 1)), boxH/float64(max(h, 1)))
	px := func(p xy) (float64, float64) {
		return 24 + (float64(p.x-lo.x)-float64(w)/2)*scale, 19 + (float64(p.y-lo.y)-float64(h)/2)*scale
	}
	for _, s := range segs {
		if s.jump || (thread >= 0 && s.color != thread) {
			continue
		}
		for i := 1; i < len(s.pts); i++ {
			x0, y0 := px(s.pts[i-1])
			x1, y1 := px(s.pts[i])
			n := int(math.Ceil(max(math.Abs(x1-x0), math.Abs(y1-y0)))) + 1
			for j := 0; j <= n; j++ {
				t := float64(j) / float64(n)
				set(min(max(int(x0+(x1-x0)*t), 0), thumbW-1), min(max(int(y0+(y1-y0)*t), 0), thumbH-1))
			}
		}
	}
	return out
}
