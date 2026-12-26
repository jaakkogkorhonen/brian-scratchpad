# macOS Python runtime

The macOS package embeds CPython 3.12.12 from Astral's `python-build-standalone` distribution through `uv`. The patch version is pinned in `scripts/bundle-python.sh`; `uv` checks its official release metadata and artifact digest before extracting it. Build on the target Mac architecture (Apple Silicon or Intel). The resulting runtime lives under `Contents/Resources/python` and has `bin/python3` and `bin/python` entry points.

The runtime installs the exact Google Calendar OAuth dependency graph from [`scripts/python-runtime.lock`](../scripts/python-runtime.lock). Every package is version pinned and carries PyPI wheel and source archive SHA-256 hashes. `uv pip install --require-hashes` rejects artifacts that do not match the lock. Refresh this lock deliberately when changing the OAuth helper dependency; do not resolve floating packages in the app build.

Build-time requirements are macOS and `uv`. A managed CPython 3.12.12 installation can be reused for an offline local build; otherwise `uv` downloads and verifies the pinned standalone distribution. Dependency wheels must be available from the `uv` cache or PyPI. The runtime contains only Python and declared third-party packages. It does not copy user configuration, OAuth credentials, databases, tokens, or the user's home directory.

Third-party runtime components and licenses:

- CPython: PSF License, see <https://docs.python.org/3/license.html>.
- google-auth-oauthlib, google-auth: Apache License 2.0.
- requests-oauthlib, oauthlib: BSD 3-Clause License.
- requests, urllib3, certifi: Apache License 2.0 / MIT (see each upstream distribution's license metadata).
- pyasn1, pyasn1-modules: BSD 2-Clause License.
- cryptography: Apache License 2.0 or BSD 3-Clause License; cffi and pycparser: MIT License.
- charset-normalizer: MIT License; idna: BSD 3-Clause License.

The upstream project license files should be included with redistributed third-party software as required by their terms. The package builder should retain this document with release materials and include the corresponding license texts in the packaged app when producing a distributable release.
