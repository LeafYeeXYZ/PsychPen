#define EXPORT(name) __attribute__((export_name(#name)))

typedef unsigned int u32;

// Each instance owns one MT19937 stream, including unused draws across group boundaries.
static u32 state[624], words[624], position;

EXPORT(seed)
void seed(u32 value) {
    for (int i = -51; i < 624; i++) {
        value = 69069 * value + 1;
        if (i >= 0) state[i] = value;
    }
    position = 624;
}

static u32 twist(u32 first, u32 second, u32 other) {
    u32 x = (first & 0x80000000u) | (second & 0x7fffffffu);
    return other ^ (x >> 1) ^ (-(x & 1) & 0x9908b0dfu);
}

static void refill(void) {
    for (int i = 0; i < 227; i++) state[i] = twist(state[i], state[i + 1], state[i + 397]);
    for (int i = 227; i < 623; i++) state[i] = twist(state[i], state[i + 1], state[i - 227]);
    state[623] = twist(state[623], state[0], state[396]);
    for (int i = 0; i < 624; i++) {
        u32 v = state[i];
        v ^= v >> 11;
        v ^= (v << 7) & 0x9d2c5680u;
        v ^= (v << 15) & 0xefc60000u;
        words[i] = (v ^ (v >> 18)) >> 16;
    }
    position = 0;
}

static u32 next16(void) {
    if (position == 624) refill();
    return words[position++];
}

EXPORT(sample)
void sample(u32 *rows, u32 count, u32 n, u32 mask) {
    u32 i = 0;
    // R consumes two words for 16 bits or more, even if the high bits are discarded.
    if (mask >= 65535) {
        while (i < count) {
            u32 high = next16();
            u32 index = ((high << 16) | next16()) & mask;
            rows[i] = index;
            i += index < n;
        }
        return;
    }
    while (i < count) {
        if (position == 624) refill();
        u32 end = count - i < 624 - position ? position + (count - i) : 624;
        while (position < end) {
            u32 index = words[position++] & mask;
            rows[i] = index;
            i += index < n;
        }
    }
}

// Match the 16-row compensated sums in center and reflect.
static double product(const double *x, const double *y, int i, int n) {
    double sum = 0, correction = 0;
    while (i < n) {
        int end = i + 16 < n ? i + 16 : n;
        double part = 0;
        for (; i < end; i++) part += x[i] * y[i];
        double value = part - correction, next = sum + value;
        correction = next - sum - value;
        sum = next;
    }
    return sum;
}

EXPORT(qr)
int qr(const double *source, const u32 *rows, double *matrix, int n, int p) {
    for (int j = 0; j <= p; j++) {
        const double *x = source + j * n;
        double *y = matrix + j * n;
        double origin = x[rows[0]], sum = 0, correction = 0;
        for (int i = 0; i < n;) {
            int end = i + 16 < n ? i + 16 : n;
            double part = 0;
            for (; i < end; i++) {
                y[i] = x[rows[i]] - origin;
                part += y[i];
            }
            double value = part - correction, next = sum + value;
            correction = next - sum - value;
            sum = next;
        }
        double offset = sum / n;
        for (int i = 0; i < n; i++) y[i] -= offset;
    }
    for (int i = 0; i < p; i++) {
        double *x = matrix + i * n;
        double previous = 0;
        for (int j = 0; j < i; j++) previous += x[j] * x[j];
        double remaining = product(x, x, i, n);
        if (!(remaining > 1e-14 * (previous + remaining))) return 0;
        double diagonal = (x[i] < 0 ? 1 : -1) * __builtin_sqrt(remaining);
        x[i] -= diagonal;
        double scale = -1 / (diagonal * x[i]);
        for (int j = i + 1; j <= p; j++) {
            double *y = matrix + j * n;
            double weight = product(x, y, i, n) * scale;
            for (int r = i; r < n; r++) y[r] -= weight * x[r];
        }
        x[i] = diagonal;
    }
    return 1;
}

// Match mean's constant-column shortcut and Neumaier correction. The caller handles overflow.
EXPORT(average)
double average(const double *x, int n) {
    double sum = 0, correction = 0;
    int constant = 1;
    for (int i = 0; i < n; i++) {
        double v = x[i], next = sum + v;
        constant &= v == x[0];
        correction += __builtin_fabs(sum) >= __builtin_fabs(v) ? sum - next + v : v - next + sum;
        sum = next;
    }
    return constant ? x[0] : (sum + correction) / n;
}

// Keep the same product grouping as centeredProduct and centeredSquares.
EXPORT(cross)
double cross(const double *x, const double *y, int n, double xm, double ym) {
    double sum = 0;
    for (int i = 0; i < n;) {
        int end = i + 128 < n ? i + 128 : n;
        double part = 0;
        for (; i + 3 < end; i += 4) {
            double a = (x[i] - xm) * (y[i] - ym);
            double b = (x[i + 1] - xm) * (y[i + 1] - ym);
            double c = (x[i + 2] - xm) * (y[i + 2] - ym);
            double d = (x[i + 3] - xm) * (y[i + 3] - ym);
            part += a + b + (c + d);
        }
        for (; i < end; i++) part += (x[i] - xm) * (y[i] - ym);
        sum += part;
    }
    return sum;
}
