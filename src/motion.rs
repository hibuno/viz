use super::{BINS, LAYERS, POINTS};
use std::cell::Cell;
use wasm_bindgen::prelude::*;

thread_local! {
    static DUST: Cell<(f32, f32)> = const { Cell::new((1., 1.)) };
}

// Apply controls to velocities rather than accumulated positions, so changing
// either slider during playback doesn't teleport particles.
#[wasm_bindgen]
pub fn dust_motion(speed: f32, wind: f32) {
    DUST.with(|settings| settings.set((speed, wind)));
}

// A row of the spectrum texture is one instant in the trailing wave.
// Keep the four profiles independent: radial, flat, bars, and points.
pub const CHANNELS: usize = 4;
const STRIDE: usize = POINTS * CHANNELS;

pub struct Motion {
    average: [f32; 6],
    attack: [f32; 6],
    pub phase: f32,
    wind: [f32; 2],
    pub travel: [f32; 2],
    pub distance: f32,
    pub dust_time: f32,
    pub gust: f32,
    pub peaks: [f32; CHANNELS],
    pub pixels: [f32; STRIDE * LAYERS],
}

impl Default for Motion {
    fn default() -> Self {
        Self {
            average: [0.; 6],
            attack: [0.; 6],
            phase: 0.,
            wind: [0.; 2],
            travel: [0.; 2],
            distance: 0.,
            dust_time: 0.,
            gust: 0.,
            peaks: [0.; CHANNELS],
            pixels: [0.; STRIDE * LAYERS],
        }
    }
}

fn bell(x: f32, center: f32, width: f32) -> f32 {
    (-((x - center) / width).powi(2)).exp()
}

