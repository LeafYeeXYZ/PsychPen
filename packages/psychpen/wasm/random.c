typedef unsigned int u32;
typedef unsigned int Words __attribute__((vector_size(16), aligned(4), may_alias));
typedef double Pair __attribute__((vector_size(16)));
typedef struct {
    u32 state[624];
    Pair coefficients[24];
} Stream;

__attribute__((import_module("env"), import_name("log"))) double logarithm(double);

static inline u32 twist(u32 a, u32 b, u32 c) {
    u32 x = (a & 0x80000000u) | (b & 0x7fffffffu);
    return c ^ (x >> 1) ^ (-(x & 1) & 0x9908b0dfu);
}

__attribute__((export_name("advance")))
void advance(Stream *stream, int blocks) {
    u32 *s = stream->state;
    while (blocks-- > 0) {
        for (int i = 0; i < 227; i++) s[i] = twist(s[i], s[i + 1], s[i + 397]);
        for (int i = 227; i < 623; i++) s[i] = twist(s[i], s[i + 1], s[i - 227]);
        s[623] = twist(s[623], s[0], s[396]);
    }
}

// AS 241, using identical Horner steps for the numerator and denominator.
static inline double rational(const Pair *c, double x) {
    Pair r = c[7];
    for (int i = 6; i >= 0; i--) r = r * x + c[i];
    return r[0] / r[1];
}

static inline double quantile(const Pair *c, u32 first, u32 second) {
    double p = ((first >> 5) + (second ? (double)second : 0.5) / 4294967296.) / 134217728.;
    double q = p - 0.5;
    if (__builtin_fabs(q) <= 0.425) return q * rational(c, 0.180625 - q * q);
    if (p == 1) return __builtin_inf();
    // A nonzero MT tail is at least 2⁻⁶⁰, so AS 241 never needs subnormal refinement.
    double r = __builtin_sqrt(-logarithm(q < 0 ? p : 1 - p));
    double z = r <= 5 ? rational(c + 8, r - 1.6) : rational(c + 16, r - 5);
    return q < 0 ? -z : z;
}

__attribute__((export_name("normals")))
int normals(Stream *stream, int index, double *out, int n) {
    const u32 *s = stream->state;
    while (n > 0) {
        if (index == 624) {
            advance(stream, 1);
            index = 0;
        }
        int count = (624 - index) / 2;
        if (count > n) count = n;
        n -= count;
        for (; count > 0; count -= 2) {
            // Avoid loading past the final pair of words in a block.
            Words v = index == 622 ? (Words){s[index], s[index + 1], 0, 0}
                                   : *(const Words *)(s + index);
            v ^= v >> 11;
            v ^= (v << 7) & 0x9d2c5680u;
            v ^= (v << 15) & 0xefc60000u;
            v ^= v >> 18;
            *out++ = quantile(stream->coefficients, v[0], v[1]);
            index += 2;
            if (count > 1) {
                *out++ = quantile(stream->coefficients, v[2], v[3]);
                index += 2;
            }
        }
    }
    return index;
}
