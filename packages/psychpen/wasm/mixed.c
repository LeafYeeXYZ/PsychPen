typedef double Pair __attribute__((vector_size(16), aligned(8), may_alias));

__attribute__((import_module("env"), import_name("log"))) double logarithm(double);
__attribute__((import_module("env"), import_name("pow"))) double power(double, double);

static void merge(double *total, double *block, int m) {
    for (int i = 0; i < m * m; i++) {
        total[i] += block[i];
        block[i] = 0;
    }
}

// Match the profiler's row order, including its 512-row and 256-group reductions.
// SIMD lanes represent different columns so no partial sums are reassociated.
__attribute__((export_name("mixedCross")))
double mixedCross(double *base, int n, int m, int groups, int flags, double rho) {
    int slope = flags & 1, time = (flags >> 1) & 1;
    int width = m + slope + time, stride = 3 + (1 + slope) * m;
    double *block = n > 16384 ? base + 2*m*m : base;
    double *row = base + 3*m*m, *local = row + m;
    const double *begin = local + groups * (stride + time * (2*m + 3));
    const double *rows = begin + groups + 1;
    double logdet = 0, part = 0, last = -1, previous = 0, logv = 0;
    for (int g = 0; g < groups; g++, local += stride) {
        double *u = local + 3, *v = u + m;
        int first = begin[g], end = begin[g+1];
        for (int i = first; i < end; i++) {
            const double *x = rows + i * width, *prev = i == first ? x : x - width;
            double r = 0;
            if (time && i != first) {
                double gap = x[width-1] - prev[width-1];
                if (gap != last) {
                    previous = power(rho, gap);
                    logv = logarithm((1-previous)*(1+previous));
                    last = gap;
                }
                r = previous;
                part += logv;
            }
            double w = 1 / __builtin_sqrt((1-r)*(1+r));
            double z0 = (1-r)*w, z1 = slope ? (x[m] - r*prev[m])*w : 0;
            local[0] += z0*z0;
            local[1] += z0*z1;
            local[2] += z1*z1;
            for (int j = 0; j < m; j++) {
                double value = (x[j] - r*prev[j])*w;
                row[j] = value;
                u[j] += z0*value;
                if (slope) v[j] += z1*value;
                double *dest = block + j*m;
                int k = 0;
                for (; k < j; k += 2) *(Pair *)(dest+k) += value * *(Pair *)(row+k);
                if (k == j) dest[k] += value * row[k];
            }
            if (n > 16384 && ((i & 511) == 511 || i + 1 == n)) {
                merge(base, block, m);
                logdet += part;
                part = 0;
            }
        }
    }
    return logdet + part;
}

// Apply the Woodbury update without constructing per-subject covariance matrices.
__attribute__((export_name("mixedProfile")))
double mixedProfile(double *base, int n, int m, int groups, int flags,
                    double a, double b, double c, double part) {
    int slope = flags & 1, score = flags & 4, stride = 3 + (1 + slope)*m;
    double *info = base + m*m, *block = groups > 4096 ? info + m*m : info;
    const double *local = base + 3*m*m + m;
    double *best = base + 3*m*m + m + groups*stride, *conditional = score ? best + groups*2*m : best;
    double g00 = a*a, g01 = a*b, g11 = b*b + c*c, det = g00*c*c, logdet = 0;
    for (int g = 0; g < groups; g++, local += stride) {
        const double *u = local + 3, *v = u + m;
        double s = local[0], t = local[1], w = local[2], diff = s*w - t*t;
        double h = 1 + g00*s + 2*g01*t + g11*w + det*(diff < 0 ? 0 : diff);
        part += logarithm(h);
        double d00 = (g00+det*w)/h, d01 = (g01-det*t)/h, d11 = (g11+det*s)/h;
        if (score) {
            conditional[3*g] = d00;
            conditional[3*g+1] = d01;
            conditional[3*g+2] = d11;
        }
        for (int j = 0; j < m; j++) {
            double q = slope ? v[j] : 0;
            double e = d00*u[j] + d01*q, f = d01*u[j] + d11*q;
            if (score) {
                best[2*g*m+j] = e;
                best[(2*g+1)*m+j] = f;
            }
            double *dest = block + j*m;
            int k = 0;
            for (; k < j; k += 2) {
                Pair z = slope ? f * *(const Pair *)(v+k) : (Pair){0, 0};
                *(Pair *)(dest+k) -= e * *(const Pair *)(u+k) + z;
            }
            if (k == j) dest[k] -= e*u[k] + (slope ? f*v[k] : 0);
        }
        if (groups > 4096 && ((g & 255) == 255 || g + 1 == groups)) {
            merge(info, block, m);
            logdet += part;
            part = 0;
        }
    }
    return logdet + part;
}
