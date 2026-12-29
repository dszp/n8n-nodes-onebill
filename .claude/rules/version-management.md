# Version Management

## Version Bump Checklist

1. **`package.json`** and **`package-lock.json`** — run `npm version <x.y.z> --no-git-tag-version`, which updates both
2. **`CHANGELOG.md`** — a `## x.y.z (YYYY-MM-DD)` heading for the version

Leave `nodeVersion` in `nodes/OneBill/OneBill.node.json` at `1.0`. It names the node type's version
(`version` in the node's description), not the package's, and n8n does not read it.
