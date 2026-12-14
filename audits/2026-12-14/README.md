# December 14 CBOR review

The review covers Nachos, TACO and cbor.app 0.5.0. All local and remote branch tips were already contained in main except the app's Loom redesign (b933a3a), integrated by fast-forward. The npm registry served 0.3.0 at review time. Both consumers install the same archive with integrity pinned in their lockfiles.

## Evidence and limits

| Specification | Evidence and scope | Remaining boundary |
|---|---|---|
| [RFC 8949](https://www.rfc-editor.org/rfc/rfc8949.html) §§3–5 and 8 | Parser, deterministic encoder, wire tree, typed export, map equality, all initial byte families, malformed/truncated inputs and exhaustive half-precision width checks. Fixed nested key growth, aliased Buffer input, tag 23 case, tag 34 padding and tag 24 embedded syntax policy. | Explicit generic versus extended data models matter. Core normalization preserves explicit bignum tags, including those representable by basic integers. URI checks are scheme checks. Date checks do not consult a leap-second history. Diagnostic input is a subset. |
| [RFC 8742](https://www.rfc-editor.org/rfc/rfc8742.html), [RFC 9277](https://www.rfc-editor.org/rfc/rfc9277.html#section-2.3) | Incremental sequence framing, empty sequences, truncations, exact offsets and registered sequence label checks. Tag 63 is a separate IANA registration for an embedded sequence. | Checks cover the 12-byte label form. They do not authenticate the protocol or verify its application semantics. |
| [IANA](https://www.iana.org/assignments/cbor-tags/), RFCs 8746, 8943, 9090, 9164, 9581 | Registry snapshot 2026-12-11, 367 records including ranges and unassigned space. Generator now restricts records to the tag namespace and extracts content types. Registered validation covers typed arrays, dimensions, dates, OID encoding, IP forms and extended time. | Not every registration has a semantic validator. Homogeneity is application-defined. Binary128 values are available as bits. |
| [RFC 8610](https://www.rfc-editor.org/rfc/rfc8610.html), [9165](https://www.rfc-editor.org/rfc/rfc9165.html), [9682](https://www.rfc-editor.org/rfc/rfc9682.html), [9741](https://www.rfc-editor.org/rfc/rfc9741.html) | Optional pinned WASM backend. Added lowercase byte literal handling and positive/negative controls for .plus, .cat, .hex, .b64u and .base10. | Full grammar updates and all additional control operators remain unverified. Run user schemas under a worker deadline. |
| COSE RFCs 9052, 9053, 9864 | Existing Sign and Sign1 tests, separate trusted keys, protected headers and detached payload tests. | No claim about encryption, MAC or trust management. |
| [CIP-21](https://cips.cardano.org/cip/CIP-0021), [Conway CDDL](https://github.com/IntersectMBO/cardano-ledger/blob/master/eras/conway/impl/cddl/data/conway.cddl), CIP-25 | Both upstream CIP-21 and Conway schema bytes matched the September [manifest](../../specs/roadmap-2026-09/sources.json). Eight transaction IDs independently checked using CSL and CML. App fixtures include seven byte excerpts. | Structural interpretation, signing restrictions and era heuristics do not prove ledger acceptance or script execution. |

The [IETF working group](https://datatracker.ietf.org/wg/cbor/documents/) lists ongoing serialization, diagnostic notation and CDDL module work. Drafts are tracked separately from published standards. No draft conformance is claimed.

## Reproduction

Run npm ci, npm run type-check, npm test and npm run build on Node 24. The 53 test files contain 1,817 tests. The new tests are in src/__tests__/december-conformance.test.ts and roadmap-cddl.test.ts. Generate the offline registry using python3 scripts/generate-tag-registry.py.

TACO tracks 3,228 operations across 52 requirements. See the [catalog](https://github.com/marcuspuchalla/taco/blob/main/fixtures/requirements.json) for the scope of each claim. Its aggregate score includes adapter-specific profiles, schema and Cardano checks. A competitor without an exposed profile receives unsupported. Use the profile breakdown for like-for-like comparisons and the separate [direct benchmark](https://github.com/marcuspuchalla/taco/blob/main/docs/benchmark-2026-12.md) for speed. The single-machine measurements do not support a fastest-library claim.

The app reuses parser nodes for Cardano annotation and sequence items, retains sequence settings in shared fragments and excludes query strings and fragments from analytics. Old query links still send the query to the hosting server. Browser checks cover real transactions, WASM, PWA updates, navigation, linked inspection, registry searches, shared sequences and export. The pinned app corpus tests the installed codec, not the UI for each individual operation.

## Priorities

1. Measure a value-only decoding path against the same typed fixtures before bypassing wire tree construction. Include allocation measurements, larger maps and public Cardano transactions in subsequent benchmarks.
2. Expand independent application profile adapters and run additional CDDL grammar, URI and COSE interoperability vectors. Specify an explicit extended integer normalization policy.
3. Recheck new IANA entries and draft revisions on each release. Keep registry coverage, semantic validation and cryptographic verification distinct.
