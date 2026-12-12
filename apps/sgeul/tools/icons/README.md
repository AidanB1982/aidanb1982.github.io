# Optional icon tooling

Run `npm ci --prefix tools/icons --ignore-scripts` from apps/sgeul, then `npm run icons`. This separate locked toolchain is not installed by normal application builds. Use only the committed trusted artwork. Review generated Android resources before committing. Do not run during signing or on untrusted image input. Audit separately with `npm audit --prefix tools/icons --audit-level=low`.
