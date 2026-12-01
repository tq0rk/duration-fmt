# Security policy

## Supported versions

Security fixes are released for the latest published version of
`duration-fmt`. While the package is at 0.x, that means the latest 0.x release.

## Reporting a vulnerability

Please report vulnerabilities privately through GitHub's
[private vulnerability reporting](https://github.com/tq0rk/duration-fmt/security/advisories/new)
(the "Report a vulnerability" button on the Security tab), not in a public
issue.

Include the affected version, a description, and a way to reproduce it. You
should get a first reply within 7 days. Once a fix is released, the advisory is
published with credit to the reporter unless you prefer otherwise.

## Scope

`duration-fmt` has no runtime dependencies, does no I/O and does not evaluate
input as code. The most likely class of issue is excessive CPU or memory use on
crafted input (for example a very long ISO 8601 string); reports of that kind
are in scope.
