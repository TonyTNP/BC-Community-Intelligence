# Community Compass — Data Attribution

Community Compass incorporates geographic and environmental
information from third-party data providers.

## Open-Meteo

Website:
https://open-meteo.com/

Data sources used:

- Geographic search.
- Current weather conditions.
- Daily temperature forecasts.
- Air-quality measurements.

Open-Meteo data is provided under the Creative Commons
Attribution 4.0 International licence.

Licence:
https://creativecommons.org/licenses/by/4.0/

Terms of use:
https://open-meteo.com/en/terms

The hosted free API is subject to non-commercial usage
restrictions and provider rate limits.

Data is transformed through field selection, validation,
normalization, aggregation, summary generation and visualization.

Applicable upstream model and dataset attribution requirements
must also be respected.


## Copernicus Atmosphere Monitoring Service

Air-quality information is retrieved through the Open-Meteo
Air Quality API, which uses atmospheric data from the
Copernicus Atmosphere Monitoring Service (CAMS).

Community Compass acknowledges CAMS ENSEMBLE and Open-Meteo
as air-quality data sources.

CAMS website:
https://atmosphere.copernicus.eu/

Open-Meteo Air Quality API documentation:
https://open-meteo.com/en/docs/air-quality-api

The application does not explicitly select an upstream
geographic model through the domains parameter.

European AQI is used as an air-quality classification index
and does not identify the geographic origin of the underlying
atmospheric model.

Air-quality measurements are validated, normalized and
presented through the Community Compass interface.


## GeoNames

Website:
https://www.geonames.org/

Data downloads:
https://download.geonames.org/export/dump/

Terms and conditions:
https://www.geonames.org/export/

See [Canadian Geographic Search Index](../app/data/README.md)
for dataset provenance, transformations and regeneration instructions.

Community Compass uses a local geographic search dataset
derived from GeoNames Canadian geographic data.

GeoNames data is licensed under Creative Commons
Attribution 4.0 International.

Licence:
https://creativecommons.org/licenses/by/4.0/

The source dataset is transformed through geographic filtering,
field selection and conversion into a local search representation.

## Usage Policy

Community Compass is intended as a non-commercial personal
and educational software engineering project.

Commercial use of hosted external APIs requires review of
the applicable provider terms and subscription requirements.

Third-party data licences do not automatically determine
the licence of the Community Compass application source code.

## Data Limitations

External data may be delayed, incomplete or temporarily unavailable.

European AQI is not equivalent to the Canadian Air Quality
Health Index.

Community Compass should not replace official weather warnings,
emergency alerts or public-health guidance.
