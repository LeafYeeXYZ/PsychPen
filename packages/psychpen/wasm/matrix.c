typedef double Pair __attribute__((vector_size(16), aligned(8), may_alias));

// Each lane keeps one output column so the inner products retain their original order.
__attribute__((export_name("product")))
void product(const double *left, const double *right, double *out, int m, int k, int n) {
    for (int i = 0; i < m; i++) {
        double *row = out + i * n;
        for (int h = 0; h < k; h++) {
            double v = left[i * k + h];
            if (v == 0) continue;
            const double *source = right + h * n;
            int j = 0;
            for (; j + 1 < n; j += 2)
                *(Pair *)(row + j) += (Pair){v, v} * *(const Pair *)(source + j);
            if (j < n) row[j] += v * source[j];
        }
    }
}

static inline void rotate(double *a, double *b, int n, double c, double s) {
    Pair cosines = {c, c}, sines = {s, s};
    int k = 0;
    for (; k + 1 < n; k += 2) {
        Pair x = *(Pair *)(a + k), y = *(Pair *)(b + k);
        *(Pair *)(a + k) = cosines * x - sines * y;
        *(Pair *)(b + k) = sines * x + cosines * y;
    }
    if (k < n) {
        double x = a[k], y = b[k];
        a[k] = c * x - s * y;
        b[k] = s * x + c * y;
    }
}

// Keep the eigenvectors transposed and the symmetric input in its upper triangle.
__attribute__((export_name("jacobi")))
int jacobi(double *a, double *vectors, int n, double tolerance) {
    for (int i = 0; i < n; i++) vectors[i * n + i] = 1;
    for (int sweep = 0; sweep < 60; sweep++) {
        int changed = 0;
        for (int i = 0; i < n; i++) {
            double *x = a + i * n;
            for (int j = i + 1; j < n; j++) {
                double cross = x[j];
                if (__builtin_fabs(cross) <= tolerance) continue;
                changed = 1;
                double *y = a + j * n;
                double half = (y[j] - x[i]) / (2 * cross);
                double t = (half < 0 ? -1 : 1) /
                           (__builtin_fabs(half) + __builtin_sqrt(1 + half * half));
                double c = 1 / __builtin_sqrt(1 + t * t), s = c * t;
                x[i] -= t * cross;
                y[j] += t * cross;
                x[j] = 0;
                rotate(vectors + i * n, vectors + j * n, n, c, s);
                for (int k = 0; k < i; k++)
                    rotate(a + k * n + i, a + k * n + j, 1, c, s);
                for (int k = i + 1; k < j; k++)
                    rotate(x + k, a + k * n + j, 1, c, s);
                rotate(x + j + 1, y + j + 1, n - j - 1, c, s);
            }
        }
        if (!changed) return 1;
    }
    return 0;
}
