# Public variety-evidence source inventory

## Assessment

This is an initial source-discovery pass, not a validated variety catalog. No
variety-level climate-stress performance dataset or trial document has been
verified yet. None of the sources below is currently accepted as evidence that
a variety is suitable for a district.

## Official sources checked

| Source | Verified scope | Potential use | Limitations and next checks |
|---|---|---|---|
| [ICAR](https://icar.org.in/en) | The Indian Council of Agricultural Research portal identifies itself as part of the Department of Agricultural Research & Education, Ministry of Agriculture & Farmers Welfare. It links to research technologies and farmer resources. | Discover official crop/variety release material and research publications. | The homepage is a discovery portal, not a data citation. Locate specific variety records or trial publications and verify crop, variety identity, location, season, stress treatment, methods, and results before use. |
| [Protection of Plant Varieties and Farmers' Rights Authority](https://plantauthority.gov.in/about-us) | The Authority describes its statutory role under the Protection of Plant Varieties and Farmers' Rights Act, 2001, including plant-variety protection and farmers' rights. | Investigate official registration records and farmer-variety classification. | Registration or legal status alone does not establish climate-stress performance. The relevant records, identifiers, classifications, and reuse terms still need to be located and checked. |
| [India Meteorological Department climate services](https://mausam.imd.gov.in/responsive/climate_services.php) | The page links to forecast products, specialised products, a meteorological data service portal, and a historical-data enquiry contact. | Source climate context and, subject to validation, future-season forecast inputs. | Confirm access conditions, spatial and temporal resolution, archive coverage, forecast horizon, and validation before using data. Climate observations or forecasts do not establish variety response. |
| [Local Government Directory](https://lgdirectory.gov.in/) | The Ministry of Panchayati Raj portal describes LGD as a standard directory of administrative units with corresponding codes. | Candidate authority for state/district codes and geographic interoperability. | Obtain a dated extract and effective-date/boundary history. Current codes alone cannot resolve historical splits, mergers, or source boundary vintages. |

## Discovery limitations

- The ICAR NICRA URL checked during this pass returned 404; another ICAR research page could not be retrieved because of a transport/DNS failure. These failures are not evidence that the underlying programs or documents do not exist.
- The PPV&FR Authority's institutional purpose page was verified, but a specific downloadable registration dataset was not.
- No source-specific variety-performance records have been downloaded or reviewed. No external evidence has been added to the application or used by the recommendation engine.

## Project files assessed

The files listed by the user are already present in `data/raw/`; no new
variety-specific source was supplied in this exchange. The available data
supports crop, climate, soil, geography, or yield analysis, but the source
profiles contain no variety/cultivar or tolerance/resilience fields.

- `Crop_recommendation.csv` has 2,200 rows and eight fields: N, P, K,
  temperature, humidity, pH, rainfall, and a crop `label` with 22 crop names.
  It does not identify a variety, location, season, trial method, or measured
  variety response. It remains an unvalidated crop-level reference only.
- `india_rainfall_crop_yield_2014_2024.csv` has crop-, district-, year-, and
  season-level records, including climate/agricultural inputs and yield. It
  does not identify a variety or controlled stress response.
- The rainfall, rainfall-normal, and recovered workbook sources provide
  climate/soil/geographic context at their documented grains; they do not
  provide variety-performance observations.
- The dictionary describes a derived district/year/season feature panel that
  is not among the supplied datasets. It is not used to define other files.
- The GIS bundle is incomplete because `output.shp` is absent, so its
  geometries cannot be validated.

## Evidence needed to proceed

For each variety or cultivar claim, obtain a source that identifies the variety
and documents the relevant outcome. At minimum, preserve the original variety
name, crop, variety class, source citation and page/table, geography and
boundary vintage, trial date/season, stressor and treatment, crop stage,
measurement and units, method, and result. For traditional varieties, also
retain the official classification or documented field-verified local-use
evidence. Missing evidence must remain missing; it must not be inferred from a
crop label, registration, or general climate dataset.