impl Motion {
    pub fn update(&mut self, spectrum: &[f32; BINS], preview: f32, time: f32, dt: f32) {
        let idle = [
            0.87 + 0.065 * time.sin(),
            0.53 + 0.16 * (time * 0.8).cos(),
            0.37 + 0.16 * (time * 1.7).sin(),
            0.36 + 0.11 * (time * 1.4).cos(),
            0.31 + 0.12 * (time * 2.1).sin(),
            0.22 + 0.13 * (time * 1.9).cos(),
        ];
        let mut bands = [0.; 6];
        let edges = [0, 9, 17, 28, 40, 53, BINS];
        for (i, band) in bands.iter_mut().enumerate() {
            let bins = &spectrum[edges[i]..edges[i + 1]];
            let mean = bins.iter().sum::<f32>() / bins.len() as f32;
            let level = 0.6 * mean + 0.4 * bins.iter().copied().fold(0., f32::max);
            // A short-lived accent over a slow local average distinguishes a
            // fresh transient from a sustained note of the same loudness.
            let flux = (level - self.average[i] - 0.035).max(0.);
            self.average[i] += (level - self.average[i]) * (1. - (-5. * dt).exp());
            self.attack[i] = (self.attack[i] * (-(5. + i as f32) * dt).exp()).max(flux);
            *band = level + (idle[i] - level) * preview;
        }
        let [sub, kick, body, mid, high, air] = bands;
        let [thump, punch, chord, snare, hat, shimmer] = self.attack;
        let hit = (thump + 0.55 * punch).min(1.) * (1. - preview);
        let tempo = 0.75 + 2.4 * sub + 4. * hit + 1.8 * high;
        self.phase += dt * (tempo + (0.95 - tempo) * preview);
        let phase = self.phase;

        // Integrated velocity: stopping the gust never rewinds the dust.
        let (rate, strength) = DUST.with(Cell::get);
        self.dust_time += dt * rate;
        self.gust = (self.gust * (-4.8 * dt).exp()).max(hit * strength);
        let direction = 0.65 * (time * 0.42).sin() + 0.25 * (phase * 0.19).cos();
        let speed = 0.008 + 0.62 * self.gust + strength * 0.035 * sub.powi(2) * (1. - preview);
        for (i, axis) in [direction.cos(), direction.sin()].iter().enumerate() {
            self.wind[i] += (speed * axis - self.wind[i]) * (1. - (-18. * dt).exp());
            self.travel[i] += dt * rate * self.wind[i];
        }
        self.distance += dt * rate * self.wind[0].hypot(self.wind[1]);

        let tilt = (phase * 0.87).sin();
        let crest = 0.735 + 0.055 * tilt + 0.09 * (sub - kick) - 0.07 * punch;
        let crest = crest + preview * (0.74 + 0.025 * tilt - crest);
        let width = 0.091 + 0.035 * kick + 0.02 * (phase * 0.61).cos();
        let power = (0.78 * sub + 0.29 * kick).powf(1.7) * (1. + 0.24 * preview);
        let follow = 1. - (-36. * dt).exp();
        self.peaks.fill(0.);
        for i in 0..POINTS {
            let a = i as f32 / (POINTS - 1) as f32;
            // Sub-bass lifts the shoulders; percussion pushes the sides and
            // top separately. Treble accents travel towards the lower seam.
            let radial = (power * (0.87 + 0.19 * tilt) + 0.43 * thump) * bell(a, crest, width)
                + (0.48 * kick.powi(2) + 0.7 * punch) * bell(a, 0.864 + 0.022 * tilt, 0.074)
                + (0.77 * body.powi(2) + 0.82 * chord + 0.52 * snare)
                    * bell(a, 0.49 + 0.054 * (phase * 1.31).sin(), 0.068 + 0.04 * mid)
                + (0.67 * mid.powi(2) + 0.49 * snare)
                    * bell(a, 0.34 + 0.065 * (phase * 0.78).cos(), 0.084)
                + (0.83 * high.powi(2) + 0.65 * hat)
                    * bell(a, 0.14 + 0.07 * (phase * 1.12).sin(), 0.071)
                + (0.7 * air.powi(2) + 0.52 * shimmer) * bell(a, 0., 0.066);

            // Preserve individual harmonics in the discrete styles. Give
            // the horizontal wave a separate travelling, low-pass envelope.
            let bin = a * (BINS - 1) as f32;
            let k = bin as usize;
            let signal =
                spectrum[k] + (spectrum[(k + 1).min(BINS - 1)] - spectrum[k]) * bin.fract();
            let ripple = (a * 17. - phase).sin();
            let bars = signal * (1. - preview)
                + preview
                    * (0.16 + 0.52 * radial + 0.12 * ripple)
                    * (0.8 + 0.34 * (bin * 4.37).sin());
            let mut smooth = 0.;
            for offset in -5i32..=6 {
                let j = (k as i32 + offset).clamp(0, BINS as i32 - 1) as usize;
                smooth += spectrum[j] * (6. - (offset as f32 - bin.fract()).abs()) / 36.;
            }
            let flat = (0.23 + 0.16 * ripple) * (smooth + preview * 0.36)
                + (0.7 * sub.powi(2) + thump) * bell(a, 0.22 + 0.09 * tilt, 0.12)
                + (body.powi(2) + chord) * bell(a, 0.45 + 0.07 * ripple, 0.09)
                + (high.powi(2) + snare) * bell(a, 0.74 - 0.1 * tilt, 0.105);
            let points = 0.48 * bars + 0.52 * radial + (0.08 + 0.08 * ripple) * mid;
            let mut profile = [radial, flat, bars, points];
            // The outer colours follow older shapes, not scaled copies.
            for (l, row) in self.pixels.chunks_exact_mut(STRIDE).enumerate() {
                for (c, value) in profile.iter_mut().enumerate() {
                    let slot = &mut row[i * CHANNELS + c];
                    *slot += (*value - *slot) * if l == 0 { 1. } else { follow };
                    *value = *slot;
                    self.peaks[c] = self.peaks[c].max(*slot);
                }
            }
        }
    }
}
