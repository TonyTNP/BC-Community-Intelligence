# Canadian Geographic Search Index

This directory contains the processed Canadian geographic dataset used by Community Compass for intelligent community search and geographic disambiguation.

## Data source

Geographic data is provided by GeoNames.

- Website: https://www.geonames.org/
- Dataset: https://download.geonames.org/export/dump/CA.zip
- License information: https://www.geonames.org/export/

GeoNames data is distributed under the Creative Commons Attribution 4.0 International license.

## Data transformations

The original Canadian dataset is filtered to retain Canadian populated places. Historical, abandoned and destroyed populated places are excluded from the local search index.

Geographic identifiers, community names, ASCII names, coordinates, administrative information, population and time zones are retained where available.

Administrative codes are translated into province and territory names. Records are validated, deduplicated by geographic identifier and sorted deterministically.

The resulting dataset is a modified derivative of the original GeoNames dataset.

## Regenerating the index

From the project root:

```bash
mkdir -p data/raw

curl --fail --location --retry 3 \
https://download.geonames.org/export/dump/CA.zip \
-o data/raw/CA.zip

unzip -o data/raw/CA.zip -d data/raw/

python scripts/build_location_index.py
```

The generated index is saved as `app/data/canadian_communities.json`.

## Limitations

The GeoNames dataset and Open-Meteo geographic database may have different update schedules. Geographic identifiers and metadata may therefore differ between providers.

The local dataset is intended for generating search suggestions. Environmental information is retrieved separately through Open-Meteo using the resolved geographic location.

The geographic search index is derived from GeoNames data, licensed under the [Creative Commons Attribution 4.0 International License](https://creativecommons.org/licenses/by/4.0/).