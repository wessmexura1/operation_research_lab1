"use strict";

const $ = (id) => document.getElementById(id);
const names = { d: "Дихотомія", g: "Золотий перетин" };
const fmt = (value) =>
    value == null ? "н/д" : typeof value === "number" ? Number(value.toPrecision(8)).toString() : value;
const SVG = "http://www.w3.org/2000/svg";
let last = null;
let expData = null;

function table(element, headers, rows, rowHeader = true) {
    element.replaceChildren();
    const head = element.createTHead().insertRow();
    for (const header of headers) {
        const th = document.createElement("th");
        th.scope = "col";
        th.textContent = header;
        head.append(th);
    }
    const body = element.createTBody();
    for (const row of rows) {
        const tr = body.insertRow();
        row.forEach((value, index) => {
            const cell = document.createElement(rowHeader && index === 0 ? "th" : "td");
            if (cell.tagName === "TH") cell.scope = "row";
            cell.textContent = fmt(value);
            tr.append(cell);
        });
    }
}

function svgNode(parent, tag, attributes, content) {
    const node = document.createElementNS(SVG, tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    if (content !== undefined) node.textContent = content;
    parent.append(node);
    return node;
}

function frame(svg, { left = 66, bottom = 42 } = {}) {
    const width = Math.max(250, svg.clientWidth);
    const height = Math.max(220, svg.clientHeight);
    const box = { left, right: width - 20, top: 18, bottom: height - bottom };
    svg.replaceChildren();
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    return { width, height, ...box, w: box.right - box.left, h: box.bottom - box.top };
}

function tick(value, step = 1) {
    if (value === 0) return "0";
    const magnitude = Math.abs(value);
    const precision = Math.max(3, Math.min(16, Math.ceil(Math.log10(magnitude / Math.abs(step))) + 2));
    return magnitude < 0.001 || magnitude >= 100000
        ? value.toExponential(precision - 1)
        : String(Number(value.toPrecision(precision)));
}

function yGrid(svg, box, min, max, count = 4) {
    for (let i = 0; i <= count; i++) {
        const y = box.bottom - (i * box.h) / count;
        svgNode(svg, "line", { x1: box.left, y1: y, x2: box.right, y2: y, class: "gridline" });
        svgNode(
            svg,
            "text",
            { x: box.left - 9, y: y + 4, "text-anchor": "end" },
            tick(min + ((max - min) * i) / count, (max - min) / count),
        );
    }
}

function axes(svg, box, xLabel, yLabel) {
    svgNode(svg, "path", { d: `M${box.left},${box.top} V${box.bottom} H${box.right}`, class: "axis", fill: "none" });
    if (xLabel)
        svgNode(svg, "text", { x: box.right, y: box.height - 5, "text-anchor": "end", class: "axis-title" }, xLabel);
    if (yLabel) svgNode(svg, "text", { x: 7, y: 11, class: "axis-title" }, yLabel);
}

function plotFunction(svg, f, a, b, res) {
    const box = frame(svg);
    const points = Array.from({ length: 401 }, (_, i) => {
        const x = a + ((b - a) * i) / 400;
        try {
            return [x, f(x)];
        } catch {
            return [x, null];
        }
    });
    const values = [...points.map((p) => p[1]).filter(Number.isFinite), ...res.map((r) => r.y)];
    let min = Math.min(...values),
        max = Math.max(...values);
    if (!Number.isFinite(max - min)) {
        svgNode(
            svg,
            "text",
            { x: box.width / 2, y: box.height / 2, "text-anchor": "middle" },
            "Завеликий діапазон значень",
        );
        return;
    }
    const padding = (max - min) * 0.06 || Math.max(Math.abs(min) * 0.05, 1e-12);
    if (Number.isFinite(min - padding)) min -= padding;
    if (Number.isFinite(max + padding)) max += padding;
    const X = (x) => box.left + ((x - a) / (b - a)) * box.w;
    const Y = (y) => box.bottom - ((y - min) / (max - min)) * box.h;
    yGrid(svg, box, min, max);
    const count = box.width < 430 ? 3 : 5;
    for (let i = 0; i <= count; i++) {
        const x = box.left + (i * box.w) / count;
        svgNode(svg, "line", { x1: x, y1: box.top, x2: x, y2: box.bottom, class: "gridline" });
        svgNode(
            svg,
            "text",
            { x, y: box.bottom + 18, "text-anchor": i === 0 ? "start" : i === count ? "end" : "middle" },
            tick(a + ((b - a) * i) / count, (b - a) / count),
        );
    }
    axes(svg, box, "x", "f(x)");
    let path = "",
        connected = false;
    for (const [x, y] of points) {
        if (!Number.isFinite(y)) {
            connected = false;
            continue;
        }
        path += `${connected ? " L" : "M"}${X(x).toFixed(2)},${Y(y).toFixed(2)}`;
        connected = true;
    }
    svgNode(svg, "path", { d: path, class: "function-line" });
    for (const r of res) {
        const x = X(r.x),
            y = Y(r.y);
        svgNode(svg, "path", { d: `M${x},${y} V${box.bottom}`, class: "guide" });
        const marker =
            r.method === "d"
                ? svgNode(svg, "circle", { cx: x, cy: y, r: 6, class: "minimum-d" })
                : svgNode(svg, "path", {
                      d: `M${x},${y - 5} L${x + 5},${y} ${x},${y + 5} ${x - 5},${y}Z`,
                      class: "minimum-g",
                  });
        svgNode(marker, "title", {}, `${names[r.method]}: x* = ${fmt(r.x)}, f(x*) = ${fmt(r.y)}`);
    }
}

function drawPlots() {
    if (!last) return;
    const { f, a, b, res } = last;
    plotFunction($("plot"), f, a, b, res);
    const left = Math.min(...res.map((r) => r.a));
    const right = Math.max(...res.map((r) => r.b));
    const pad = Math.max((right - left) * 2, (b - a) * 1e-12);
    plotFunction($("zoom"), f, Math.max(a, left - pad), Math.min(b, right + pad), res);
}

function bars(svg, labels, series, xLabel) {
    const box = frame(svg, { left: 42, bottom: 46 });
    const maximum = Math.max(1, ...series.flatMap((s) => s.values));
    const step = Math.max(1, Math.ceil(maximum / 4));
    const max = step * 4;
    yGrid(svg, box, 0, max);
    axes(svg, box, xLabel, "");
    const group = box.w / labels.length;
    const width = Math.min(36, (group * 0.62) / series.length);
    labels.forEach((label, i) => {
        const center = box.left + group * (i + 0.5);
        svgNode(svg, "text", { x: center, y: box.bottom + 18, "text-anchor": "middle" }, label);
        series.forEach((s, j) => {
            const value = s.values[i];
            const h = (value / max) * box.h;
            const x = center + (j - (series.length - 1) / 2) * (width + 4);
            const y = box.bottom - h;
            const rect = svgNode(svg, "rect", { x: x - width / 2, y, width, height: h, class: `bar-${s.method}` });
            svgNode(rect, "title", {}, `${names[s.method]}: ${value}`);
            svgNode(svg, "text", { x, y: y - 6, "text-anchor": "middle", class: "value-label" }, value);
        });
    });
}

function drawResearch() {
    if (!expData) return;
    const rows = expData.filter((r) => r.id === $("experiment-preset").value);
    const precision = rows.filter((r) => r.series === "eps");
    const eps = [...new Set(precision.map((r) => r.eps))];
    const series = (key) =>
        ["d", "g"].map((method) => ({
            method,
            values: eps.map((value) => precision.find((r) => r.method === method && r.eps === value)[key]),
        }));
    bars($("iterations-chart"), eps.map(String), series("k"), "ε");
    bars($("calls-chart"), eps.map(String), series("searchCalls"), "ε");
    const delta = rows.filter((r) => r.series === "delta");
    bars(
        $("delta-chart"),
        delta.map((r) => String(r.ratio)),
        [{ method: "d", values: delta.map((r) => r.searchCalls) }],
        "δ/ε",
    );
}

function showError(message = "") {
    $("error").textContent = message;
    $("error").hidden = !message;
}

function run(event) {
    event?.preventDefault();
    showError();
    $("output").hidden = true;
    last = null;
    try {
        if (!$("form").reportValidity()) return;
        const expression = $("expr").value;
        const f = DO.compile(expression);
        const [a, b, eps, delta] = ["a", "b", "eps", "delta"].map((id) => $(id).valueAsNumber);
        const res = ["d", "g"].map((method) => DO.minimize(f, a, b, eps, delta, method));
        const known = DO.examples.find((v) => v.expr === expression && v.exact >= a && v.exact <= b);
        table(
            $("summary"),
            ["Метод", "x*", "f(x*)", "a кінц.", "b кінц.", "L", "Ітерації", "N пошук", "N загалом", "|x*−x точн.|"],
            res.map((r) => [
                names[r.method],
                r.x,
                r.y,
                r.a,
                r.b,
                r.L,
                r.k,
                r.searchCalls,
                r.totalCalls,
                known ? Math.abs(r.x - known.exact) : null,
            ]),
        );
        $("traces").replaceChildren();
        for (const r of res) {
            const details = document.createElement("details");
            const summary = document.createElement("summary");
            summary.textContent = `${names[r.method]} (${r.k} ітерацій)`;
            const wrapper = document.createElement("div");
            wrapper.className = "table-wrap";
            wrapper.tabIndex = 0;
            wrapper.setAttribute("role", "region");
            wrapper.setAttribute("aria-label", `Ітерації: ${names[r.method]}`);
            const t = document.createElement("table");
            t.setAttribute("aria-label", `Ітерації: ${names[r.method]}`);
            wrapper.append(t);
            details.append(summary, wrapper);
            $("traces").append(details);
            table(
                t,
                ["k", "a", "b", "x₁", "x₂", "f(x₁)", "f(x₂)", "a нове", "b нове", "L", "N"],
                r.rows.map((t) => [t.k, t.a, t.b, t.x1, t.x2, t.y1, t.y2, t.nextA, t.nextB, t.L, t.calls]),
            );
        }
        $("output").hidden = false;
        last = { f, a, b, res };
        drawPlots();
    } catch (error) {
        showError(error.message);
        $("output").hidden = true;
        last = null;
    }
}

$("preset").addEventListener("change", () => {
    const example = DO.examples[$("preset").value];
    if (!example) {
        $("expr").focus();
        return;
    }
    $("expr").value = example.expr;
    $("a").value = example.a;
    $("b").value = example.b;
    run();
});
$("expr").addEventListener("input", () => {
    $("preset").value = "custom";
});
$("form").addEventListener("submit", run);
$("all").addEventListener("click", () => {
    try {
        showError();
        expData = DO.experiments();
        table(
            $("experimentTable"),
            ["Серія", "Функція", "Метод", "ε", "δ", "x*", "f(x*)", "a кінц.", "b кінц.", "L", "k", "N", "|похибка|"],
            expData.map((r) => [
                r.series === "eps" ? "Точність" : "δ",
                r.id,
                names[r.method],
                r.eps,
                r.delta,
                r.x,
                r.y,
                r.a,
                r.b,
                r.L,
                r.k,
                r.searchCalls,
                r.error,
            ]),
        );
        $("experiment").hidden = false;
        drawResearch();
        $("experiment").scrollIntoView({ block: "start" });
    } catch (error) {
        showError(error.message);
    }
});
$("experiment-preset").addEventListener("change", drawResearch);
$("download").addEventListener("click", () => {
    if (!expData) return;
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
    const csv = "\ufeff" + cols.join(";") + "\n" + expData.map((r) => cols.map((k) => r[k] ?? "").join(";")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "results.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
});

const observer = new ResizeObserver(() => {
    drawPlots();
    drawResearch();
});
for (const chart of document.querySelectorAll(".chart")) observer.observe(chart);
run();
