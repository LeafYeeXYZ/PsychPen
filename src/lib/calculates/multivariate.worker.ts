import { buildClustering } from './clusteringReport'
import { buildDiscriminant } from './discriminantReport'
import { modelWorker } from './modelWorker'
import { buildCCA, buildPCA } from './ordinationReport'
import type { MultivariateJob } from './runMultivariate'

globalThis.addEventListener(
  'message',
  modelWorker(({ method, rows, options }: MultivariateJob) => {
    switch (method) {
      case 'PCA':
        return buildPCA(rows, options)
      case 'CCA':
        return buildCCA(rows, options)
      case 'CLUSTERING':
        return buildClustering(rows, options)
      case 'DISCRIMINANT':
        return buildDiscriminant(rows, options)
    }
  }),
)
