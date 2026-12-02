#!/bin/sh
# Rudolf OS 1.6.3 (docs/plan-1.6.3.md Part 19, item 5): the system extension nvidia-driver-580, for GeForce 900 and 10 series
# cards and TITAN V (Maxwell, Pascal, Volta: NVIDIA's 580 series is the last for them, its deprecation schedule says). NVIDIA's
# build script of nvidia-driver with its closed kernel modules (iso/ext/nvidia-driver/build.sh, NV_FLAVOR=580), this folder's
# nvidia.txt (the version and the .run's SHA-256), the same licence check, the same signing of the modules.
# Where the right to ship the closed modules comes from (the owner's decision, 2026-12-02): NVIDIA's licence, section 1.d
# (its unmodified binary files with an OSI-licensed kernel), checked in each .run. The module shipped links NVIDIA's
# unmodified binary core with its source interface, as NVIDIA's installer does on each computer. Whether 1.d covers a
# module the distributor links, and the GPL question, are not settled; the owner accepts that on Ubuntu's precedent
# (prebuilt, signed NVIDIA modules for years), a precedent and not permission. If NVIDIA objects: "every_release" off in
# recipe.json, and computers fall back to the open driver by themselves (docs/plan-1.6.3.md Part 19, item 5).
#   sh build.sh OUTDIR      (the environment as iso/ext/nvidia-driver/build.sh)
# GPL-2.0-or-later.
D=$(cd "$(dirname "$0")" && pwd)
NV_TXT=$D/nvidia.txt NV_FLAVOR=580 exec sh "$D/../nvidia-driver/build.sh" "$@"
