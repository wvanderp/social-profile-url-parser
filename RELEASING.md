# releasing this package

To release a new version of the package, follow these steps:

1. Update the version number in `package.json` according to semantic versioning (e.g., from `1.0.0` to `1.1.0` for a minor update, or to `2.0.0` for a major update).
2. Run `pnpm install --frozen-lockfile`, then `pnpm build`, `pnpm lint`, and `pnpm test` to verify the release. Commit `pnpm-lock.yaml` whenever dependencies change.
3. Create a new entry in `CHANGELOG.md` for the new version, describing the changes made since the last release. Be sure to include any breaking changes if applicable.
4. Commit the changes to the repository with a message like "Release version X.Y.Z".
5. Push the changes to the remote repository.
6. Create a new tag for the new version using GitHub
7. This will trigger the GitHub Actions workflow to publish the new version to npm.

## When the example check blocks a release

Every property must match at least one of its own Wikidata examples. Properties that failed when the check was introduced are listed in `data/exampleExemptions.json`. `pnpm collect` takes a property off that list once it matches, and it has to keep matching from then on.

1. Run `pnpm check-examples` to see the failing properties.
2. Fix the pattern, formatter or examples on Wikidata.
3. Run `pnpm collect` and commit the changed files in `data`.

If it can not be fixed on Wikidata, add the property ID to `data/exampleExemptions.json`.

The check on the `https?://(?:www\.)?` prefix works the same way, with `data/prefixExemptions.json`. The failing test shows what to change in the pattern.
