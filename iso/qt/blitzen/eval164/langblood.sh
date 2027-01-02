#!/bin/sh
# 1.6.5 Part 23, item 1: main.blood in this folder built into ./prog, inside langrun.py's sandbox ($1: where langtools.sh put the compiler).
export PATH="$1/bin:$PATH" BLOOD_CPU=generic
exec blood build -o prog main.blood
