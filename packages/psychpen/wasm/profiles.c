typedef double Pair __attribute__((vector_size(16)));
typedef double Unaligned __attribute__((vector_size(16), aligned(8), may_alias));

// Update two classes at once without changing the order of the observations.
__attribute__((export_name("moments")))
void moments(const double *x, const double *post, const double *weights, double *means,
             double *variances, int n, int p, int k, int varying) {
    for (int c = 0; c < k; c += 2) {
        const int last = c + 1 == k;
        Pair weight = {weights[c], weights[last ? c : c + 1]};
        for (int j = 0; j < p; j++) {
            const double *column = x + j * n;
            Pair sum = {0, 0}, ss = {0, 0};
            for (int i = 0; i < n; i++) {
                Pair prob = *(const Unaligned *)(post + i*k + c);
                sum += prob * column[i];
            }
            Pair mean = sum / weight;
            for (int i = 0; i < n; i++) {
                Pair prob = *(const Unaligned *)(post + i*k + c);
                Pair d = column[i] - mean;
                ss += prob * (d * d);
            }
            const int t = c*p + j;
            means[t] = mean[0];
            if (!last) means[t+p] = mean[1];
            if (varying) {
                variances[t] = ss[0] / weight[0];
                if (!last) variances[t+p] = ss[1] / weight[1];
            } else {
                variances[j] += ss[0] / n;
                if (!last) variances[j] += ss[1] / n;
            }
        }
    }
}

__attribute__((import_module("env"), import_name("exp"))) double exponential(double);
__attribute__((import_module("env"), import_name("log"))) double logarithm(double);
__attribute__((import_module("env"), import_name("log1p"))) double log_plus_one(double);

// Preserve the smaller probability when one of two classes dominates.
__attribute__((export_name("expectation")))
double expectation(const double *x, double *post, double *weights, const double *means,
                   const double *precision, const double *norm, int n, int p, int k) {
    double ll = 0, correction = 0;
    for (int i = 0; i < n; i++) {
        double *row = post + i * k;
        double peak;
        if (k == 2) {
            Pair logs = {norm[0], norm[1]};
            for (int j = 0; j < p; j++) {
                Pair center = {means[j], means[j+p]};
                Pair scale = {precision[j], precision[j+p]};
                Pair d = x[j*n+i] - center;
                logs -= d * d * scale;
            }
            int first = logs[0] >= logs[1];
            double ratio = exponential(-__builtin_fabs(logs[0] - logs[1]));
            double high = 1 / (1 + ratio);
            row[0] = first ? high : ratio * high;
            row[1] = first ? ratio * high : high;
            weights[0] += row[0];
            weights[1] += row[1];
            peak = (first ? logs[0] : logs[1]) + log_plus_one(ratio);
        } else {
            peak = -__builtin_inf();
            for (int c = 0; c < k; c++) {
                double value = norm[c];
                for (int j = 0; j < p; j++) {
                    double d = x[j*n+i] - means[c*p+j];
                    value -= d*d*precision[c*p+j];
                }
                row[c] = value;
                if (value > peak) peak = value;
            }
            double total = 0;
            for (int c = 0; c < k; c++) {
                row[c] = exponential(row[c] - peak);
                total += row[c];
            }
            peak += logarithm(total);
            for (int c = 0; c < k; c++) {
                row[c] /= total;
                weights[c] += row[c];
            }
        }
        double term = peak - correction, next = ll + term;
        correction = (next - ll) - term;
        ll = next;
    }
    return ll;
}
