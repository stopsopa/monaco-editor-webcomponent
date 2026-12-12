
NPM TRUSTED PUBLISHING SETUP
============================

GOAL
----
Publish npm packages through GitHub Actions using OIDC.
No NPM_TOKEN required.


1. NPM CONFIGURATION
--------------------

Go to:
[https://www.npmjs.com/package/composite-monaco-diff/access](https://www.npmjs.com/settings/stopsopa-owner/packages) 
find the package and go to `Settings` page
press `Github Actions`

```
Trusted Publisher:

Publisher:              GitHub Actions
Label:                  GitHub Actions - tests.yml
Organization or user:   stopsopa
Repository:             monaco-editor-webcomponent
Workflow filename:      tests.yml
Environment name:       (leave empty)

Allowed actions:

[x] Allow npm publish
[ ] Allow npm dist-tag

npm stage publish is always allowed.

Click "Set up connection".
```

2. GITHUB WORKFLOW
------------------

Open:
.github/workflows/tests.yml

Add at the top level:

permissions:
  contents: read
  id-token: write

Use Node.js 24 and npm 11.5.1 or newer.

Setup Node.js:

- uses: actions/setup-node@v6
  with:
    node-version: '24'
    registry-url: 'https://registry.npmjs.org'
    package-manager-cache: false

Publishing step:

- name: Publish to npm
  run: npm publish

No NPM_TOKEN or NODE_AUTH_TOKEN required.


3. PACKAGE.JSON
---------------

Check repository URL:

{
  "repository": {
    "type": "git",
    "url": "https://github.com/stopsopa/monaco-editor-webcomponent.git"
  }
}

Make sure the package name matches the npm
package where Trusted Publisher was configured.


4. PUBLISH
----------

1. Preserve existing tests and build steps.
2. Commit and push workflow changes.
3. Update package.json version if necessary.
4. Trigger the publishing workflow.
5. Check GitHub Actions and npm.

Example tag trigger:

git tag v1.0.1
git push origin v1.0.1

Only use this if your workflow publishes on tags.


5. VALIDATION
-------------

Initial npm status:
Pending validation

After the first successful publication:
Trusted Publisher configuration should be validated.

Deadline displayed by npm:
December 10, 2026, 11:51 PM UTC

Complete the first successful publication before
this deadline.


6. SECURITY
-----------

Recommended npm setting:

Require two-factor authentication and disallow
bypass 2FA tokens.

Trusted Publishing remains compatible.


OFFICIAL DOCUMENTATION
----------------------

https://docs.npmjs.com/trusted-publishers/

https://github.com/stopsopa/monaco-editor-webcomponent
