#include "products.h"
#define EXPORT(name) __attribute__((export_name(#name)))

// Preserve the accumulation order within each element of the information matrix.
static inline void outer(double *restrict block, const double *restrict x, int p, int d, double w) {
    for (int r = 0; r < p; r++) {
        double *row = block + r * d;
        double a = w * x[r];
        int c = 0;
        for (; c + 1 <= r; c += 2)
            *(Pair *)(row + c) += (Pair){a, a} * *(const Pair *)(x + c);
        if (c <= r) row[c] += a * x[c];
    }
}

EXPORT(logitOuter)
void logitOuter(double *info, const double *x, const double *prob, int p, int d, int k, double weight) {
    if (!k) {
        outer(info, x, p, d, weight);
        return;
    }
    for (int j = 0; j < k; j++)
        for (int h = 0; h <= j; h++)
            outer(info + j * p * d + h * p, x, p, d, prob[j] * ((j == h) - prob[h]));
}

EXPORT(logitProducts)
void logitProducts(const double *matrix, double *out, int n, int j) {
    const double *x = matrix + (j + 1) * n;
    for (int k = 0; k <= j + 1; k += 2) {
        const double *a = matrix + k * n;
        const double *b = k <= j ? a + n : a;
        Pair sum = products(x, a, b, 0, n);
        out[k] = sum[0];
        if (k <= j) out[k + 1] = sum[1];
    }
}
