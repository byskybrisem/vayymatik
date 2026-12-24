// Position-based fluid (Macklin & Mueller 2013) written for the pancake shot: syrup poured on a pat of butter,
// running over a stack of pancakes. Viscosity (XSPH), pairwise cohesion and wall adhesion make it cling and drip.
//   g++ -O3 -march=native -fopenmp syrup.cpp -o syrup && ./syrup ../cartoon/public/syrup.bin
// Output (little endian): u32 frames, u32 maxN, f32 min[3], f32 size[3], u32 count[frames], then one u32 per particle: x 11 bit | y 10 bit | z 11 bit.
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <vector>
#include <algorithm>
struct V { float x, y, z; };
static V operator+(V a, V b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static V operator-(V a, V b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static V operator*(V a, float s) { return {a.x * s, a.y * s, a.z * s}; }
static float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static float len(V a) { return std::sqrt(dot(a, a)); }

const float SP = 0.049f, H = SP * 2.15f, PI = 3.14159265f, R = SP * 0.5f;
const int FRAMES = 126, SUB = 5, ITER = 4, PRE = 36;     // PRE: frames simulated before the first stored one
const float DT = 1.f / 30 / SUB, G = -13.f;

// ---- set: must match Pankek.tsx (STACK / BUTTER) ----
struct Disc { float x, y, z, r, h; };
const Disc STACK[4] = {{0.05f, 0.34f, 0.02f, 1.38f, .16f}, {-0.06f, 0.74f, -0.03f, 1.32f, .16f}, {0.05f, 1.14f, 0.04f, 1.36f, .16f}, {-0.02f, 1.54f, 0.f, 1.28f, .16f}};
const float RND = 0.13f;
static float sdDisc(V p, const Disc &d) {
  float a = std::atan2(p.z - d.z, p.x - d.x), rr = d.r + 0.035f * std::sin(3 * a + d.y * 9) + 0.02f * std::sin(7 * a + d.y * 5);
  float qx = std::hypot(p.x - d.x, p.z - d.z) - (rr - RND), qy = std::fabs(p.y - d.y) - (d.h + 0.03f - RND);
  return std::min(std::max(qx, qy), 0.f) + std::hypot(std::max(qx, 0.f), std::max(qy, 0.f)) - RND;
}
static float sdButter(V p) {
  const float ca = std::cos(0.5f), sa = std::sin(0.5f), r = 0.07f;
  V q = {p.x * ca + p.z * sa, p.y - 1.85f, -p.x * sa + p.z * ca};
  float x = std::fabs(q.x) - (0.34f - r), y = std::fabs(q.y) - (0.13f - r), z = std::fabs(q.z) - (0.29f - r);
  return std::min(std::max(x, std::max(y, z)), 0.f) + std::sqrt(std::pow(std::max(x, 0.f), 2) + std::pow(std::max(y, 0.f), 2) + std::pow(std::max(z, 0.f), 2)) - r;
}
static float sdPlate(V p) { // shallow dish: flat to r=2.0, rim rises to 0.22 at r=2.6
  float r = std::hypot(p.x, p.z), y = r < 2.f ? 0.f : 0.22f * std::pow((r - 2.f) / 0.6f, 2);
  return p.y - y;
}
static float sdf(V p) {
  float d = std::min(sdPlate(p), sdButter(p));
  for (auto &k : STACK) d = std::min(d, sdDisc(p, k));
  return d;
}
static V grad(V p) {
  const float e = 0.004f;
  V g = {sdf({p.x + e, p.y, p.z}) - sdf({p.x - e, p.y, p.z}), sdf({p.x, p.y + e, p.z}) - sdf({p.x, p.y - e, p.z}), sdf({p.x, p.y, p.z + e}) - sdf({p.x, p.y, p.z - e})};
  float l = len(g); return l > 1e-6f ? g * (1 / l) : V{0, 1, 0};
}
static float poly6(float r2) { float d = H * H - r2; return d <= 0 ? 0 : 315.f / (64 * PI * std::pow(H, 9)) * d * d * d; }
static float spiky(float r) { float d = H - r; return d <= 0 || r < 1e-6f ? 0 : -45.f / (PI * std::pow(H, 6)) * d * d / r; }
static float rnd() { static uint32_t s = 7; s = s * 1664525u + 1013904223u; return (s >> 8) / float(1 << 24); }

int main(int, char **av) {
  std::vector<V> x, v, p, dp; std::vector<float> lam;
  std::vector<std::vector<int>> nb;
  std::vector<std::vector<uint32_t>> out; std::vector<uint32_t> cnt;
  const V mn = {-2.4f, -0.05f, -2.4f}, sz = {4.8f, 4.7f, 4.8f};
  float rho0 = 0;                                     // rest density of a hexagonal-ish lattice
  for (int i = -4; i <= 4; i++) for (int j = -4; j <= 4; j++) for (int k = -4; k <= 4; k++) rho0 += poly6((i * i + j * j + k * k) * SP * SP);
  const float w0 = poly6(0.04f * H * H);
  const int GX = int(5.8f / H) + 3, GY = int(6.f / H) + 3;
  float acc = 0;
  for (int f = -PRE; f < FRAMES; f++) {
    for (int s = 0; s < SUB; s++) {
      float t = f + s / float(SUB);
      // ---- emitter: a slightly swirling jet; runs dry at the end so the last thread pinches off
      float ex = 0.10f * std::sin(t * 0.075f) + 0.03f, ez = 0.12f * std::cos(t * 0.06f), rad = t < 84 ? 0.185f : 0.185f * std::max(0.f, 1 - (t - 84) / 12);
      const float vy = -4.0f; acc += -vy * DT;
      while (acc >= SP) {
        acc -= SP;
        if (rad > 0.02f) for (float a = -0.22f; a <= 0.22f; a += SP) for (float b = -0.22f; b <= 0.22f; b += SP) if (a * a + b * b < rad * rad) {
          x.push_back({ex + a + (rnd() - .5f) * .01f, 4.55f - acc, ez + b + (rnd() - .5f) * .01f}); v.push_back({0, vy, 0});
        }
      }
      int n = x.size(); p.resize(n); dp.resize(n); lam.resize(n); nb.resize(n);
      #pragma omp parallel for
      for (int i = 0; i < n; i++) { v[i].y += G * DT; p[i] = x[i] + v[i] * DT; }
      // ---- neighbours
      std::vector<int> head(GX * GY * GX, -1), nxt(n), cid(n);
      auto cell = [&](V q, int &a, int &b, int &c) { a = std::clamp(int((q.x + 2.9f) / H) + 1, 0, GX - 1); b = std::clamp(int((q.y + .3f) / H) + 1, 0, GY - 1); c = std::clamp(int((q.z + 2.9f) / H) + 1, 0, GX - 1); };
      for (int i = 0; i < n; i++) { int a, b, c; cell(p[i], a, b, c); cid[i] = (b * GX + c) * GX + a; nxt[i] = head[cid[i]]; head[cid[i]] = i; }
      #pragma omp parallel for schedule(dynamic, 128)
      for (int i = 0; i < n; i++) {
        nb[i].clear(); int a, b, c; cell(p[i], a, b, c);
        for (int B = std::max(0, b - 1); B <= std::min(GY - 1, b + 1); B++) for (int C = std::max(0, c - 1); C <= std::min(GX - 1, c + 1); C++) for (int A = std::max(0, a - 1); A <= std::min(GX - 1, a + 1); A++)
          for (int j = head[(B * GX + C) * GX + A]; j >= 0; j = nxt[j]) if (j != i) { V d = p[i] - p[j]; if (dot(d, d) < H * H * 1.1f) nb[i].push_back(j); }
      }
      // ---- density constraint
      for (int it = 0; it < ITER; it++) {
        #pragma omp parallel for schedule(static, 256)
        for (int i = 0; i < n; i++) {
          float rho = poly6(0), s2 = 0; V gi = {0, 0, 0};
          for (int j : nb[i]) { V d = p[i] - p[j]; float r = len(d); rho += poly6(r * r); V g = d * (spiky(r) / rho0); gi = gi + g; s2 += dot(g, g); }
          float C = rho / rho0 - 1; if (C < 0) C *= 0.12f;            // weak pull keeps threads together without clumping
          lam[i] = -C / (s2 + dot(gi, gi) + 160.f);
        }
        #pragma omp parallel for schedule(static, 256)
        for (int i = 0; i < n; i++) {
          V d = {0, 0, 0};
          for (int j : nb[i]) { V e = p[i] - p[j]; float r = len(e), q = poly6(r * r) / w0, sc = -0.00006f * q * q * q * q; d = d + e * ((lam[i] + lam[j] + sc) * spiky(r) / rho0); }
          float l = len(d); if (l > 0.3f * SP) d = d * (0.3f * SP / l);
          dp[i] = d;
        }
        #pragma omp parallel for schedule(static, 256)
        for (int i = 0; i < n; i++) {
          V q = p[i] + dp[i]; float s = sdf(q);
          if (s < R) q = q + grad(q) * (R - s);
          p[i] = q;
        }
      }
      // ---- velocities: wall friction, adhesion, XSPH viscosity
      std::vector<V> nv(n);
      #pragma omp parallel for schedule(static, 256)
      for (int i = 0; i < n; i++) {
        V u = (p[i] - x[i]) * (1 / DT); float s = sdf(p[i]);
        if (s < 2.4f * SP) {
          V g = grad(p[i]); float un = dot(u, g), near = std::clamp(1 - (s - R) / (2.4f * SP - R), 0.f, 1.f);
          V ut = u - g * un; u = ut * (1 - 0.035f * near) + g * std::min(un, 0.6f);
          if (s > R) u = u - g * (9.f * near * DT * 5.f);
        }
        float l = len(u); if (l > 9) u = u * (9 / l);
        nv[i] = u;
      }
      #pragma omp parallel for schedule(static, 256)
      for (int i = 0; i < n; i++) {
        V a = {0, 0, 0}; float w = 0;
        for (int j : nb[i]) { V d = p[i] - p[j]; float k = poly6(dot(d, d)); a = a + (nv[j] - nv[i]) * k; w += k; }
        v[i] = nv[i] + (w > 0 ? a * (0.42f / (w + poly6(0))) : V{0, 0, 0});
      }
      x = p;
    }
    // drop runaways
    size_t m = 0; for (size_t i = 0; i < x.size(); i++) if (std::hypot(x[i].x, x[i].z) < 2.35f && x[i].y > -0.05f) { x[m] = x[i]; v[m] = v[i]; m++; } x.resize(m); v.resize(m);
    if (f >= 0) {
      std::vector<uint32_t> o; o.reserve(m);
      auto q = [](float a, int hi) { return uint32_t(std::lround(std::clamp(a, 0.f, 1.f) * hi)); };
      for (size_t i = 0; i < m; i++) o.push_back(q((x[i].x - mn.x) / sz.x, 2047) | q((x[i].y - mn.y) / sz.y, 1023) << 11 | q((x[i].z - mn.z) / sz.z, 2047) << 21);
      out.push_back(o); cnt.push_back(m);
      if (f % 15 == 0) { float my = 0, mv = 0; for (auto &q : v) mv += len(q); int low = 0; for (auto &q : x) if (q.y < 1.5f) low++; printf("f%d n=%zu meanv=%.2f below-top=%d\n", f, m, mv / m, low); (void)my; fflush(stdout); }
    }
  }
  FILE *F = fopen(av[1], "wb"); uint32_t fr = FRAMES, mx = *std::max_element(cnt.begin(), cnt.end());
  fwrite(&fr, 4, 1, F); fwrite(&mx, 4, 1, F); fwrite(&mn, 4, 3, F); fwrite(&sz, 4, 3, F); fwrite(cnt.data(), 4, FRAMES, F);
  for (auto &o : out) fwrite(o.data(), 4, o.size(), F);
  printf("bytes %ld max %u\n", ftell(F), mx); fclose(F);
}
