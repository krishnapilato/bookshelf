//! Generates the motion table by book thickness, travel distance and landing type.

use bookshelf_physics::{Book, Landing, Motion, Sample, carry, push};

/// Thickness of the book spine, m.
const THICKNESSES: [f64; 5] = [0.018, 0.023, 0.029, 0.035, 0.042];
/// Travel distances in meters.
const DISTANCES: [f64; 5] = [0.06, 0.18, 0.36, 0.64, 1.1];
/// How much a book comes out before taking the flight, m.
const OUT: f64 = 0.1;
/// Samples per trajectory.
const COUNT: usize = 56;

fn list(values: impl Iterator<Item = String>) -> String {
    format!("[{}]", values.collect::<Vec<_>>().join(","))
}

fn column(samples: &[Sample], scale: f64, value: impl Fn(&Sample) -> f64) -> String {
    // + 0.0: nothing "-0" in the table.
    list(
        samples
            .iter()
            .map(|sample| format!("{:.0}", (value(sample) * scale).round() + 0.0)),
    )
}

fn row(motion: &Motion, drops: bool) -> String {
    let drop = if drops {
        column(&motion.samples, 1e5, |sample| sample.drop)
    } else {
        "[]".to_owned()
    };
    format!(
        "{{\"duration\":{:.0},\"contact\":{:.3},\"impulse\":{:.3},\"progress\":{},\"swing\":{},\"drop\":{drop}}}",
        motion.duration * 1e3,
        motion.contact,
        motion.impulse,
        column(&motion.samples, 1e3, |sample| sample.progress),
        column(&motion.samples, 1e3, |sample| sample.swing),
    )
}

fn table(landing: Landing) -> String {
    list(THICKNESSES.iter().map(|&thickness| {
        let book = Book::from_thickness(thickness);
        list(DISTANCES.iter().map(|&distance| {
            row(
                &carry(&book, distance, landing, COUNT),
                landing == Landing::Dropped,
            )
        }))
    }))
}

/// Generate return trajectories over a fixed distance for each thickness.
fn on_the_shelf(motion: impl Fn(&Book, f64, usize) -> Motion) -> String {
    list(THICKNESSES.iter().map(|&thickness| {
        let book = Book::from_thickness(thickness);
        format!("[{}]", row(&motion(&book, OUT, COUNT), false))
    }))
}

fn main() {
    println!(
        "{{\"thicknesses\":{},\"distances\":{},\"placed\":{},\"dropped\":{},\"pushed\":{}}}",
        list(THICKNESSES.iter().map(ToString::to_string)),
        list(DISTANCES.iter().map(ToString::to_string)),
        table(Landing::Placed),
        table(Landing::Dropped),
        on_the_shelf(push),
    );
}
