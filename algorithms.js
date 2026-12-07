(function (root) {
    "use strict";
    const tau = (Math.sqrt(5) - 1) / 2;
    function compile(source) {
        const s = source.toLowerCase().replace(/\s/g, "").replace(/,/g, ".");
        if (!s || s.length > 500) throw Error("Введіть коректну функцію (до 500 символів).");
        const tokens = s.match(/(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?|[a-z]+|[()+\-*/^]/g) || [];
        if (tokens.join("") !== s) throw Error("Неприпустимий символ у функції.");
        let i = 0;
        const funcs = {
            abs: Math.abs,
            sqrt: Math.sqrt,
            exp: Math.exp,
            ln: Math.log,
            log: Math.log,
            sin: Math.sin,
            cos: Math.cos,
            tan: Math.tan,
        };
        function atom() {
            const t = tokens[i++];
            if (t === "(") {
                const g = expr();
                if (tokens[i++] !== ")") throw Error("Очікується )");
                return g;
            }
            if (t === "x") return (x) => x;
            if (t === "pi") return () => Math.PI;
            if (t === "e") return () => Math.E;
            if (t && /^(\d|\.)/.test(t)) {
                const n = Number(t);
                return () => n;
            }
            if (Object.hasOwn(funcs, t)) {
                if (tokens[i++] !== "(") throw Error("Потрібні дужки після функції");
                const g = expr();
                if (tokens[i++] !== ")") throw Error("Очікується )");
                return (x) => funcs[t](g(x));
            }
            throw Error("Невідомий елемент: " + (t || "кінець виразу"));
        }
        function power() {
            let l = atom();
            if (tokens[i] === "^") {
                i++;
                const r = unary(),
                    p = l;
                l = (x) => Math.pow(p(x), r(x));
            }
            return l;
        }
        function unary() {
            if (tokens[i] === "+") {
                i++;
                return unary();
            }
            if (tokens[i] === "-") {
                i++;
                const g = unary();
                return (x) => -g(x);
            }
            return power();
        }
        function term() {
            let l = unary();
            while (tokens[i] === "*" || tokens[i] === "/") {
                const op = tokens[i++],
                    p = l,
                    r = unary();
                l = (x) => (op === "*" ? p(x) * r(x) : p(x) / r(x));
            }
            return l;
        }
        function expr() {
            let l = term();
            while (tokens[i] === "+" || tokens[i] === "-") {
                const op = tokens[i++],
                    p = l,
                    r = term();
                l = (x) => (op === "+" ? p(x) + r(x) : p(x) - r(x));
            }
            return l;
        }
        const g = expr();
        if (i !== tokens.length) throw Error("Зайві елементи у виразі; використовуйте явне множення.");
        return (x) => {
            const v = g(x);
            if (!Number.isFinite(v)) throw Error("Функція не має скінченного значення при x=" + x);
            return v;
        };
    }
    function minimize(f, a, b, eps, delta, method) {
        if (!["d", "g"].includes(method)) throw Error("Невідомий метод");
        if (![a, b, eps].every(Number.isFinite) || !(a < b) || !Number.isFinite(b - a) || !(eps > 0))
            throw Error("Потрібно a < b, ε > 0, усі параметри скінченні.");
        if (method === "d" && (!Number.isFinite(delta) || !(delta > 0 && delta < eps)))
            throw Error("Для дихотомії необхідно 0 < δ < ε.");
        let calls = 0,
            rows = [],
            x1,
            x2,
            y1,
            y2;
        const F = (x) => {
            calls++;
            const y = f(x);
            if (!Number.isFinite(y)) throw Error("Нескінченне значення функції");
            return y;
        };
        const left = (a, b) => b - tau * (b - a),
            right = (a, b) => a + tau * (b - a);
        if (method === "g" && b - a > eps) {
            x1 = left(a, b);
            x2 = right(a, b);
            if (!(a < x1 && x1 < x2 && x2 < b)) throw Error("Досягнуто межу машинної точності.");
            y1 = F(x1);
            y2 = F(x2);
        }
        while (b - a > eps) {
            if (rows.length >= 10000) throw Error("Перевищено ліміт ітерацій.");
            const oldA = a,
                oldB = b;
            if (method === "d") {
                const m = a + (b - a) / 2;
                x1 = m - delta / 2;
                x2 = m + delta / 2;
                if (!(a < x1 && x1 < x2 && x2 < b)) throw Error("δ замале для машинної точності.");
                y1 = F(x1);
                y2 = F(x2);
            }
            const keepLeft = y1 <= y2;
            if (keepLeft) b = x2;
            else a = x1;
            if (!(b - a < oldB - oldA)) throw Error("Інтервал перестав звужуватися (машинна точність).");
            rows.push({
                k: rows.length + 1,
                a: oldA,
                b: oldB,
                x1,
                x2,
                y1,
                y2,
                nextA: a,
                nextB: b,
                L: b - a,
                calls,
                decision: keepLeft ? "Лівий" : "Правий",
            });
            // Не обчислюємо зайву пробну точку, якщо точність уже досягнуто.
            if (method === "g" && b - a > eps) {
                if (keepLeft) {
                    x2 = x1;
                    y2 = y1;
                    x1 = left(a, b);
                    if (!(a < x1 && x1 < x2 && x2 < b)) throw Error("Досягнуто межу машинної точності.");
                    y1 = F(x1);
                } else {
                    x1 = x2;
                    y1 = y2;
                    x2 = right(a, b);
                    if (!(a < x1 && x1 < x2 && x2 < b)) throw Error("Досягнуто межу машинної точності.");
                    y2 = F(x2);
                }
            }
        }
        const searchCalls = calls,
            x = a + (b - a) / 2,
            y = F(x);
        return { method, a, b, L: b - a, x, y, k: rows.length, searchCalls, totalCalls: calls, rows };
    }
    const examples = [
        { id: "F1", expr: "(x-1.3)^2", a: -4, b: 6, exact: 1.3 },
        { id: "F2", expr: "(x+0.7)^2*(1+(x+0.7-1)^2)", a: -4, b: 6, exact: -0.7 },
        { id: "F3", expr: "abs(x-2.2)", a: -4, b: 6, exact: 2.2 },
    ];
    function experiments() {
        const data = [];
        for (const f of examples) {
            for (const eps of [0.1, 0.01, 0.001, 0.0001]) {
                for (const method of ["d", "g"]) {
                    const delta = eps / 10,
                        r = minimize(compile(f.expr), f.a, f.b, eps, delta, method);
                    data.push({
                        ...f,
                        series: "eps",
                        eps,
                        delta: method === "d" ? delta : null,
                        ...r,
                        error: Math.abs(r.x - f.exact),
                    });
                }
            }
            for (const ratio of [0.01, 0.1, 0.5, 0.9, 0.99]) {
                const eps = 0.001,
                    delta = ratio * eps,
                    r = minimize(compile(f.expr), f.a, f.b, eps, delta, "d");
                data.push({ ...f, series: "delta", eps, delta, ratio, ...r, error: Math.abs(r.x - f.exact) });
            }
        }
        return data;
    }
    const api = { compile, minimize, experiments, examples, tau };
    if (typeof module !== "undefined" && module.exports) module.exports = api;
    else root.DO = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
