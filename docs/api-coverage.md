# Statistics Canada WDS API coverage

Reviewed against the checked-in source documentation on 2026-12-02.

- API reference: [Statistics Canada Web Data Service User Guide](https://www.statcan.gc.ca/en/developers/wds/user-guide), revision 1.6.
- Local source: [API-DOCS.md](../API-DOCS.md) and [the preserved landing-page snapshot](web-data-service.html).
- No official OpenAPI specification was available in the provided materials; schemas are grounded in the reviewed user guide examples and field descriptions.
- All listed operations are public, read-only data/metadata retrieval. POST denotes request-body transport, not upstream mutation.

| Operation | MCP tool | Method | Path | Class | Permission | Test mapping |
|---|---|---:|---|---|---|---|
| `getChangedSeriesList` | `wds_get_changed_series_list` | GET | `/t1/wds/rest/getChangedSeriesList` | read-only | public Statistics Canada WDS data | `tests/statistics-canada-wds.test.js` |
| `getChangedCubeList` | `wds_get_changed_cube_list` | GET | `/t1/wds/rest/getChangedCubeList/{releaseDate?}` | read-only | public Statistics Canada WDS data | `tests/statistics-canada-wds.test.js` |
| `getCubeMetadata` | `wds_get_cube_metadata` | POST | `/t1/wds/rest/getCubeMetadata` | read-only | public Statistics Canada WDS data | `tests/statistics-canada-wds.test.js` |
| `getSeriesInfoFromCubePidCoord` | `wds_get_series_info_from_cube_pid_coord` | POST | `/t1/wds/rest/getSeriesInfoFromCubePidCoord` | read-only | public Statistics Canada WDS data | `tests/statistics-canada-wds.test.js` |
| `getSeriesInfoFromVector` | `wds_get_series_info_from_vector` | POST | `/t1/wds/rest/getSeriesInfoFromVector` | read-only | public Statistics Canada WDS data | `tests/statistics-canada-wds.test.js` |
| `getAllCubesList` | `wds_get_all_cubes_list` | GET | `/t1/wds/rest/getAllCubesList` | read-only | public Statistics Canada WDS data | `tests/statistics-canada-wds.test.js` |
| `getAllCubesListLite` | `wds_get_all_cubes_list_lite` | GET | `/t1/wds/rest/getAllCubesListLite` | read-only | public Statistics Canada WDS data | `tests/statistics-canada-wds.test.js` |
| `getChangedSeriesDataFromCubePidCoord` | `wds_get_changed_series_data_from_cube_pid_coord` | POST | `/t1/wds/rest/getChangedSeriesDataFromCubePidCoord` | read-only | public Statistics Canada WDS data | `tests/statistics-canada-wds.test.js` |
| `getChangedSeriesDataFromVector` | `wds_get_changed_series_data_from_vector` | POST | `/t1/wds/rest/getChangedSeriesDataFromVector` | read-only | public Statistics Canada WDS data | `tests/statistics-canada-wds.test.js` |
| `getDataFromCubePidCoordAndLatestNPeriods` | `wds_get_data_from_cube_pid_coord_and_latest_n_periods` | POST | `/t1/wds/rest/getDataFromCubePidCoordAndLatestNPeriods` | read-only | public Statistics Canada WDS data | `tests/statistics-canada-wds.test.js` |
| `getDataFromVectorsAndLatestNPeriods` | `wds_get_data_from_vectors_and_latest_n_periods` | POST | `/t1/wds/rest/getDataFromVectorsAndLatestNPeriods` | read-only | public Statistics Canada WDS data | `tests/statistics-canada-wds.test.js` |
| `getBulkVectorDataByRange` | `wds_get_bulk_vector_data_by_range` | POST | `/t1/wds/rest/getBulkVectorDataByRange` | read-only | public Statistics Canada WDS data | `tests/statistics-canada-wds.test.js` |
| `getDataFromVectorByReferencePeriodRange` | `wds_get_data_from_vector_by_reference_period_range` | GET | `/t1/wds/rest/getDataFromVectorByReferencePeriodRange` | read-only | public Statistics Canada WDS data | `tests/statistics-canada-wds.test.js` |
| `getFullTableDownloadCSV` | `wds_get_full_table_download_c_s_v` | GET | `/t1/wds/rest/getFullTableDownloadCSV/{productId}/{language}` | read-only | public Statistics Canada WDS data | `tests/statistics-canada-wds.test.js` |
| `getFullTableDownloadSDMX` | `wds_get_full_table_download_s_d_m_x` | GET | `/t1/wds/rest/getFullTableDownloadSDMX/{productId}` | read-only | public Statistics Canada WDS data | `tests/statistics-canada-wds.test.js` |
| `getCodeSets` | `wds_get_code_sets` | GET | `/t1/wds/rest/getCodeSets` | read-only | public Statistics Canada WDS data | `tests/statistics-canada-wds.test.js` |

## Coverage

- Documented callable operations: 16
- Dedicated implemented MCP tools: 16
- Uncovered operations: 0
- Approved exclusions: 0

## Notes and uncertainty

- The checked-in HTML is the official WDS landing page and enumerates 15 methods; it links to, but does not embed, the full user guide.
- The official user guide adds getCodeSets as supplemental read-only operation, included here as a sixteenth operation.
- The guide's getDataFromVectorByReferencePeriodRange parameter example inconsistently labels the ending range parameter. The URL example says endReferencePeriod; that documented URL spelling is used.
