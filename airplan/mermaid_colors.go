package airplan

import (
	"fmt"
	"math"
	"strconv"
)

const (
	mermaidSectionCount = 12
	mermaidVennCount    = 8

	// OKLab distances and chroma, scaled by 100.
	minSeedDistance  = 5.5
	maxDerivedChroma = 15
)

// mermaidSectionVariables returns the section colors shared by Mermaid's
// mindmap, kanban, timeline, radar, treemap, and Venn diagrams, and radar rings
// that suit them. Without them, Mermaid's dark mode darkens its own derived
// colors to black.
func mermaidSectionVariables(t ThemeTokens) map[string]any {
	background := compositeHex(t.Background, t.Background)
	token := func(value string) linearRGB { return parseLinearRGB(compositeHex(value, background)) }

	// Diagrams sit on the surface in the page and on the background elsewhere.
	pages := [2]float64{parseLinearRGB(background).luminance(), token(t.Surface).luminance()}
	luminance := mermaidSectionLuminance(pages[0], pages[1])
	fills := mermaidSectionFills([]linearRGB{
		token(t.Accent), token(t.Success), token(t.Important), token(t.Warning), token(t.Danger), token(t.Info),
	}, luminance)

	// Rounding to hex shifts contrast, so measure the colors as emitted.
	brightest := 0.0
	for i, fill := range fills {
		fills[i] = parseLinearRGB(fill.hex())
		brightest = max(brightest, fills[i].luminance())
	}
	// The label stays light because Mermaid also draws timeline connectors on
	// the page with it, which needs 3:1. Both limits stay below white, so mixing
	// toward it terminates.
	minimum := max(4.5*(brightest+0.05), min(3*(max(pages[0], pages[1])+0.05), 1)) - 0.05
	label := token(t.Foreground)
	for parseLinearRGB(label.hex()).luminance() < minimum {
		label = label.mix(linearRGB{1, 1, 1}, 0.05)
	}

	variables := map[string]any{
		// Mermaid's light gray radar rings would hide the curves. The axis color
		// repeats lineColor because Mermaid 11 drops it from a partial override.
		"radar": map[string]any{
			"axisColor":      compositeHex(t.Muted, background),
			"graticuleColor": compositeHex(t.Border, background), "graticuleOpacity": 0.15,
		},
	}
	for i, fill := range fills {
		variables[fmt.Sprintf("cScale%d", i)] = fill.hex()
		variables[fmt.Sprintf("cScaleLabel%d", i)] = label.hex()
		// Mermaid underlines nodes with this, by default in an inverted hue.
		variables[fmt.Sprintf("cScaleInv%d", i)] = fill.mix(label, 0.5).hex()
		if i < mermaidVennCount {
			variables[fmt.Sprintf("venn%d", i+1)] = fill.hex()
		}
	}
	return variables
}

// mermaidSectionLuminance picks the one luminance that all fills share. Lines
// need 3:1 against both page colors, but white labels must still reach 4.5:1.
func mermaidSectionLuminance(background, surface float64) float64 {
	// Mermaid darkens kanban columns by 10 HSL points, which turns fills below
	// this floor black.
	const darkest, lightest = 0.05, 1.05/4.6 - 0.05
	low, high := min(background, surface)+0.05, max(background, surface)+0.05
	var best, bestContrast float64
	for _, candidate := range []float64{
		3.05*high - 0.05,
		// A gray page can leave no room above it, so also try below and between.
		low/3.05 - 0.05,
		math.Sqrt(low*high) - 0.05,
	} {
		candidate = min(max(candidate, darkest), lightest)
		contrast := min(luminanceContrast(candidate, background), luminanceContrast(candidate, surface))
		if contrast >= 3 {
			return candidate
		}
		if contrast > bestContrast {
			best, bestContrast = candidate, contrast
		}
	}
	return best
}

// mermaidSectionFills keeps the distinguishable seeds, moved to one luminance,
// then fills the remaining slots with the hues farthest from those chosen.
func mermaidSectionFills(seeds []linearRGB, luminance float64) []linearRGB {
	fills := make([]linearRGB, 0, mermaidSectionCount)
	nearest := func(color linearRGB) float64 {
		distance := math.Inf(1)
		for _, fill := range fills {
			distance = min(distance, color.distance(fill))
		}
		return distance
	}

	saturation := 0.0
	for _, seed := range seeds {
		vivid, s := seed.vivid()
		saturation += s / float64(len(seeds))
		if color := vivid.withLuminance(luminance); nearest(color) >= minSeedDistance {
			fills = append(fills, color)
		}
	}
	saturation = min(max(saturation, 0.4), 0.65)

	for len(fills) < mermaidSectionCount {
		var best linearRGB
		farthest := 0.0
		for hue := 0; hue < 360; hue += 10 {
			color := hueColor(float64(hue), saturation).withLuminance(luminance)
			// Blues need far more chroma than other hues at one luminance, and
			// would stand out from the theme.
			for color.chroma() > maxDerivedChroma {
				color = color.mix(linearRGB{luminance, luminance, luminance}, 0.05)
			}
			// The margin keeps the lowest hue when floating point splits a tie.
			if distance := nearest(color); distance > farthest+1e-6 {
				best, farthest = color, distance
			}
		}
		fills = append(fills, best)
	}
	return fills
}

