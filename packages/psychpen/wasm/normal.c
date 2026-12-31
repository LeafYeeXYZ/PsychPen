typedef double Pair __attribute__((vector_size(16), aligned(8), may_alias));

// Each pair holds the two score projections for one parameter. Accumulate
// adjacent entries of the lower triangle in the original observation order.
__attribute__((export_name("normalScores")))
void normalScores(const double *x, const Pair *weights, double *score, double *out,
                  int n, int p, int k) {
    for (int r = 0; r < n; r++, x += p) {
        const Pair *w = weights;
        double *row = out;
        for (int j = 0; j < k; row += j + 1, w += p + 1, j++) {
            Pair uv = {0, 0};
            for (int i = 0; i < p; i++) uv += x[i] * w[i];
            double s = uv[0] * (w[p][0] + uv[1]) - w[p][1];
            score[j] = s;
            int i = 0;
            for (; i < j; i += 2) *(Pair *)(row + i) += s * *(const Pair *)(score + i);
            if (i == j) row[i] += s * s;
        }
    }
}
