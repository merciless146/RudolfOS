#!/bin/sh
# Rudolf OS 1.6.3 (docs/plan-1.6.3.md Part 19, item 5): the system extension nvidia-driver-580, for GeForce 900 and 10 series
# cards and TITAN V (Maxwell, Pascal, Volta: NVIDIA's 580 series is the last for them, its deprecation schedule says). NVIDIA's
# build script of nvidia-driver with its closed kernel modules (iso/ext/nvidia-driver/build.sh, NV_FLAVOR=580), this folder's
# nvidia.txt (the version and the .run's SHA-256), the same licence check, the same signing of the modules.
#   sh build.sh OUTDIR      (the environment as iso/ext/nvidia-driver/build.sh)
# GPL-2.0-or-later.
D=$(cd "$(dirname "$0")" && pwd)
NV_TXT=$D/nvidia.txt NV_FLAVOR=580 exec sh "$D/../nvidia-driver/build.sh" "$@"
