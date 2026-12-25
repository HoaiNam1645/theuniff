package main

import (
	"bytes"
	"image"
	"image/png"
	"math"
)

const (
	threadWidth = 0.4 * 180 // 40 wt thread, 1/180 mm
	marginPart  = 0.03      // empty border on each side
)

// render draws the design as sewn thread on a size x size picture, whole and centred.
// bg nil leaves the background transparent.
func (d *Design) render(size int, bg *[3]byte) ([]byte, error) {
	threads := d.stops()
	x0, y0, x1, y1 := math.MaxInt, math.MaxInt, math.MinInt, math.MinInt
	for i := 1; i < len(d.points)-1; i++ {
		if p := d.points[i]; p.Label == stitch {
			x0, y0, x1, y1 = min(x0, p.X), min(y0, p.Y), max(x1, p.X), max(y1, p.Y)
		}
	}
	if x0 > x1 {
		x0, y0, x1, y1 = 0, 0, 0, 0
	}
	span := float64(max(x1-x0, y1-y0)) + threadWidth
	scale := float64(size) * (1 - 2*marginPart) / span
	cx, cy, mid := float64(x0+x1)/2, float64(y0+y1)/2, float64(size)/2
	pos := func(p Point) (float64, float64) {
		return mid + (float64(p.X)-cx)*scale, mid + (float64(p.Y)-cy)*scale
	}

	img := image.NewNRGBA(image.Rect(0, 0, size, size))
	if bg != nil {
		for i := 0; i < len(img.Pix); i += 4 {
			img.Pix[i], img.Pix[i+1], img.Pix[i+2], img.Pix[i+3] = bg[0], bg[1], bg[2], 255
		}
	}
	radius := max(threadWidth*scale/2, 0.6)
	block := 0
	prev := d.points[1]
	for _, p := range d.points[2 : len(d.points)-1] {
		switch p.Label {
		case color:
			block++
		case stitch:
			if prev.Label != jump && prev.Label != color && !p.Connector { // cut thread, new thread
				ax, ay := pos(prev)
				bx, by := pos(p)
				drawThread(img, ax, ay, bx, by, radius, threads[block].rgb)
			}
		case drop:
			continue
		}
		prev = p
	}
	var out bytes.Buffer
	enc := png.Encoder{CompressionLevel: png.BestSpeed}
	err := enc.Encode(&out, img)
	return out.Bytes(), err
}

// drawThread lays one stitch over the picture: round in section, brighter in the middle of
// its length, lit from the top left.
func drawThread(img *image.NRGBA, ax, ay, bx, by, r float64, rgb [3]byte) {
	size := img.Rect.Dx()
	dx, dy := bx-ax, by-ay
	length := math.Hypot(dx, dy)
	if length < 1e-6 {
		return
	}
	ux, uy := dx/length, dy/length
	gain := 0.86 + 0.18*math.Abs(ux*0.7071-uy*0.7071)
	side := 1.0 // which edge of the thread faces the light
	if uy-ux > 0 {
		side = -1
	}
	reach := r + 0.5
	top, bottom := max(0, int(math.Floor(min(ay, by)-reach))), min(size-1, int(math.Ceil(max(ay, by)+reach)))
	for y := top; y <= bottom; y++ {
		fy := float64(y) + 0.5
		left, right := min(ax, bx)-reach, max(ax, bx)+reach
		if math.Abs(uy) > 1e-3 { // only the part of the row near the line
			at, half := ax+(fy-ay)*ux/uy, reach/math.Abs(uy)
			left, right = max(left, at-half), min(right, at+half)
		}
		for x := max(0, int(math.Floor(left))); x <= min(size-1, int(math.Ceil(right))); x++ {
			px, py := float64(x)+0.5-ax, fy-ay
			along, across := px*ux+py*uy, py*ux-px*uy
			dist := math.Abs(across)
			if over := max(-along, along-length); over > 0 {
				dist = math.Hypot(across, over)
			}
			cover := min(1, reach-dist)
			if cover <= 0 {
				continue
			}
			t := min(max(along/length, 0), 1)
			s := min(max(across/r, -1), 1)
			lit := gain * (0.54 + 0.58*math.Sqrt(1-s*s*0.95) - 0.10*s*side) * (0.88 + 0.5*t*(1-t))
			shine := max(0, lit-0.98) * 0.9
			i := img.PixOffset(x, y)
			pix := img.Pix[i : i+4]
			under := float64(pix[3]) / 255 * (1 - cover)
			alpha := cover + under
			for c := range 3 {
				v := float64(rgb[c])*min(lit, 1.08) + (255-float64(rgb[c]))*shine
				pix[c] = byte(min(255, max(0, (v*cover+float64(pix[c])*under)/alpha+0.5)))
			}
			pix[3] = byte(alpha*255 + 0.5)
		}
	}
}
