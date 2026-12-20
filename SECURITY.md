# Security Policy

## Supported versions

Only the currently deployed `main` branch of this repository (the live
zeusai.pro service) is supported with security fixes.

## Reporting a vulnerability

Email the owner directly: **vladoi_ionut@yahoo.com** with subject
`[security] <short summary>`. Please include:

- the affected URL/endpoint or file,
- reproduction steps or a proof of concept,
- the impact you believe it has.

Do not open a public issue for an unpatched vulnerability, and do not
access, modify, or exfiltrate other users' data while testing. Testing
against your own account/orders is welcome.

## What to expect

- Acknowledgement within 72 hours.
- A fix or a mitigation plan within 14 days for critical/high issues
  (money-path, authentication, SSRF, signing).
- Credit in the fix commit/PR if you want it.

## Scope notes

- Payment/signing verification is pinned to the server public key
  published at https://zeusai.pro/witness.json; reports of forged
  receipts that verify against a *foreign* key are out of scope unless
  our verifier accepts them.
- `/.well-known/security.txt` on zeusai.pro mirrors this contact.