// linearRGB holds linear-light sRGB channels from 0 to 1.
type linearRGB [3]float64

func parseLinearRGB(value string) linearRGB {
	var c linearRGB
	for i := range c {
		n, _ := strconv.ParseUint(value[1+i*2:3+i*2], 16, 8)
		c[i] = decodeSRGB(float64(n) / 255)
	}
	return c
}

func (c linearRGB) hex() string {
	var channels [3]int
	for i, channel := range c {
		channels[i] = int(math.Round(255 * encodeSRGB(min(max(channel, 0), 1))))
	}
	return fmt.Sprintf("#%02x%02x%02x", channels[0], channels[1], channels[2])
}

func (c linearRGB) luminance() float64 {
	return 0.2126*c[0] + 0.7152*c[1] + 0.0722*c[2]
}

func luminanceContrast(a, b float64) float64 {
	return (max(a, b) + 0.05) / (min(a, b) + 0.05)
}

func (c linearRGB) mix(other linearRGB, amount float64) linearRGB {
	for i := range c {
		c[i] += (other[i] - c[i]) * amount
	}
	return c
}

// withLuminance scales the color toward black or mixes it toward white.
func (c linearRGB) withLuminance(target float64) linearRGB {
	current := c.luminance()
	if current > target {
		return c.mix(linearRGB{}, 1-target/current)
	}
	return c.mix(linearRGB{1, 1, 1}, (target-current)/(1-current))
}

// vivid returns the color at full HSV value with its saturation raised, and
// that saturation. Darkening a pastel would otherwise turn it gray.
func (c linearRGB) vivid() (linearRGB, float64) {
	for i := range c {
		c[i] = encodeSRGB(c[i])
	}
	high, low := max(c[0], c[1], c[2]), min(c[0], c[1], c[2])
	if high == low {
		return linearRGB{1, 1, 1}, 0
	}
	saturation := math.Pow((high-low)/high, 0.75)
	for i := range c {
		c[i] = decodeSRGB(1 - saturation*(high-c[i])/(high-low))
	}
	return c, saturation
}

// hueColor converts an HSV hue in degrees and a saturation at full value.
func hueColor(hue, saturation float64) linearRGB {
	var c linearRGB
	for i, offset := range [3]float64{5, 3, 1} {
		sector := math.Mod(offset+hue/60, 6)
		c[i] = decodeSRGB(1 - saturation*min(max(min(sector, 4-sector), 0), 1))
	}
	return c
}

// distance is the Euclidean OKLab distance, scaled by 100.
func (c linearRGB) distance(other linearRGB) float64 {
	a, b := c.oklab(), other.oklab()
	return 100 * math.Hypot(math.Hypot(a[0]-b[0], a[1]-b[1]), a[2]-b[2])
}

// chroma is the OKLab chroma, scaled by 100.
func (c linearRGB) chroma() float64 {
	lab := c.oklab()
	return 100 * math.Hypot(lab[1], lab[2])
}

func (c linearRGB) oklab() [3]float64 {
	l := math.Cbrt(0.4122214708*c[0] + 0.5363325363*c[1] + 0.0514459929*c[2])
	m := math.Cbrt(0.2119034982*c[0] + 0.6806995451*c[1] + 0.1073969566*c[2])
	s := math.Cbrt(0.0883024619*c[0] + 0.2817188376*c[1] + 0.6299787005*c[2])
	return [3]float64{
		0.2104542553*l + 0.7936177850*m - 0.0040720468*s,
		1.9779984951*l - 2.4285922050*m + 0.4505937099*s,
		0.0259040371*l + 0.7827717662*m - 0.8086757660*s,
	}
}

func decodeSRGB(channel float64) float64 {
	if channel <= 0.04045 {
		return channel / 12.92
	}
	return math.Pow((channel+0.055)/1.055, 2.4)
}

func encodeSRGB(channel float64) float64 {
	if channel <= 0.0031308 {
		return channel * 12.92
	}
	return 1.055*math.Pow(channel, 1/2.4) - 0.055
}
