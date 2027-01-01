#!/bin/sh
# builds the generated models into public/brothers (needs: pip install numpy scipy scikit-image fast-simplification)
cd "$(dirname "$0")"; mkdir -p ../../public/brothers
for n in ${@:-fade curly rich lady}; do python3 people.py ../../public/brothers $n & done; wait
[ -f cars.py ] && [ -z "$1" ] && python3 cars.py ../../public/brothers; exit 0
