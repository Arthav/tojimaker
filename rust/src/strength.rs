//! One batch per prescription. A negative load omits the field, zero means
//! an explicitly unset load and positive values use the player's current unit.
const OMIT: f64 = -1.;

#[derive(Clone, Copy)]
enum Reason {
    Start,
    Add,
    Repeat,
    Ease,
    Load,
    Return,
}

#[derive(Clone, Copy)]
struct Target {
    sets: f64,
    amount: f64,
    load: f64,
    reason: Reason,
}

fn take<'a, const N: usize>(input: &mut &'a [f64]) -> &'a [f64; N] {
    let (fields, rest) = input.split_first_chunk().unwrap();
    *input = rest;
    fields
}

struct Attempt<'a> {
    age: f64,
    gap: f64,
    sets: f64,
    goal: f64,
    load: f64,
    complete: bool,
    lighter: bool,
    blocked: bool,
    pain: bool,
    easy: bool,
    hard: bool,
    scoped: bool,
    comparable: bool,
    entries: &'a [f64],
}

impl<'a> Attempt<'a> {
    fn read(input: &mut &'a [f64]) -> Self {
        let &[age, gap, sets, goal, load, complete, lighter, blocked, pain, easy, hard, scoped, comparable, count] =
            take(input);
        let (entries, rest) = input.split_at(count as usize * 5);
        *input = rest;
        Self {
            age,
            gap,
            sets,
            goal,
            load,
            complete: complete != 0.,
            lighter: lighter != 0.,
            blocked: blocked != 0.,
            pain: pain != 0.,
            easy: easy != 0.,
            hard: hard != 0.,
            scoped: scoped != 0.,
            comparable: comparable != 0.,
            entries,
        }
    }

    // Entries contain a matching-slot marker, reps, held seconds, timed seconds and load.
    fn met(&self, prior: &Self, weighted: bool) -> bool {
        self.sets >= prior.sets
            && self.age <= 28.
            && self.comparable
            && self.entries.chunks_exact(5).all(|s| {
                let amount = if s[1] > 0. { s[1] } else { s[2] };
                amount >= self.goal && (!weighted || s[4] == prior.load)
            })
    }

    fn common_load(&self, slot_only: bool) -> f64 {
        let mut loads = self
            .entries
            .chunks_exact(5)
            .filter(|s| !slot_only || s[0] != 0.)
            .map(|s| s[4]);
        let first = loads.next().unwrap_or(0.);
        if loads.all(|n| n == first) {
            first
        } else {
            0.
        }
    }
}

struct Profile {
    lighter: bool,
    returning: bool,
    increment: f64,
}

pub fn targets(mut input: &[f64], output: &mut Vec<f64>) {
    let &[budget, fixed, lighter, returning, pounds, count] = take(&mut input);
    let profile = Profile {
        lighter: lighter != 0.,
        returning: returning != 0.,
        increment: if pounds != 0. { 1. } else { 0.5 },
    };
    let (timers, mut rows) = input.split_at(count as usize);
    // Straight sets spend spare slots on repetitions before timers, preserving
    // template order. Circuits and single-movement substitutions pass a fixed cap.
    let repetitions = timers.iter().filter(|&&n| n == 0.).count();
    let (mut rep_slot, mut timer_slot) = (0, repetitions);
    for &timer in timers {
        let slot = if timer != 0. {
            &mut timer_slot
        } else {
            &mut rep_slot
        };
        let sets = if fixed > 0. {
            fixed
        } else {
            ((budget as usize + timers.len() - 1 - *slot) / timers.len()).max(1) as f64
        };
        *slot += 1;
        let t = prescribe(&mut rows, &profile, timer != 0., sets);
        output.extend([t.sets, t.amount, t.load, t.reason as u8 as f64]);
    }
    assert!(rows.is_empty());
}

