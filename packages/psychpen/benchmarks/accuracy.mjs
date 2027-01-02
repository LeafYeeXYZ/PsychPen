import { execFileSync } from 'node:child_process'
import { join } from 'node:path'

function run(file, ...args) {
  console.log('Checking', file)
  const path = join(import.meta.dirname, file)
  const python = file.endsWith('.py')
  execFileSync(python ? 'python3' : process.execPath, python ? ['-B', path] : [path, ...args], {
    stdio: 'inherit',
    env: {
      ...process.env,
      VECLIB_MAXIMUM_THREADS: '1',
      OPENBLAS_NUM_THREADS: '1',
      OMP_NUM_THREADS: '1',
    },
  })
}

run('run.mjs', '--check')
run('run.mjs', '--check', '--only', 'Multivariate')
run('../tests/precision/ordination.py')
run('../tests/clusteringReference.ts')
run('../tests/precision/discriminant.py')
run('precision/run.mjs', '--check')
run('expanded/run.mjs', '--check')
run('precision/factorial.py')
run('../tests/factorialReference.mjs')
run('../tests/precision/semConstraints.py')
run('../tests/precision/semDiagnostics.py')
run('../tests/precision/semComparison.py')
run('precision/factorScores.py')
run('precision/ordinalParallel.py')
run('../tests/precision/retention.py')
run('../tests/precision/mixedEfa.py')
run('../tests/rotationReference.mjs')
run('../tests/precision/measurement.py')
run('../tests/latent/esem.py')
run('../tests/precision/validity.py')
run('../tests/precision/partial.py')
run('../tests/precision/partialOrdinal.py')
run('../tests/precision/longitudinal.py')
run('../tests/precision/secondOrder.py')
run('../tests/precision/secondOrderOrdinal.py')
run('../tests/precision/mimic.py')
run('../tests/precision/ordinalSem.py')
run('../tests/precision/pathContrasts.py')
run('../tests/precision/interaction.py')
run('../tests/precision/semNonlinear.py')
run('report.mjs', '--check', '--docs')
