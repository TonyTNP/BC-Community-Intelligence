import {
  describe,
  expect,
  it,
} from "vitest";

import {
  getFeatureDescription,
  getLocationRegion,
  getLocationDisplayKey,
  findAmbiguousLocationIds,
  formatCoordinates,
} from "../../utils/locationUtils";

import {
  vancouver,
  victoria,
  richmondBC,
  richmondQC,
  richmondPEI1,
  richmondPEI2,
  richmondCommunities,
  createLocation,
} from "../fixtures/locations";


// ==========================================
// FEATURE CODE TRANSLATION
// ==========================================

describe("getFeatureDescription", () => {

  it("describes a populated place", () => {

    expect(
      getFeatureDescription("PPL")
    ).toBe("Populated place");

  });


  it("describes an administrative capital", () => {

    expect(
      getFeatureDescription("PPLA")
    ).toBe("Administrative capital");

  });


  it("describes a national capital", () => {

    expect(
      getFeatureDescription("PPLC")
    ).toBe("National capital");

  });


  it("describes a populated locality", () => {

    expect(
      getFeatureDescription("PPLL")
    ).toBe("Populated locality");

  });


  it("provides a fallback for unknown feature codes", () => {

    expect(
      getFeatureDescription("UNKNOWN")
    ).toBe("Geographic community");

  });

});


// ==========================================
// REGIONAL LABEL GENERATION
// ==========================================

describe("getLocationRegion", () => {

  it("combines province and regional district", () => {

    expect(
      getLocationRegion(vancouver)
    ).toBe(
      "British Columbia · Metro Vancouver Regional District"
    );

  });


  it("returns the province when region is missing", () => {

    const location = createLocation({
      region: null,
    });

    expect(
      getLocationRegion(location)
    ).toBe("British Columbia");

  });


  it("returns the region when province is missing", () => {

    const location = createLocation({
      province: null,
    });

    expect(
      getLocationRegion(location)
    ).toBe("Metro Vancouver Regional District");

  });


  it("falls back to country when regional data is missing", () => {

    const location = createLocation({
      province: null,
      region: null,
    });

    expect(
      getLocationRegion(location)
    ).toBe("Canada");

  });


  it("provides a default when all regional data is missing", () => {

    const location = createLocation({
      province: null,
      region: null,
      country: null,
    });

    expect(
      getLocationRegion(location)
    ).toBe("Canada");

  });

});


// ==========================================
// GEOGRAPHIC DISPLAY KEY NORMALIZATION
// ==========================================

describe("getLocationDisplayKey", () => {

  it("normalizes differences in city name capitalization", () => {

    const uppercaseLocation = createLocation({
      city: "VANCOUVER",
    });

    expect(
      getLocationDisplayKey(uppercaseLocation)
    ).toBe(
      getLocationDisplayKey(vancouver)
    );

  });


  it("normalizes leading and trailing city whitespace", () => {

    const paddedLocation = createLocation({
      city: "  Vancouver  ",
    });

    expect(
      getLocationDisplayKey(paddedLocation)
    ).toBe(
      getLocationDisplayKey(vancouver)
    );

  });


  it("distinguishes identical city names in different provinces", () => {

    expect(
      getLocationDisplayKey(richmondBC)
    ).not.toBe(
      getLocationDisplayKey(richmondQC)
    );

  });


  it("generates identical keys for identical display labels", () => {

    expect(
      getLocationDisplayKey(richmondPEI1)
    ).toBe(
      getLocationDisplayKey(richmondPEI2)
    );

  });

});


// ==========================================
// GEOGRAPHIC AMBIGUITY DETECTION
// ==========================================

describe("findAmbiguousLocationIds", () => {

  it("returns an empty set for an empty collection", () => {

    expect(
      findAmbiguousLocationIds([])
    ).toEqual(new Set());

  });


  it("returns an empty set for a single community", () => {

    expect(
      findAmbiguousLocationIds([vancouver])
    ).toEqual(new Set());

  });


  it("does not flag geographically distinct display labels", () => {

    expect(
      findAmbiguousLocationIds([
        vancouver,
        victoria,
      ])
    ).toEqual(new Set());

  });


  it("does not flag identical names in different provinces", () => {

    expect(
      findAmbiguousLocationIds([
        richmondBC,
        richmondQC,
      ])
    ).toEqual(new Set());

  });


  it("identifies distinct geographic IDs with identical display labels", () => {

    const ambiguousIds =
      findAmbiguousLocationIds([
        richmondPEI1,
        richmondPEI2,
      ]);

    expect(ambiguousIds).toEqual(
      new Set([
        6122073,
        6122072,
      ])
    );

  });


  it("identifies only ambiguous communities in a mixed collection", () => {

    const ambiguousIds =
      findAmbiguousLocationIds(
        richmondCommunities
      );

    expect(ambiguousIds).toEqual(
      new Set([
        richmondPEI1.id,
        richmondPEI2.id,
      ])
    );

    expect(
      ambiguousIds.has(richmondBC.id)
    ).toBe(false);

    expect(
      ambiguousIds.has(richmondQC.id)
    ).toBe(false);

  });


  it("does not treat repeated copies of the same ID as ambiguous", () => {

    const duplicate = {
      ...vancouver,
    };

    expect(
      findAmbiguousLocationIds([
        vancouver,
        duplicate,
      ])
    ).toEqual(new Set());

  });


  it("detects ambiguity despite differences in capitalization", () => {

    const alternateLocation = createLocation({
      id: 999999,
      city: "VANCOUVER",
    });

    expect(
      findAmbiguousLocationIds([
        vancouver,
        alternateLocation,
      ])
    ).toEqual(
      new Set([
        vancouver.id,
        alternateLocation.id,
      ])
    );

  });


  it("detects multiple independent ambiguous groups", () => {

    const alternateVancouver = createLocation({
      id: 999999,
    });

    expect(
      findAmbiguousLocationIds([
        vancouver,
        alternateVancouver,
        richmondPEI1,
        richmondPEI2,
        victoria,
      ])
    ).toEqual(
      new Set([
        vancouver.id,
        alternateVancouver.id,
        richmondPEI1.id,
        richmondPEI2.id,
      ])
    );

  });

});


// ==========================================
// COORDINATE FORMATTING
// ==========================================

describe("formatCoordinates", () => {

  it("formats northern and western coordinates", () => {

    expect(
      formatCoordinates(
        49.24966,
        -123.11934
      )
    ).toBe(
      "49.24966° N, 123.11934° W"
    );

  });


  it("formats southern and eastern coordinates", () => {

    expect(
      formatCoordinates(
        -33.8688,
        151.2093
      )
    ).toBe(
      "33.86880° S, 151.20930° E"
    );

  });


  it("formats northern and eastern coordinates", () => {

    expect(
      formatCoordinates(
        51.5,
        10.25
      )
    ).toBe(
      "51.50000° N, 10.25000° E"
    );

  });


  it("formats southern and western coordinates", () => {

    expect(
      formatCoordinates(
        -34.6,
        -58.4
      )
    ).toBe(
      "34.60000° S, 58.40000° W"
    );

  });


  it("formats zero coordinates consistently", () => {

    expect(
      formatCoordinates(0, 0)
    ).toBe(
      "0.00000° N, 0.00000° E"
    );

  });


  it("rounds coordinates to five decimal places", () => {

    expect(
      formatCoordinates(
        49.1234567,
        -123.9876543
      )
    ).toBe(
      "49.12346° N, 123.98765° W"
    );

  });

});
