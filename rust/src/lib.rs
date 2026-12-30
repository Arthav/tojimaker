//! Synchronous, numeric batches. JS retains ownership of dates, labels and source objects.
use std::{cell::RefCell, collections::HashMap};
mod planner;
mod strength;

#[derive(Default)]
struct Buffers {
    input: Vec<f64>,
    output: Vec<f64>,
}

thread_local! {
    static BUFFERS: RefCell<Buffers> = RefCell::default();
}

// JS fills the input after allocation. Pointers are valid until the next call.
#[no_mangle]
pub extern "C" fn reserve(size: usize) -> *mut f64 {
    BUFFERS.with_borrow_mut(|b| {
        b.input.resize(size, 0.);
        b.input.as_mut_ptr()
    })
}

#[no_mangle]
pub extern "C" fn output_len() -> usize {
    BUFFERS.with_borrow(|b| b.output.len())
}

#[no_mangle]
pub extern "C" fn calculate(kind: u32) -> *const f64 {
    BUFFERS.with_borrow_mut(|b| {
        b.output.clear();
        match kind {
            0 => records(&b.input, &mut b.output),
            1 => volume(&b.input, &mut b.output),
            2 => planner::selection(&b.input, &mut b.output),
            3 => planner::layout(&b.input, &mut b.output),
            4 => strength::targets(&b.input, &mut b.output),
            _ => unreachable!(),
        }
        b.output.as_ptr()
    })
}

struct Series {
    id: usize,
    best: f64,
    last_source: f64,
    last_offset: usize,
    prior_best: f64,
}

// Input: source, movement, interval (-1 strength, 0 practice), reps, pounds
// (-1 bodyweight), held seconds, flags (1 hold, 2 requires load).
// Output: first matching input row, series id, metric, value, previous record.
fn records(input: &[f64], output: &mut Vec<f64>) {
    let mut series = HashMap::new();
    for (row, entry) in input.chunks_exact(7).enumerate() {
        let [source, movement, interval, reps, pounds, held, flags] = *entry else {
            unreachable!()
        };
        let mut track = |metric: u32, condition: f64, value: f64| {
            let key = (
                movement as u32,
                interval as i32,
                metric,
                condition.to_bits(),
            );
            let id = series.len();
            let s = series.entry(key).or_insert(Series {
                id,
                best: 0.,
                last_source: -1.,
                last_offset: 0,
                prior_best: 0.,
            });
            // Keep only the strongest matching set in a session. The previous
            // record always refers to a different session, even on the same day.
            if interval == -1. && source == s.last_source {
                if value <= output[s.last_offset + 3] {
                    return;
                }
            } else {
                s.last_offset = output.len();
                s.last_source = source;
                s.prior_best = s.best;
                output.extend([row as f64, s.id as f64, metric as f64, 0., -1.]);
            }
            output[s.last_offset + 3] = value;
            if value > s.prior_best {
                output[s.last_offset + 4] = s.prior_best;
                s.best = value;
            }
        };
        if flags as u32 & 1 != 0 {
            if held > 0. && (interval <= 0. || held <= interval) {
                track(1, 0., held);
            }
        } else if reps > 0. && (flags as u32 & 2 == 0 || pounds >= 0.) {
            track(0, pounds, reps);
            if pounds > 0. {
                track(2, reps, pounds);
            }
        }
    }
}

// Group each source's readings by movement, in first-seen order. Return a
// group index per input row followed by sets, reps, held, timed and kg per visit.
fn volume(input: &[f64], output: &mut Vec<f64>) {
    let count = input.len() / 7;
    output.resize(count, 0.);
    let mut groups = Vec::new();
    for (row, entry) in input.chunks_exact(7).enumerate() {
        let [source, movement, reps, held, timed, load, flags] = *entry else {
            unreachable!()
        };
        let movement = movement as usize;
        if movement >= groups.len() {
            groups.resize(movement + 1, (-1., 0));
        }
        let slot = &mut groups[movement];
        if slot.0 != source {
            *slot = (source, output.len());
            output.extend([0.; 5]);
        }
        let offset = slot.1;
        output[row] = ((offset - count) / 5) as f64;
        let flags = flags as u32;
        let reps = if flags & 1 != 0 { reps * 2. } else { reps };
        let kg = if flags & 2 != 0 {
            load / 2.2046226218
        } else {
            load
        };
        if flags & 4 != 0 || reps > 0. || held > 0. {
            output[offset] += 1.;
        }
        output[offset + 1] += reps;
        output[offset + 2] += held;
        output[offset + 3] += timed;
        output[offset + 4] += kg * reps * if flags & 8 != 0 { 2. } else { 1. };
    }
}
