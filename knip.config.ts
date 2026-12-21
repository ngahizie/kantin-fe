import type { KnipConfig } from 'knip'

const config: KnipConfig = {
  ignoreIssues: {
    'src/components/ui/**': ['exports', 'types'],
  },
}

export default config
