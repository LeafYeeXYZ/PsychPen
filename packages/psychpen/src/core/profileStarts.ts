import type { Compute } from './compute.ts'

// Only advance the early EM steps. Each start keeps its original index.
// Storage layout per class: prior, p means, p variances.
const shader = `
@group(0) @binding(0) var<storage,read> x:array<f32>;
@group(0) @binding(1) var<storage,read> initial:array<f32>;
@group(0) @binding(2) var<storage,read> dims:array<u32>;
@group(0) @binding(3) var<storage,read_write> prob:array<f32>;
@group(0) @binding(4) var<storage,read_write> partial:array<f32>;
@group(0) @binding(5) var<storage,read_write> state:array<f32>;

@compute @workgroup_size(128)
fn expectation(@builtin(global_invocation_id) id:vec3u){
  let n=dims[0];let p=dims[1];let k=dims[2];let m=2*p+1;
  let base=id.y*(k*m+1);
  let step=state[base];
  if(id.x>=n || step<0){return;}
  var scores:array<f32,8>;
  var peak=-1e35f;
  for(var c=0u;c<k;c++){
    let pos=base+1+c*m;
    var v=log(select(state[pos],initial[pos],step==0));
    for(var j=0u;j<p;j++){
      let mu=select(state[pos+1+j],initial[pos+1+j],step==0);
      let variance=select(state[pos+1+p+j],initial[pos+1+p+j],step==0);
      let r=x[j*n+id.x]-mu;
      v-=0.5*(log(variance)+r*r/variance);
    }
    scores[c]=v;peak=max(peak,v);
  }
  var total=0f;
  for(var c=0u;c<k;c++){
    scores[c]=exp(scores[c]-peak);
    total+=scores[c];
  }
  for(var c=0u;c<k;c++){prob[(id.y*k+c)*n+id.x]=scores[c]/total;}
}

// Coalesced reads across adjacent cases. Pairwise reduction within each tile.
var<workgroup> sums:array<vec3f,128>;
@compute @workgroup_size(128)
fn moments(@builtin(workgroup_id) group:vec3u,@builtin(local_invocation_index) lane:u32){
  let n=dims[0];let p=dims[1];let k=dims[2];let tiles=dims[3];
  let j=group.y%p;let c=group.y/p;
  var acc=vec3f(0);
  for(var i=group.x*1024+lane;i<min(n,(group.x+1)*1024);i+=128){
    let w=prob[c*n+i];let v=x[j*n+i];
    acc+=vec3f(w,w*v,w*v*v);
  }
  sums[lane]=acc;
  for(var h=64u;h>0;h=h>>1u){
    workgroupBarrier();
    if(lane<h){sums[lane]+=sums[lane+h];}
  }
  if(lane==0){
    let pos=(group.y*tiles+group.x)*3;
    partial[pos]=sums[0].x;partial[pos+1]=sums[0].y;partial[pos+2]=sums[0].z;
  }
}

var<workgroup> next:array<f32,488>;
@compute @workgroup_size(32)
fn update(@builtin(workgroup_id) group:vec3u,@builtin(local_invocation_index) j:u32){
  let n=dims[0];let p=dims[1];let k=dims[2];let tiles=dims[3];let m=2*p+1;
  let base=group.x*(k*m+1);
  if(j<p){
    var pooled=0f;
    for(var c=0u;c<k;c++){
      var totals=vec3f(0);
      for(var i=0u;i<tiles;i++){
        let pos=(((group.x*k+c)*p+j)*tiles+i)*3;
        totals+=vec3f(partial[pos],partial[pos+1],partial[pos+2]);
      }
      let mu=totals.y/max(totals.x,1e-10);
      let ss=totals.z-mu*totals.y;
      if(j==0){next[c*m]=totals.x/f32(n);}
      next[c*m+1+j]=mu;
      next[c*m+1+p+j]=ss/max(totals.x,1e-10);
      pooled+=ss/f32(n);
    }
    if(dims[4]==0){for(var c=0u;c<k;c++){next[c*m+1+p+j]=pooled;}}
  }
  workgroupBarrier();
  if(j==0 && state[base]>=0){
    let step=state[base];
    var change=0f;
    for(var i=0u;i<k*m;i++){
      let pos=base+1+i;
      let old=select(state[pos],initial[pos],step==0);
      change=max(change,abs(next[i]-old));
      if((i%m==0 && next[i]*f32(n)<2.5) || (i%m>p && next[i]<1e-4)){
        state[base]=-1000;return;
      }
      state[pos]=next[i];
    }
    state[base]=select(step+1,-(step+1),change<select(0.0015,0.0005,k==2u));
  }
}`

export interface Start {
  means: Float64Array
  prior: Float64Array
  variances: Float64Array
  iterations: number
}

export async function profileStarts(
  columns: Float64Array[],
  k: number,
  varying: boolean,
  seeds: Float64Array[],
  compute: Compute,
) {
  const p = columns.length,
    n = columns[0].length,
    tiles = Math.ceil(n / 1024)
  const data = new Float32Array(p * n)
  columns.forEach((x, j) => data.set(x, j * n))
  const m = 1 + 2 * p,
    stride = k * m + 1
  const batch = Math.min(16, Math.floor(16_777_216 / (n * k + tiles * p * k * 3)))
  if (!batch || p > 30 || k > 8) throw RangeError('Profile batch too large')
  const starts: (Start | undefined)[] = []
  const rounds = 160
  for (let offset = 0; offset < seeds.length; offset += batch) {
    const size = Math.min(batch, seeds.length - offset)
    const initial = new Float32Array(stride * size)
    for (let s = 0; s < size; s++)
      for (let c = 0; c < k; c++) {
        const pos = s * stride + 1 + c * m
        initial[pos] = 1 / k
        initial.set(seeds[offset + s].subarray(c * p, (c + 1) * p), pos + 1)
        initial.fill((n - 1) / n, pos + 1 + p, pos + m)
      }
    const bytes = await compute({
      shader,
      input: [data, initial, new Uint32Array([n, p, k, tiles, Number(varying)])],
      scratch: [size * n * k * 4, size * tiles * p * k * 12],
      output: initial.byteLength,
      passes: [
        ['expectation', Math.ceil(n / 128), size],
        ['moments', tiles, p * k * size],
        ['update', size, 1],
      ],
      repeat: rounds,
    })
    const result = new Float32Array(bytes)
    for (let s = 0; s < size; s++) {
      const base = s * stride,
        iterations = Math.abs(result[base])
      const means = new Float64Array(k * p),
        variances = new Float64Array(k * p),
        prior = new Float64Array(k)
      for (let c = 0; c < k; c++) {
        const pos = base + 1 + c * m
        prior[c] = result[pos]
        means.set(result.subarray(pos + 1, pos + 1 + p), c * p)
        variances.set(result.subarray(pos + 1 + p, pos + m), c * p)
      }
      const valid =
        result[base] < 0 &&
        iterations >= 1 &&
        iterations <= rounds &&
        prior.every((x) => x * n >= 2) &&
        Math.abs(prior.reduce((a, b) => a + b, 0) - 1) < 1e-4 &&
        means.every(Number.isFinite) &&
        variances.every((x) => x > 1e-5 && Number.isFinite(x))
      starts.push(valid ? { means, variances, prior, iterations } : undefined)
    }
  }
  return starts
}