fn prescribe(input: &mut &[f64], profile: &Profile, timed: bool, mut sets: f64) -> Target {
    use Reason::*;
    let &[hold, weight, side, hang, trial, capacity, promotion, held, reps, baseline_load, attempts] =
        take(input);
    let weighted = weight != 0.;
    let amount: f64 = if timed {
        if hang != 0. {
            10.
        } else {
            25.
        }
    } else if trial == 1. {
        1.
    } else if side != 0. {
        5.
    } else {
        8.
    };
    let mut start = Target {
        sets,
        amount,
        load: OMIT,
        reason: Start,
    };
    let mut easy = Target {
        amount: if timed {
            amount.min(20.)
        } else {
            (amount - 2.).max(1.)
        },
        reason: Ease,
        ..start
    };
    if attempts == 0. {
        let mut first = if profile.lighter || profile.returning {
            easy
        } else {
            start
        };
        first.load = baseline_load;
        if capacity > 0. {
            let limit = promotion == 2.;
            first.sets = sets.min(if limit || capacity < trial * 2. {
                1.
            } else if promotion == 0. && capacity >= trial * 4. {
                3.
            } else {
                2.
            });
            let goal = if limit {
                (capacity / 2.).floor()
            } else if promotion != 0. && capacity == 3. {
                2.
            } else {
                (capacity * 3. / 5.).floor()
            };
            first.amount = if hold != 0. {
                goal.clamp(10., 45.)
            } else {
                goal.clamp(1., if weighted { 12. } else { 20. })
            };
            if profile.lighter {
                first.amount = first.amount.min(easy.amount);
            }
        } else if timed && held > 0. {
            first.amount = first.amount.min(held.max(10.));
        } else if !timed && reps > 0. {
            first.amount = first.amount.min(reps);
        }
        return first;
    }

    let &[measured_sets, measured_goal, measured_min] = take(input);
    let last = Attempt::read(input);
    let before = (attempts == 2.).then(|| Attempt::read(input));
    // A partial session may have no matching entries. Retain the last actual
    // effort as a ceiling for a lighter day or a return from a break.
    if capacity > 0. {
        for n in [last.sets, measured_sets] {
            if n > 0. {
                easy.sets = easy.sets.min(n);
            }
        }
    }
    for n in [last.goal, measured_goal, measured_min] {
        if n > 0. {
            easy.amount = easy.amount.min(n);
        }
    }
    if timed {
        easy.amount = easy.amount.max(10.);
    }
    if profile.lighter {
        return easy;
    }
    if last.age > 28. || last.pain {
        return Target {
            reason: Return,
            ..easy
        };
    }
    if last.sets == 0. || last.blocked {
        return easy;
    }

    let mut count = 0.;
    let mut lowest = f64::INFINITY;
    for s in last.entries.chunks_exact(5).filter(|s| s[0] != 0.) {
        count += 1.;
        lowest = lowest.min(if s[1] > 0. {
            s[1]
        } else if s[2] > 0. {
            s[2]
        } else {
            s[3]
        });
    }
    if count == 0. {
        lowest = 0.;
    }
    let incomplete = !last.complete && count < last.sets;
    let short = lowest > 0. && lowest < last.goal;
    if capacity > 0. {
        if !last.hard && !last.lighter && incomplete && count == 0. {
            return Target {
                sets: sets.min(last.sets),
                amount: last.goal,
                reason: Repeat,
                ..start
            };
        }
        sets = sets.min(last.sets + 1.);
        if (last.hard && !short) || incomplete {
            sets = sets.min(last.sets - 1.).max(1.);
            easy.sets = sets;
        } else if sets > last.sets
            && (!last.met(&last, weighted)
                || (!last.easy && !before.as_ref().is_some_and(|b| b.met(&last, weighted))))
        {
            sets = last.sets;
        }
    }
    if last.comparable && lowest > last.goal && sets > last.sets && !weighted {
        sets = last.sets;
    }
    start.sets = sets;
    let ready = last.comparable && last.sets >= sets;
    if timed {
        if hold != 0. && short {
            return Target {
                amount: lowest.max(10.),
                ..easy
            };
        }
        if last.hard || incomplete {
            return Target {
                amount: (last.goal - 5.).max(10.),
                ..easy
            };
        }
        if ready && last.goal < 45. {
            if lowest > last.goal {
                return Target {
                    amount: lowest.min(45.),
                    reason: Add,
                    ..start
                };
            }
            if hold != 0. && last.easy {
                return Target {
                    amount: (last.goal + 5.).min(45.),
                    reason: Add,
                    ..start
                };
            }
        }
        return Target {
            amount: last.goal,
            reason: Repeat,
            ..start
        };
    }

    if lowest == 0. {
        return easy;
    }
    let load = if weighted && (last.comparable || last.scoped) {
        last.common_load(true)
    } else {
        0.
    };
    let ceiling = if side != 0. {
        8.
    } else if weighted {
        12.
    } else {
        20.
    };
    let target = last.goal.min(ceiling);
    let repeated_miss = lowest == target - 1.
        && last.comparable
        && before.as_ref().is_some_and(|b| {
            b.age <= 28.
                && b.comparable
                && b.goal == target
                && b.sets == last.sets
                && b.entries.chunks_exact(5).any(|s| s[1] == target - 1.)
                && (!weighted || (load > 0. && b.common_load(false) == load))
        });
    if last.hard || lowest < target - 1. || repeated_miss {
        return Target {
            amount: lowest.min(target - 1.).max(1.),
            ..easy
        };
    }
    let repeat = Target {
        sets,
        amount: target,
        load,
        reason: Repeat,
    };
    if !ready || lowest < target || (weighted && load == 0.) {
        return repeat;
    }
    if load > 0.
        && lowest >= ceiling
        && before.as_ref().is_some_and(|b| {
            b.gap <= 28.
                && b.comparable
                && (b.entries.len() / 5) as f64 >= sets
                && b.entries.chunks_exact(5).all(|s| s[1] >= ceiling)
                && b.common_load(false) == load
        })
    {
        let step = profile.increment;
        let next = ((load + (load * 0.05 / step).round().max(1.) * step) * 10.).round() / 10.;
        if next > load && next <= 999. && next <= load * 1.1 {
            return Target {
                load: next,
                reason: Load,
                ..start
            };
        }
    }
    let earned = ceiling.min((target + 1.).max(lowest));
    if earned > target {
        Target {
            amount: earned,
            reason: Add,
            ..repeat
        }
    } else {
        repeat
    }
}
