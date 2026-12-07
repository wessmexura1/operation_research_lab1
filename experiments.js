const fs = require("node:fs");
const assert = require("node:assert/strict");
const { experiments, compile, minimize, tau } = require("./algorithms");
const data = experiments();
for (const r of data) {
    assert(r.L <= r.eps);
    assert(r.error <= r.L / 2 + 1e-12);
    assert(r.a <= r.exact && r.exact <= r.b);
    assert.equal(r.searchCalls, r.method === "d" ? 2 * r.k : r.k + 1);
    assert.equal(r.totalCalls, r.searchCalls + 1);
    for (const t of r.rows) {
        assert(t.nextA >= t.a && t.nextB <= t.b);
        assert(t.nextA <= r.exact && r.exact <= t.nextB);
        assert(Math.abs(t.L - (r.method === "d" ? (t.b - t.a + r.delta) / 2 : tau * (t.b - t.a))) < 1e-12);
    }
}
assert.equal(compile("-2^2+2^-2")(0), -3.75);
assert.throws(() => compile("alert(1)"));
assert.throws(() => minimize((x) => x * x, -1, 1, 0.1, 0.1, "d"));
assert.equal(minimize((x) => x * x, -0.01, 0.01, 0.1, 0.001, "g").totalCalls, 1);
fs.writeFileSync(__dirname + "/results.json", JSON.stringify(data, null, 2));
const cols = [
    "series",
    "id",
    "method",
    "eps",
    "delta",
    "a",
    "b",
    "L",
    "x",
    "y",
    "k",
    "searchCalls",
    "totalCalls",
    "exact",
    "error",
];
fs.writeFileSync(
    __dirname + "/results.csv",
    "\ufeff" + cols.join(";") + "\n" + data.map((r) => cols.map((k) => r[k] ?? "").join(";")).join("\n") + "\n",
);
fs.writeFileSync(
    __dirname + "/iterations.csv",
    "\ufeffseries;id;method;eps;delta;k;a;b;x1;x2;y1;y2;nextA;nextB;L;calls;decision\n" +
        data
            .flatMap((r) =>
                r.rows.map((t) =>
                    [
                        r.series,
                        r.id,
                        r.method,
                        r.eps,
                        r.delta ?? "",
                        ...["k", "a", "b", "x1", "x2", "y1", "y2", "nextA", "nextB", "L", "calls", "decision"].map(
                            (k) => t[k],
                        ),
                    ].join(";"),
                ),
            )
            .join("\n") +
        "\n",
);
console.log(`${data.length} розрахунків: усі перевірки пройдено.`);
