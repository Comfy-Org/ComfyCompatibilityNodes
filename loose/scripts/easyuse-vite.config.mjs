import base from '/Users/ben/popbot/workspaces/dirk4/src-untrusted/easyuse-frontend/vite.config.js'
export default (env) => {
  const config = base(env)
  config.root = '/Users/ben/popbot/workspaces/dirk4/src-untrusted/easyuse-frontend'
  config.build.watch = null
  config.build.rollupOptions.output.dir = '/Users/ben/popbot/workspaces/dirk4/work/easyuse-build/v2'
  return config
}
