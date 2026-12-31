typedef double Pair __attribute__((vector_size(16)));

static inline Pair product(const double *x, const Pair *y, int i) {
    return (Pair){x[i], x[i]} * y[i];
}

// Match the four-term groups and 128-row sums of influenceProduct in both lanes.
static inline Pair dot4(const double *x, const Pair *y, int i) {
    return (product(x, y, i) + product(x, y, i + 1))
         + (product(x, y, i + 2) + product(x, y, i + 3));
}

__attribute__((export_name("gram")))
void gram(const double *columns, Pair *pair, double *out, int n, int stride, int q) {
    for (int j = 0; j < q; j += 2) {
        const double *left = columns + j * stride;
        const double *right = j + 1 < q ? left + stride : left;
        for (int t = 0; t < n; t++) pair[t] = (Pair){left[t], right[t]};
        for (int i = j; i < q; i += 2) {
            const double *x = columns + i * stride;
            const double *z = i + 1 < q ? x + stride : x;
            Pair a = {0, 0}, b = {0, 0};
            for (int start = 0; start < n; start += 128) {
                int end = start + 128 < n ? start + 128 : n;
                int t = start;
                Pair p = {0, 0}, r = {0, 0};
                for (; t + 3 < end; t += 4) {
                    p += dot4(x, pair, t);
                    r += dot4(z, pair, t);
                }
                for (; t < end; t++) {
                    p += product(x, pair, t);
                    r += product(z, pair, t);
                }
                a += p;
                b += r;
            }
            int offset = i * (i + 1) / 2 + j;
            out[offset] = a[0];
            if (j < i) out[offset + 1] = a[1];
            if (i + 1 < q) {
                out[offset + i + 1] = b[0];
                out[offset + i + 2] = b[1];
            }
        }
    }
}
