// Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca).
//! The M419B B-Chain equaliser (`B-Chain EQ`): the room's correction of one loudspeaker output, 31 third-octave bells (20 hertz …
//! 20 kilohertz, ±12 decibels each), as a cinema's B-chain is set with pink noise and an analyser.
//!
//! Why its own crate (user, 2026-12-13, with a picture of the M419's B-chain under the magnifier: the B-chain
//! equaliser its own module, M419B, with faders big enough to use): the face and the DSP (Digital Signal Processing)
//! of the M419B live in one repository (B-Chain-EQ.WBSps.ca); the M419 Cinema Processor (wbs-cinema) runs one
//! [`BChain`] per output, the M419B's face sets the gains through the M419's API (Application Programming Interface)
//! (/api/cinema `eq`).
//!
//! Build with it: `examples/use_it.rs`.

use wbs_filter_design::biquad::{self, Cascade, Coefficients};
use wbs_filter_design::rbj::{self, Shape};
pub use wbs_filter_design::THIRD_OCTAVES;

/// The bands. Why: third octaves, as the M402G's, 20 hertz … 20 kilohertz.
pub const BANDS: usize = 31;
/// The gain range of a band, decibels. Why: a room correction, not a tone control. (The name is read by the M419
/// Cinema Processor: kept until it moves with it.)
pub const GAIN_RANGE_DECIBELS: f64 = 12.0;

/// One output's B-chain: the gains and the bells they make.
pub struct BChain {
    gains: [f64; BANDS],
    rate: f64,
    cascade: Cascade,
}

impl BChain {
    /// Makes a flat B-chain at `rate`. Why: the M419 makes one per output.
    pub fn new(rate: u32) -> BChain {
        BChain { gains: [0.0; BANDS], rate: rate.max(8000) as f64, cascade: Cascade::new(BANDS) }
    }

    /// Sets the 31 gains (decibels, clamped to ±`GAIN_RANGE_DECIBELS`) and the rate, and designs the bells again (a flat band is no
    /// bell; a band above 0.45 × the rate is left out). The filter state is kept. Why: the API changes the gains while
    /// audio runs.
    pub fn set(&mut self, gains: &[f64; BANDS], rate: u32) {
        self.rate = rate.max(8000) as f64;
        for (gain, wanted) in self.gains.iter_mut().zip(gains) {
            *gain = wanted.clamp(-GAIN_RANGE_DECIBELS, GAIN_RANGE_DECIBELS);
        }
        let quality_factor = rbj::quality_of_width(1.0 / 3.0);
        let sample_rate = self.rate;
        let sections: Vec<Coefficients> = (0..BANDS)
            .filter(|&band| self.gains[band].abs() > 1e-6 && THIRD_OCTAVES[band] < sample_rate * 0.45)
            .map(|band| rbj::section_matched(Shape::Bell, THIRD_OCTAVES[band], quality_factor, self.gains[band], sample_rate))
            .collect();
        self.cascade.set(&sections);
    }

    /// The gains now, decibels. Why: the tests and the M419's status.
    pub fn gains(&self) -> &[f64; BANDS] {
        &self.gains
    }

    /// Runs one sample through the bells. Why: the M419's per-sample output loop.
    #[inline]
    pub fn run(&mut self, sample: f64) -> f64 {
        self.cascade.run(0, sample)
    }

    /// Gives the response at `frequency` hertz, decibels. Why: the face could draw it; the tests check it. (The name is
    /// read by the M419 Cinema Processor: kept until it moves with it.)
    pub fn decibels_at(&self, frequency: f64) -> f64 {
        biquad::decibels(self.cascade.sections(), frequency, self.rate)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The index of a band's centre. Why: the tests name bands by frequency.
    fn band(frequency: f64) -> usize {
        THIRD_OCTAVES.iter().position(|centre| (*centre - frequency).abs() < 0.5).unwrap()
    }

    #[test]
    fn flat_passes_untouched() {
        let mut chain = BChain::new(48000);
        for sample_index in 0..100 {
            let sample = (sample_index as f64 * 0.37).sin();
            assert_eq!(chain.run(sample), sample);
        }
        assert!(chain.decibels_at(1000.0).abs() < 1e-12);
    }

    #[test]
    fn a_band_reads_its_gain_at_its_centre_and_little_two_octaves_away() {
        let mut gains = [0.0; BANDS];
        gains[band(1000.0)] = 6.0;
        let mut chain = BChain::new(48000);
        chain.set(&gains, 48000);
        assert!((chain.decibels_at(1000.0) - 6.0).abs() < 0.05, "{:.3}", chain.decibels_at(1000.0));
        assert!(chain.decibels_at(250.0).abs() < 0.3 && chain.decibels_at(4000.0).abs() < 0.3);
        // a −12 decibels cut at 63 hertz, and a sine there measured through the filter
        let mut gains = [0.0; BANDS];
        gains[band(63.0)] = -12.0;
        chain.set(&gains, 48000);
        let sample_count = 48000;
        let (mut input_energy, mut output_energy) = (0.0, 0.0);
        for sample_index in 0..sample_count {
            let input = (std::f64::consts::TAU * 63.0 * sample_index as f64 / 48000.0).sin();
            let output = chain.run(input);
            if sample_index > sample_count / 2 {
                input_energy += input * input;
                output_energy += output * output;
            }
        }
        let decibels = 10.0 * (output_energy / input_energy).log10();
        assert!((decibels + 12.0).abs() < 0.3, "63 Hz cut {decibels:.2}");
    }

    #[test]
    fn gains_clamp_and_high_bands_drop_at_low_rates() {
        let mut chain = BChain::new(48000);
        chain.set(&[20.0; BANDS], 48000);
        assert!(chain.gains().iter().all(|gain| *gain == GAIN_RANGE_DECIBELS));
        // at 32 kilohertz the 16 kilohertz and 20 kilohertz bands are above 0.45 × the rate: no bell, so no gain at
        // 20 kilohertz beyond its neighbours'
        let mut gains = [0.0; BANDS];
        gains[BANDS - 1] = 12.0;
        chain.set(&gains, 32000);
        assert!(chain.decibels_at(10000.0).abs() < 1e-9);
    }
}
