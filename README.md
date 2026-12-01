# TESI — TANGIBLE AND EMBODIED SOUND INTERACTION

![TESI](images/tesi.jpg)

## About
TESI (Tangible and Embodied Sound Interaction) is a modular toolkit for exploring sound in distributed systems of tangible interfaces. It links gestures, materials and spatial relationships to sound.

TESI is a research and design instrument within [The Sound of Smart Things (TSOST)](https://francescodimaggio.nl/tsost/): it supports making, listening to and studying networks of sounding objects. TSOST presents the wider research, publications and teaching; this repository contains TESI's toolkit and documentation.

TESI has three layers:
* **Node**: hardware that senses and can make sound.
* **Network**: how nodes and computers communicate (OSC, OOCSI, ESP-NOW).
* **Mapping**: from sensor data to sound, in Max on a computer or Pure Data on the node.

Documentation: **[francescodimaggio.nl/tesi](https://francescodimaggio.nl/tesi/)**

## Nodes
| Board | Sound | Getting started |
|---|---|---|
| Waveshare ESP32-S3-AUDIO-Board | On the node; experimental C++ firmware | [Audio-board experiment](firmware/waveshare-esp32-s3-audio-board/README.md) |
| Custom PCB with Adafruit ESP32 Feather V2 | On a computer using Max | [Feather setup](https://francescodimaggio.nl/tesi/versions/v2/) and [firmware](arduino/README.md) |

The AudioBoard experiment is in development and does not replace the Feather
workflow. Pure Data on the AudioBoard is being investigated separately. The
[node history](https://francescodimaggio.nl/tesi/node/) describes earlier iterations.

## Repository Contents
* [`firmware/`](firmware/) – new node firmware experiments.
* [`software/`](software/) – Max and Pd patches and a [local web workspace](software/web/README.md) for the AudioBoard experiment.
* [`tests/`](tests/) – host-side tests for the AudioBoard experiment.
* [`arduino/`](arduino/) and [`kicad/`](kicad/) – Feather firmware and PCB design.
* [`max/`](max/), [`pd/`](pd/), [`oocsi/`](oocsi/) and [`ableton/`](ableton/) – existing patches, server and examples.
* [`events/`](events/) – material from workshops and conferences.
* [`site/`](site/) – source of the public documentation site.

The layout is being migrated incrementally; existing Feather paths stay in
place until their documentation and workflows can be moved together.

## Versions and releases
The repository is organized by function rather than by TESI generation.
`main` is the published baseline; the experimental AudioBoard workspace and
firmware are developed on `dev`. Use release tags for fixed snapshots. The
[node history](https://francescodimaggio.nl/tesi/node/) and version pages
document hardware iterations rather than separate copies of the toolkit.

## Get Started
Choose a node above. The audio-board README includes its build instructions,
OSC controls, safety notes and current limitations. The Feather setup covers
firmware, libraries, OOCSI and Max.

## Publications
* Francesco Di Maggio, Bart Hengeveld, Mathias Funk, and Rebecca Fiebrink. 2026. TESI: A Toolkit for Tangible and Embodied Sound Interaction. In *TEI '26*. ACM. https://doi.org/10.1145/3731459.3779334
* Francesco Di Maggio, Bart Hengeveld, and Mathias Funk. 2025. [Making Sense of Decentralized TUIs: A Modular Sound-Centric Approach](https://dl.acm.org/doi/10.1145/3689050.3708332). In *TEI '25*. ACM. https://doi.org/10.1145/3689050.3708332

## Contribute & Collaborate
TESI is open-source, and contributions are welcome:

* Expanding hardware (sensor integration, PCB improvements)
* Enhancing software (Max patches, mappings, sound engines)
* Exploring new applications (live performance, installations, research)

Fork this repository, submit pull requests, or start a discussion in the issues section.

## Credits
### PCB Layout & Schematics
Designed and assembled at TU/e in the [d.search lab](https://research.tue.nl/en/equipments/dsearch-lab) with [Katrien van Riet](https://www.vectorious.nl/) and Geert van den Boomen.

### OOCSI to Plugdata/Max Implementation
Designed at TU/e with [Mathias Funk](https://mathias-funk.com/).

## License
MIT. See [LICENSE](LICENSE) for details. 
