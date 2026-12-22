# Changelog

## [0.17.1](https://github.com/jimeh/airplan/compare/v0.17.0...v0.17.1) (2026-12-22)


### Bug Fixes

* **page:** explain failed diagrams and polish drawn ones ([#189](https://github.com/jimeh/airplan/issues/189)) ([27cf2e4](https://github.com/jimeh/airplan/commit/27cf2e42318c5ed5d53a2bb0dc1d79dfe6b92fc6))
* **page:** give diagram sections distinct colors in dark themes ([#185](https://github.com/jimeh/airplan/issues/185)) ([f1c1b6f](https://github.com/jimeh/airplan/commit/f1c1b6f1e0c29fb54551988a04ffd0530fc3a226))
* **page:** make diagram viewer links clickable and phone views readable ([#186](https://github.com/jimeh/airplan/issues/186)) ([f1cdaca](https://github.com/jimeh/airplan/commit/f1cdacadc231eb1cf125b6dc0eea82bcf212e412))

## [0.17.0](https://github.com/jimeh/airplan/compare/v0.16.1...v0.17.0) (2026-12-22)


### Features

* **page:** upgrade diagrams to Mermaid 13 ([#175](https://github.com/jimeh/airplan/issues/175)) ([53bbec8](https://github.com/jimeh/airplan/commit/53bbec842d2656c31658a4add945460fef5dcfc8))

## [0.16.1](https://github.com/jimeh/airplan/compare/v0.16.0...v0.16.1) (2026-12-21)


### Bug Fixes

* **deps:** refresh dependencies and pinned tooling ([#173](https://github.com/jimeh/airplan/issues/173)) ([9d060c9](https://github.com/jimeh/airplan/commit/9d060c94cbfe877e87dabb5061cefacd2283e1a9))

## [0.16.0](https://github.com/jimeh/airplan/compare/v0.15.2...v0.16.0) (2026-12-17)


### Features

* **page:** keep the Pages rail on the current page across navigations ([#164](https://github.com/jimeh/airplan/issues/164)) ([2298b67](https://github.com/jimeh/airplan/commit/2298b67a29b8e8ec617efa61185c81f08b2f104d))
* **page:** make footer Previous/Next follow the Pages rail order ([#167](https://github.com/jimeh/airplan/issues/167)) ([1fca58e](https://github.com/jimeh/airplan/commit/1fca58e92d094cdc089d1e5ef18244977a20d406))

## [0.15.2](https://github.com/jimeh/airplan/compare/v0.15.1...v0.15.2) (2026-12-15)


### Bug Fixes

* **deps:** bump Go to 1.27.5 and x/net to v0.64.0 ([#162](https://github.com/jimeh/airplan/issues/162)) ([e345144](https://github.com/jimeh/airplan/commit/e3451441251f949332c455d17475e0cd8e46452e))

## [0.15.1](https://github.com/jimeh/airplan/compare/v0.15.0...v0.15.1) (2026-12-10)


### Bug Fixes

* **page:** keep wide rails within the viewport before they stick ([#159](https://github.com/jimeh/airplan/issues/159)) ([365bf25](https://github.com/jimeh/airplan/commit/365bf25634b8d4a1e4d692aa234696c5706231aa))

## [0.15.0](https://github.com/jimeh/airplan/compare/v0.14.0...v0.15.0) (2026-12-06)


### Features

* add local storage backend served by airplan serve ([#147](https://github.com/jimeh/airplan/issues/147)) ([f5ed592](https://github.com/jimeh/airplan/commit/f5ed5927594fb738444dc67e4117909bb6fea286))


### Bug Fixes

* **page:** make authored disclosures look clickable ([#148](https://github.com/jimeh/airplan/issues/148)) ([d29a9bd](https://github.com/jimeh/airplan/commit/d29a9bd606cafa393169996bdf7cba50c618750b))

## [0.14.0](https://github.com/jimeh/airplan/compare/v0.13.0...v0.14.0) (2026-12-06)


### Features

* **deps:** upgrade Mermaid to 12.4.1 and fail updates on new majors ([#143](https://github.com/jimeh/airplan/issues/143)) ([19f66c6](https://github.com/jimeh/airplan/commit/19f66c6eb6af57ffb7364c4b33e1890ede5b51ee))


### Bug Fixes

* **deps:** pin mise 2026.12.2 in CI and patch Go and DOMPurify advisories ([#141](https://github.com/jimeh/airplan/issues/141)) ([557229c](https://github.com/jimeh/airplan/commit/557229cd0981d230c90766cc662f4327f4d2cd20))
* **deps:** refresh dependencies and fix regressions they expose ([#140](https://github.com/jimeh/airplan/issues/140)) ([2fc278e](https://github.com/jimeh/airplan/commit/2fc278eed3d94690f9810276ffa7336cbc44973a))
* **mcp:** redact nested hosted tool results ([#145](https://github.com/jimeh/airplan/issues/145)) ([e87d12e](https://github.com/jimeh/airplan/commit/e87d12e75d302fb0d7fa4aa1cdf3242967d05bd3))

## [0.13.0](https://github.com/jimeh/airplan/compare/v0.12.1...v0.13.0) (2026-10-30)


### ⚠ BREAKING CHANGES

* make upload file limit configurable and write marker v7 ([#132](https://github.com/jimeh/airplan/issues/132))
* **deps:** Release binaries now require macOS 13 or later. They are built with Go 1.27, which no longer supports macOS 12.
* **deps:** Importing `github.com/jimeh/airplan` now requires Go 1.27.2 or later.

### Features

* make upload file limit configurable and write marker v7 ([#132](https://github.com/jimeh/airplan/issues/132)) ([c8bb019](https://github.com/jimeh/airplan/commit/c8bb019ded30c687adb3997a59670b6a874a2433))


### Bug Fixes

* **deps:** resolve Go standard library vulnerabilities by upgrading to Go 1.27.2 ([#130](https://github.com/jimeh/airplan/issues/130)) ([90d2f64](https://github.com/jimeh/airplan/commit/90d2f6426ff3573fbb96f77f4185aa585bb067ab))
* **deps:** upgrade to Go 1.27.3 and refresh all dependencies ([#133](https://github.com/jimeh/airplan/issues/133)) ([f7b8b4c](https://github.com/jimeh/airplan/commit/f7b8b4c47aeb97b61d3cf16ec3c836b5587ce4d7))


### Miscellaneous Chores

* **deps:** raise the minimum Go version for importers to 1.27.2 ([#130](https://github.com/jimeh/airplan/issues/130)) ([90d2f64](https://github.com/jimeh/airplan/commit/90d2f6426ff3573fbb96f77f4185aa585bb067ab))
* **deps:** upgrade to Go 1.27.2 and refresh all dependencies ([#130](https://github.com/jimeh/airplan/issues/130)) ([90d2f64](https://github.com/jimeh/airplan/commit/90d2f6426ff3573fbb96f77f4185aa585bb067ab))

## [0.12.1](https://github.com/jimeh/airplan/compare/v0.12.0...v0.12.1) (2026-09-07)


### Bug Fixes

* **deps:** update dependencies and resolve security advisories ([#123](https://github.com/jimeh/airplan/issues/123)) ([9e55de8](https://github.com/jimeh/airplan/commit/9e55de87d9bdc0ad4ce18a7e96c40b5959ce569b))

## [0.12.0](https://github.com/jimeh/airplan/compare/v0.11.1...v0.12.0) (2026-08-25)


### Features

* add fixed navbar appearance setting ([#116](https://github.com/jimeh/airplan/issues/116)) ([e4959fd](https://github.com/jimeh/airplan/commit/e4959fd83ca280a7e6c9f6dc9013996d0b1256d4))

## [0.11.1](https://github.com/jimeh/airplan/compare/v0.11.0...v0.11.1) (2026-08-24)


### Bug Fixes

* keep Mermaid viewer sharp at high zoom ([#101](https://github.com/jimeh/airplan/issues/101)) ([bf4574a](https://github.com/jimeh/airplan/commit/bf4574a92d4b2ed532048c1effb9ee971a423fc8))
* prevent empty document scroll overflow ([#115](https://github.com/jimeh/airplan/issues/115)) ([424f230](https://github.com/jimeh/airplan/commit/424f230dd250d2c8dfb6fcaaf4d6ecede8b0329b))

## [0.11.0](https://github.com/jimeh/airplan/compare/v0.10.0...v0.11.0) (2026-08-24)


### Features

* add document bundle live demo ([#102](https://github.com/jimeh/airplan/issues/102)) ([1e224c6](https://github.com/jimeh/airplan/commit/1e224c636608c79bc75728ce1cd4755cbac9ca10))
* support document bundles and assets ([#97](https://github.com/jimeh/airplan/issues/97)) ([29faea8](https://github.com/jimeh/airplan/commit/29faea8b0f1b83d801055ec37a8d92fce8fdd7bb))


### Bug Fixes

* hide redundant all changes action ([#100](https://github.com/jimeh/airplan/issues/100)) ([fa1514b](https://github.com/jimeh/airplan/commit/fa1514b932d7c767a624e97f9fa32d6fb308d870))

## [0.10.0](https://github.com/jimeh/airplan/compare/v0.9.0...v0.10.0) (2026-08-18)


### Features

* add configurable themes ([#94](https://github.com/jimeh/airplan/issues/94)) ([fcd24a0](https://github.com/jimeh/airplan/commit/fcd24a0ded1329a0a449c9199db77f4e65e805c5))

## [0.9.0](https://github.com/jimeh/airplan/compare/v0.8.0...v0.9.0) (2026-08-18)


### Features

* add interactive Mermaid diagram viewer ([#88](https://github.com/jimeh/airplan/issues/88)) ([e5ec65e](https://github.com/jimeh/airplan/commit/e5ec65e73752cfcda816f111414de9d3cda649c7))

## [0.8.0](https://github.com/jimeh/airplan/compare/v0.7.0...v0.8.0) (2026-08-16)


### Features

* add document upload upgrades ([#84](https://github.com/jimeh/airplan/issues/84)) ([1cd804d](https://github.com/jimeh/airplan/commit/1cd804d0c0935b18efa18bbe60eeec1fabb0bcc8))
* add linked document revisions ([#87](https://github.com/jimeh/airplan/issues/87)) ([310501b](https://github.com/jimeh/airplan/commit/310501bdae568da5a3ff6fda4d94770d3d768eed))

## [0.7.0](https://github.com/jimeh/airplan/compare/v0.6.0...v0.7.0) (2026-08-15)


### Features

* add purge protection for individual uploads ([29f29fb](https://github.com/jimeh/airplan/commit/29f29fb0844cd0eb722adf6bdee5536992727280))


### Bug Fixes

* **ci:** verify container platforms by child digest ([#83](https://github.com/jimeh/airplan/issues/83)) ([621fabc](https://github.com/jimeh/airplan/commit/621fabce668404d01e9eb48a8b89709cbe1b4ff1))

## [0.6.0](https://github.com/jimeh/airplan/compare/v0.5.0...v0.6.0) (2026-08-14)


### Features

* **list:** make upload listings consistent and filterable ([#74](https://github.com/jimeh/airplan/issues/74)) ([854594c](https://github.com/jimeh/airplan/commit/854594c9ee88e26bffc0d03281942186a3168e96))
* publish official multi-platform server image ([#66](https://github.com/jimeh/airplan/issues/66)) ([2f041b0](https://github.com/jimeh/airplan/commit/2f041b03fe49976e90d3ea2a6754dc445e511dc8))

## [0.5.0](https://github.com/jimeh/airplan/compare/v0.4.1...v0.5.0) (2026-07-23)


### Features

* add self-hosted API and MCP transports ([#63](https://github.com/jimeh/airplan/issues/63)) ([7e8025d](https://github.com/jimeh/airplan/commit/7e8025da3c4b57dfa11e745f6978c6e28ae9c630))

## [0.4.1](https://github.com/jimeh/airplan/compare/v0.4.0...v0.4.1) (2026-07-22)


### Bug Fixes

* keep built-in page controls consistent ([#60](https://github.com/jimeh/airplan/issues/60)) ([5440b6e](https://github.com/jimeh/airplan/commit/5440b6eac7385f1a3209a4792def8ea98b77e32e))

## [0.4.0](https://github.com/jimeh/airplan/compare/v0.3.0...v0.4.0) (2026-07-21)


### Features

* share generic file collections ([#58](https://github.com/jimeh/airplan/issues/58)) ([f48d818](https://github.com/jimeh/airplan/commit/f48d818d88e60f94e2b67fc803360ea24d235957))

## [0.3.0](https://github.com/jimeh/airplan/compare/v0.2.1...v0.3.0) (2026-07-21)


### Features

* streamline upload discovery workflows ([#56](https://github.com/jimeh/airplan/issues/56)) ([8503d34](https://github.com/jimeh/airplan/commit/8503d34673995b07259c8f1cfb7b2158fa25f792))
* synchronize remote upload manifests ([#54](https://github.com/jimeh/airplan/issues/54)) ([114f982](https://github.com/jimeh/airplan/commit/114f98245121bc53a85c2b08f573f78aa121bc3b))

## [0.2.1](https://github.com/jimeh/airplan/compare/v0.2.0...v0.2.1) (2026-07-20)


### Bug Fixes

* restore macOS draft verification ([#52](https://github.com/jimeh/airplan/issues/52)) ([9ecb793](https://github.com/jimeh/airplan/commit/9ecb79355516f0477e38bc672929d8f7c88ce52d))

## [0.2.0](https://github.com/jimeh/airplan/compare/v0.1.0...v0.2.0) (2026-07-20)


### Features

* add document themes and improve printing ([#43](https://github.com/jimeh/airplan/issues/43)) ([8138352](https://github.com/jimeh/airplan/commit/8138352182dab6fa0e3d7a540c3d139360ae6ac4))
* add get subcommand and fetch demo bytes via storage API ([#50](https://github.com/jimeh/airplan/issues/50)) ([a81b502](https://github.com/jimeh/airplan/commit/a81b50224c85a4a41bb45c78c897247ad701c579))
* establish trusted macOS release binaries ([#35](https://github.com/jimeh/airplan/issues/35)) ([643409b](https://github.com/jimeh/airplan/commit/643409b8c341b942446c4328b1e240a09c8a448f))
* expose the bundled agent skill ([#44](https://github.com/jimeh/airplan/issues/44)) ([c1d560d](https://github.com/jimeh/airplan/commit/c1d560de5151f6d2daeb5a3eff4607f7d8a6f6f3))


### Bug Fixes

* improve mobile toolbar and demo PR readiness ([#46](https://github.com/jimeh/airplan/issues/46)) ([ce006cf](https://github.com/jimeh/airplan/commit/ce006cfe00c3d11d2432f76c536537e6ca230ee8))
* prevent redundant demo link refreshes ([#51](https://github.com/jimeh/airplan/issues/51)) ([9e70007](https://github.com/jimeh/airplan/commit/9e700076a4573509e92bb4e84539b4e9cdf81db0))

## 0.1.0 (2026-07-13)


### Features

* advertise built-in page color schemes ([#23](https://github.com/jimeh/airplan/issues/23)) ([326ae64](https://github.com/jimeh/airplan/commit/326ae64cfe97ddfd667f9a0dd840b777a56f7547))
* harden marker-managed upload lifecycle ([#18](https://github.com/jimeh/airplan/issues/18)) ([7a36fbc](https://github.com/jimeh/airplan/commit/7a36fbcafe195cb235544a748be016baaaeaba72))
* improve rendered document review and navigation ([#14](https://github.com/jimeh/airplan/issues/14)) ([8706498](https://github.com/jimeh/airplan/commit/87064989f64aadcde5cc8f18be7873dc95e506cb))
* make configured profiles discoverable ([#30](https://github.com/jimeh/airplan/issues/30)) ([36991d7](https://github.com/jimeh/airplan/commit/36991d75d242efb6c06a9c7a3ab86ae9345e77f8))
* make profile-aware operations safer and explainable ([#28](https://github.com/jimeh/airplan/issues/28)) ([e5bb7a2](https://github.com/jimeh/airplan/commit/e5bb7a2a3b0642697f06c0dfc11f4a9afd5bdf12))
* phase 1 MVP — shareable pages for markdown, HTML, and plain-text files ([#1](https://github.com/jimeh/airplan/issues/1)) ([2e93814](https://github.com/jimeh/airplan/commit/2e93814282e4da11d07d4dcdced994be2a9bca57))
* phase 2 — ergonomics, interactive pages, and release automation ([#2](https://github.com/jimeh/airplan/issues/2)) ([d5efd3f](https://github.com/jimeh/airplan/commit/d5efd3f6117842727b102b96037ecb46187c093c))
* phase 3 — history and cleanup commands ([#6](https://github.com/jimeh/airplan/issues/6)) ([1dafaca](https://github.com/jimeh/airplan/commit/1dafaca964065b898ae219b4cf491b5fc6836ff4))
* render Mermaid diagrams in markdown ([#19](https://github.com/jimeh/airplan/issues/19)) ([b520dee](https://github.com/jimeh/airplan/commit/b520dee2bd635cb5a4202429623c397c0ef63d2b))
* smooth rendered document navigation ([#21](https://github.com/jimeh/airplan/issues/21)) ([dc16ecd](https://github.com/jimeh/airplan/commit/dc16ecdb6c3d42024701499a0c81b5446ea33702))
* support richer markdown documents ([#20](https://github.com/jimeh/airplan/issues/20)) ([e07fb6e](https://github.com/jimeh/airplan/commit/e07fb6e4aab2cf7abf9037ac18826c2a3cdbf6b8))


### Bug Fixes

* harden airplan for its initial release ([#17](https://github.com/jimeh/airplan/issues/17)) ([b94b564](https://github.com/jimeh/airplan/commit/b94b5641b5e41332f155b99623477412e351e4dd))
* show human-readable sizes in list output ([#11](https://github.com/jimeh/airplan/issues/11)) ([7a83515](https://github.com/jimeh/airplan/commit/7a8351507ddf7ba4f2568a3be4524cc3b01eeb86))
