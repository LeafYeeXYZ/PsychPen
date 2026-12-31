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
run('precision/run.mjs', '--check')
run('expanded/run.mjs', '--check')
run('precision/factorial.py')
run('../tests/factorialReference.mjs')
run('../tests/precision/semConstraints.py')
run('../tests/precision/semDiagnostics.py')
run('../tests/precision/semComparison.py')
run('report.mjs', '--check', '--docs')
