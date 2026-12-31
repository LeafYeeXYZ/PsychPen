#include "products.h"

// One reflector per call keeps the caller's cancellation checkpoints.
__attribute__((export_name("reflect")))
int reflect(double *matrix, int n, int columns, int i) {
    double *x = matrix + i * n;
    double previous = 0;
    for (int j = 0; j < i; j++) previous += x[j] * x[j];
    double remaining = products(x, x, x, i, n)[0];
    if (!(remaining > 1e-14 * (previous + remaining))) return 0;
    double diagonal = (x[i] < 0 ? 1 : -1) * __builtin_sqrt(remaining);
    x[i] -= diagonal;
    double scale = -1 / (diagonal * x[i]);
    for (int j = i + 1; j < columns; j += 2) {
        double *y = matrix + j * n;
        double *z = j + 1 < columns ? y + n : y;
        Pair weight = products(x, y, z, i, n) * scale;
        for (int r = i; r < n; r++) y[r] -= weight[0] * x[r];
        if (z != y)
            for (int r = i; r < n; r++) z[r] -= weight[1] * x[r];
    }
    x[i] = diagonal;
    return 1;
}
