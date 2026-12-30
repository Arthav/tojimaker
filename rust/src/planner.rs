// Catalog IDs and substitutions stay in the app. Each pattern supplies its
// movement limit, beginner weight eligibility, weight option and skill override.
pub fn selection(input: &[f64], output: &mut Vec<f64>) {
    let [level, adjustment, recovery, dumbbells, patterns @ ..] = input else {
        unreachable!()
    };
    let base = if *recovery != 0. { 0. } else { *level };
    let rank = (base - if *adjustment < 0. { 1. } else { 0. }).max(0.);
    let work = if *recovery != 0. {
        20.
    } else {
        (25. + 5. * (base + adjustment)).clamp(15., 45.)
    };
    output.extend([rank, work]);
    for pattern in patterns.chunks_exact(4) {
        let [limit, beginner, weighted, skill] = *pattern else {
            unreachable!()
        };
        let choice = if skill != 0. {
            -1.
        } else if *dumbbells != 0.
            && limit == 2.
            && (rank > 0. || beginner != 0.)
            && *adjustment >= 0.
            && weighted != 0.
        {
            3.
        } else {
            rank.min(limit)
        };
        output.push(choice);
    }
}

// Format codes: 0 circuit, 1 straight sets, 2 mobility. A short strength
// circuit retains the three slots specified by its template.
pub fn layout(input: &[f64], output: &mut Vec<f64>) {
    let [recovery, timed, straight, minutes, count, work, stations @ ..] = input else {
        unreachable!()
    };
    let format = if *recovery != 0. {
        2.
    } else if *timed == 0. && *straight != 0. {
        1.
    } else {
        0.
    };
    let circuit = format == 0. && *timed == 0.;
    let rounds = if format == 2. {
        1.
    } else if circuit {
        if *minutes <= 20. {
            2.
        } else {
            3.
        }
    } else {
        (minutes - 10.) / count
    };
    output.extend([
        format,
        rounds,
        if circuit && *minutes == 15. {
            3.
        } else {
            *count
        },
    ]);
    for station in stations.chunks_exact(3) {
        let [old_work, previous, sustained] = *station else {
            unreachable!()
        };
        let seconds = if sustained <= previous && previous == old_work {
            *work
        } else {
            work.max(sustained.min(45.))
        };
        output.push(seconds);
    }
}
