# Code, art and sound

The [Noname Soccer Source Available License 1.0](LICENSE) covers the original source code, including the game, the website, the signaling service and the art tools. It also covers the original documentation. Bundling media in a build leaves the rights in that media unchanged.

## Game and promotional material

You can run the included game locally, test changes, share your own gameplay footage and keep bundled files in a GitHub contribution fork. Publishing a separate build requires written permission under the [license](LICENSE) even if you supply all your own media. You also need appropriate rights for any media and branding you distribute.

- The Noname Soccer name and logo, club artwork, player and stadium models, textures, animations, promotional footage, artwork, recordings and trailer soundtrack are separate from the software license. Rights in these materials are reserved by their respective owners.
- The advertising boards use [Volosoft product marks](game/public/assets/sponsors/CREDITS.md) with the owner's permission for this game. That permission does not extend to other uses.
- The game plays pre-rendered match effects and [Turkish and English commentary](game/public/assets/voice-credits.txt) created with ElevenLabs. No API key or speech request is needed to play. Source takes are not distributed.
- The two trailers use captured gameplay, edited in-game sounds and commentary, and an original instrumental generated with OpenAI Sound. The same conditions apply to the web encodes, sample clips and stills.
- The playable export in `play/` mirrors `game/public/` and compiled code. Website media under `website/media/` includes the trailers, a silent reel, stills, badges and audio samples.

## Third-party software and fonts

The licenses bundled with the game also ship in [play/third-party](play/third-party/).

| Component | Terms |
| --- | --- |
| Three.js | [MIT](game/public/third-party/three.txt) |
| postprocessing | [zlib](game/public/third-party/postprocessing.txt) |
| N8AO | [CC0 1.0](game/public/third-party/n8ao.txt) |
| Anton | [SIL Open Font License](game/public/third-party/Anton.txt) |
| Saira | [SIL Open Font License](game/public/third-party/Saira.txt) |
| Barlow | [SIL Open Font License](website/fonts/OFL-Barlow.txt) |

The website also includes [Anton's license](website/fonts/OFL-Anton.txt). Development dependencies remain under their own licenses.
