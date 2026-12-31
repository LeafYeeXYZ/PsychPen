typedef double Pair __attribute__((vector_size(16), aligned(8), may_alias));

// The two lanes follow separate columns, keeping the 16-row compensated sums of product().
static inline Pair products(const double *x, const double *y, const double *z, int i, int n) {
    Pair sum = {0, 0}, correction = {0, 0};
    while (i < n) {
        int stop = i + 16 < n ? i + 16 : n;
        Pair chunk = {0, 0};
        for (; i < stop; i++) chunk += (Pair){x[i], x[i]} * (Pair){y[i], z[i]};
        Pair value = chunk - correction, next = sum + value;
        correction = next - sum - value;
        sum = next;
    }
    return sum;
}
