"""Verify reference values using the pinned samples and adjusted.csv.

使用指定版本的样本和 adjusted.csv 核对参考值。
"""

import csv

import additional
import anova
import basic
import factorial
import latent
import linear
import mixed
import models
import ordinal
import reliability
import structural
import wlsmv
from common import bench, folder, results
from mpmath import mp


def verify(fn):
    results.clear()
    mp.dps = 100
    fn()
    first = results.copy()
    results.clear()
    mp.dps = 150
    fn()
    assert first.keys() == results.keys()
    for key, (kind, v) in first.items():
        check = results[key][1]
        if abs(v - check) > abs(v) * mp.mpf("1e-30"):
            raise ValueError((key, v, check))

    print(fn.__module__, fn.__name__, len(first), flush=True)
    return first


def write(refs):
    tuned = {}
    for m, *values in csv.reader((folder / "adjusted.csv").read_text().splitlines()):
        assert len(values) == len(bench[m])
        for key, v in zip(bench[m], values):
            if m != "EFA" or key.startswith("loading"):
                tuned[m, key] = v
    rows = []
    for method, fields in bench.items():
        for key, x in fields.items():
            k = method, key
            kind, v = refs[k]
            diff = mp.nstr(abs(v - x), 18)
            reference = mp.nstr(v, 100)
            rows.append([method, key, repr(x), kind, reference, diff, tuned.get(k, "")])
    with (folder / "package-precision.csv").open("w") as out:
        writer = csv.writer(out, lineterminator="\n")
        writer.writerow(
            ["method", "field", "psychpen", "referenceType", "reference", "absError", "adjustedR"]
        )
        writer.writerows(rows)


if __name__ == "__main__":
    refs = {}
    for fn in [
        basic.counts,
        basic.tests,
        basic.foundational,
        additional.additional_tests,
        basic.normality,
        anova.tests,
        factorial.tests,
        anova.posthoc,
        anova.power,
        linear.regression,
        linear.bootstrap,
        reliability.items,
        reliability.agreement,
        mixed.tests,
        models.logits,
        models.factors,
        models.parallel,
        models.profiles,
        structural.observed,
        latent.complete,
        latent.incomplete,
        ordinal.tests,
    ]:
        batch = verify(fn)
        assert not refs.keys() & batch.keys()
        refs.update(batch)
    write(refs)
    wlsmv.check()
