import { posix } from 'node:path';

function resolveDependency(packages, from, name) {
  for (let dir = from; ; dir = posix.dirname(dir)) {
    if (posix.basename(dir) !== 'node_modules') {
      const key = posix.join(dir, 'node_modules', name);
      if (Object.hasOwn(packages, key)) {
        return packages[key].link ? packages[key].resolved : key;
      }
    }
    if (dir === '.') return undefined;
  }
}

// Lockfile flags describe the entire install, not whether a specific workspace ships a
// hoisted package. Follow its resolved edges to keep directory-scoped exceptions narrow.
export function workspaceDependencyScopes(packages, project) {
  const scopes = new Map();
  const strength = { 'dev (optional)': 0, dev: 1, optional: 2, runtime: 3 };
  function visit(key, scope) {
    if (strength[scopes.get(key)] >= strength[scope]) return;
    scopes.set(key, scope);
    follow(key, scope, false);
  }
  function follow(key, scope, projectRoot) {
    const meta = packages[key];
    if (!meta) return;
    const edges = {
      ...Object.fromEntries(Object.keys(meta.peerDependencies ?? {}).map((name) =>
        [name, meta.peerDependenciesMeta?.[name]?.optional ? 'optional' : 'runtime'])),
      ...Object.fromEntries(Object.keys(meta.dependencies ?? {}).map((name) => [name, 'runtime'])),
      ...Object.fromEntries(Object.keys(meta.optionalDependencies ?? {}).map((name) => [name, 'optional'])),
    };
    if (projectRoot) {
      for (const name of Object.keys(meta.devDependencies ?? {})) {
        if (!Object.hasOwn(edges, name)) edges[name] = 'dev';
      }
    }
    for (const [name, edgeScope] of Object.entries(edges)) {
      const resolved = resolveDependency(packages, key, name);
      if (resolved === undefined) continue;
      const nextScope = edgeScope === 'optional' && scope === 'dev' ? 'dev (optional)' :
        strength[edgeScope] < strength[scope] ? edgeScope : scope;
      visit(resolved, nextScope);
    }
  }
  follow(project, 'runtime', true);
  return scopes;
}
