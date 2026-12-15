import {
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  render,
  screen,
  within,
} from "@testing-library/react";

import userEvent from "@testing-library/user-event";

import RecentSearches from "../../components/RecentSearches";

import type {
  RecentSearch,
} from "../../types/recentSearch";

import type {
  LocationSuggestion,
} from "../../types/location";

import {
  vancouver,
  victoria,
  calgary,
  richmondBC,
  richmondQC,
  richmondPEI1,
  richmondPEI2,
} from "../fixtures/locations";


// ==========================================
// SHARED TEST HELPERS
// ==========================================

function createSearch(
  location: LocationSuggestion
): RecentSearch {

  return {
    location: { ...location },
    searchedAt: "2026-12-02T12:00:00.000Z",
  };

}


function renderRecentSearches(
  searches: RecentSearch[] = [],
  disabled = false
) {

  const onSelect = vi.fn();

  const onRemove = vi.fn();

  const onClear = vi.fn();

  const user = userEvent.setup();

  const view = render(
    <RecentSearches
      searches={searches}
      onSelect={onSelect}
      onRemove={onRemove}
      onClear={onClear}
      disabled={disabled}
    />
  );

  return {
    ...view,
    user,
    onSelect,
    onRemove,
    onClear,
  };

}


function getExploreButton(locationId: number) {

  return screen.getByRole("button", {
    name: new RegExp(
      `^Explore .*location ID ${locationId}$`,
      "i"
    ),
  });

}


function getRemoveButton(locationId: number) {

  return screen.getByRole("button", {
    name: new RegExp(
      `^Remove .*location ID ${locationId} from history$`,
      "i"
    ),
  });

}


// ==========================================
// COMPONENT RENDERING
// ==========================================

describe("RecentSearches rendering", () => {

  it("renders nothing when history is empty", () => {

    const { container } = renderRecentSearches();

    expect(container).toBeEmptyDOMElement();

  });


  it("renders the recent searches section", () => {

    renderRecentSearches([
      createSearch(vancouver),
    ]);

    expect(
      screen.getByRole("region", {
        name: "Recently explored communities",
      })
    ).toBeInTheDocument();

  });


  it("renders the recently explored heading", () => {

    renderRecentSearches([
      createSearch(vancouver),
    ]);

    expect(
      screen.getByRole("heading", {
        name: "Recently explored",
      })
    ).toBeInTheDocument();

  });


  it("renders a previously explored community", () => {

    renderRecentSearches([
      createSearch(vancouver),
    ]);

    expect(
      screen.getByText("Vancouver")
    ).toBeInTheDocument();

  });


  it("renders multiple previously explored communities", () => {

    renderRecentSearches([
      createSearch(vancouver),
      createSearch(victoria),
      createSearch(calgary),
    ]);

    expect(
      screen.getByText("Vancouver")
    ).toBeInTheDocument();

    expect(
      screen.getByText("Victoria")
    ).toBeInTheDocument();

    expect(
      screen.getByText("Calgary")
    ).toBeInTheDocument();

  });


  it("renders the correct number of history items", () => {

    renderRecentSearches([
      createSearch(vancouver),
      createSearch(victoria),
      createSearch(calgary),
    ]);

    expect(
      screen.getAllByRole("listitem")
    ).toHaveLength(3);

  });


  it("displays the current history count", () => {

    renderRecentSearches([
      createSearch(vancouver),
      createSearch(victoria),
      createSearch(calgary),
    ]);

    const region = screen.getByRole("region", {
      name: "Recently explored communities",
    });

    expect(
      within(region).getByText("3", {
        exact: true,
      })
    ).toBeInTheDocument();

  });


  it("preserves the supplied search order", () => {

    renderRecentSearches([
      createSearch(calgary),
      createSearch(victoria),
      createSearch(vancouver),
    ]);

    const items = screen.getAllByRole("listitem");

    expect(items[0]).toHaveTextContent("Calgary");

    expect(items[1]).toHaveTextContent("Victoria");

    expect(items[2]).toHaveTextContent("Vancouver");

  });


  it("displays province and regional information", () => {

    renderRecentSearches([
      createSearch(vancouver),
    ]);

    expect(
      screen.getByText(
        "British Columbia · Metro Vancouver Regional District"
      )
    ).toBeInTheDocument();

  });


  it("renders the clear history button", () => {

    renderRecentSearches([
      createSearch(vancouver),
    ]);

    expect(
      screen.getByRole("button", {
        name: "Clear history",
      })
    ).toBeInTheDocument();

  });

});


// ==========================================
// COMMUNITY SELECTION
// ==========================================

describe("RecentSearches selection", () => {

  it("invokes onSelect when a community is selected", async () => {

    const { user, onSelect } =
      renderRecentSearches([
        createSearch(vancouver),
      ]);

    await user.click(
      getExploreButton(vancouver.id)
    );

    expect(onSelect).toHaveBeenCalledTimes(1);

    expect(onSelect).toHaveBeenCalledWith(
      vancouver
    );

  });


  it("selects the correct community from multiple results", async () => {

    const { user, onSelect } =
      renderRecentSearches([
        createSearch(vancouver),
        createSearch(victoria),
        createSearch(calgary),
      ]);

    await user.click(
      getExploreButton(victoria.id)
    );

    expect(onSelect).toHaveBeenCalledWith(
      victoria
    );

    expect(onSelect).not.toHaveBeenCalledWith(
      vancouver
    );

  });


  it("selects communities by geographic identity", async () => {

    const { user, onSelect } =
      renderRecentSearches([
        createSearch(richmondBC),
        createSearch(richmondQC),
      ]);

    await user.click(
      getExploreButton(richmondQC.id)
    );

    expect(onSelect).toHaveBeenCalledWith(
      richmondQC
    );

    expect(onSelect).not.toHaveBeenCalledWith(
      richmondBC
    );

  });


  it("selects the correct community with an identical display label", async () => {

    const { user, onSelect } =
      renderRecentSearches([
        createSearch(richmondPEI1),
        createSearch(richmondPEI2),
      ]);

    await user.click(
      getExploreButton(richmondPEI2.id)
    );

    expect(onSelect).toHaveBeenCalledTimes(1);

    expect(onSelect).toHaveBeenCalledWith(
      richmondPEI2
    );

  });


  it("does not invoke removal or clearing when selecting a community", async () => {

    const {
      user,
      onSelect,
      onRemove,
      onClear,
    } = renderRecentSearches([
      createSearch(vancouver),
    ]);

    await user.click(
      getExploreButton(vancouver.id)
    );

    expect(onSelect).toHaveBeenCalledTimes(1);

    expect(onRemove).not.toHaveBeenCalled();

    expect(onClear).not.toHaveBeenCalled();

  });

});


// ==========================================
// INDIVIDUAL REMOVAL
// ==========================================

describe("RecentSearches removal", () => {

  it("renders a removal button for each community", () => {

    renderRecentSearches([
      createSearch(vancouver),
      createSearch(victoria),
    ]);

    expect(
      getRemoveButton(vancouver.id)
    ).toBeInTheDocument();

    expect(
      getRemoveButton(victoria.id)
    ).toBeInTheDocument();

  });


  it("invokes onRemove with the correct geographic ID", async () => {

    const { user, onRemove } =
      renderRecentSearches([
        createSearch(vancouver),
        createSearch(victoria),
      ]);

    await user.click(
      getRemoveButton(victoria.id)
    );

    expect(onRemove).toHaveBeenCalledTimes(1);

    expect(onRemove).toHaveBeenCalledWith(
      victoria.id
    );

  });


  it("distinguishes removal of communities with identical names", async () => {

    const { user, onRemove } =
      renderRecentSearches([
        createSearch(richmondBC),
        createSearch(richmondQC),
      ]);

    await user.click(
      getRemoveButton(richmondBC.id)
    );

    expect(onRemove).toHaveBeenCalledWith(
      richmondBC.id
    );

    expect(onRemove).not.toHaveBeenCalledWith(
      richmondQC.id
    );

  });


  it("does not trigger community exploration when removing history", async () => {

    const {
      user,
      onSelect,
      onRemove,
      onClear,
    } = renderRecentSearches([
      createSearch(vancouver),
    ]);

    await user.click(
      getRemoveButton(vancouver.id)
    );

    expect(onRemove).toHaveBeenCalledTimes(1);

    expect(onSelect).not.toHaveBeenCalled();

    expect(onClear).not.toHaveBeenCalled();

  });

});


// ==========================================
// CLEARING HISTORY
// ==========================================

describe("RecentSearches clear history", () => {

  it("invokes onClear when clear history is selected", async () => {

    const { user, onClear } =
      renderRecentSearches([
        createSearch(vancouver),
        createSearch(victoria),
      ]);

    await user.click(
      screen.getByRole("button", {
        name: "Clear history",
      })
    );

    expect(onClear).toHaveBeenCalledTimes(1);

  });


  it("does not invoke selection or removal when clearing history", async () => {

    const {
      user,
      onSelect,
      onRemove,
      onClear,
    } = renderRecentSearches([
      createSearch(vancouver),
    ]);

    await user.click(
      screen.getByRole("button", {
        name: "Clear history",
      })
    );

    expect(onClear).toHaveBeenCalledTimes(1);

    expect(onSelect).not.toHaveBeenCalled();

    expect(onRemove).not.toHaveBeenCalled();

  });

});


// ==========================================
// GEOGRAPHIC DISAMBIGUATION
// ==========================================

describe("RecentSearches geographic disambiguation", () => {

  it("preserves communities with identical names in different provinces", () => {

    renderRecentSearches([
      createSearch(richmondBC),
      createSearch(richmondQC),
    ]);

    expect(
      screen.getAllByText("Richmond")
    ).toHaveLength(2);

    expect(
      getExploreButton(richmondBC.id)
    ).toBeInTheDocument();

    expect(
      getExploreButton(richmondQC.id)
    ).toBeInTheDocument();

  });


  it("displays distinct regional information", () => {

    renderRecentSearches([
      createSearch(richmondBC),
      createSearch(richmondQC),
    ]);

    expect(
      screen.getByText(
        "British Columbia · Metro Vancouver Regional District"
      )
    ).toBeInTheDocument();

    expect(
      screen.getByText("Quebec · Estrie")
    ).toBeInTheDocument();

  });


  it("does not display extra identity metadata for an unambiguous community", () => {

    renderRecentSearches([
      createSearch(vancouver),
    ]);

    expect(
      screen.queryByText(
        `Location ID: ${vancouver.id}`
      )
    ).not.toBeInTheDocument();

  });


  it("does not display extra metadata for communities with distinct regions", () => {

    renderRecentSearches([
      createSearch(richmondBC),
      createSearch(richmondQC),
    ]);

    expect(
      screen.queryByText(
        `Location ID: ${richmondBC.id}`
      )
    ).not.toBeInTheDocument();

    expect(
      screen.queryByText(
        `Location ID: ${richmondQC.id}`
      )
    ).not.toBeInTheDocument();

  });


  it("displays geographic IDs for identical community labels", () => {

    renderRecentSearches([
      createSearch(richmondPEI1),
      createSearch(richmondPEI2),
    ]);

    expect(
      screen.getByText(
        `Location ID: ${richmondPEI1.id}`
      )
    ).toBeInTheDocument();

    expect(
      screen.getByText(
        `Location ID: ${richmondPEI2.id}`
      )
    ).toBeInTheDocument();

  });


  it("displays geographic feature descriptions for ambiguous communities", () => {

    renderRecentSearches([
      createSearch(richmondPEI1),
      createSearch(richmondPEI2),
    ]);

    expect(
      screen.getByText("Populated place")
    ).toBeInTheDocument();

    expect(
      screen.getByText("Populated locality")
    ).toBeInTheDocument();

  });


  it("displays geographic coordinates for ambiguous communities", () => {

    renderRecentSearches([
      createSearch(richmondPEI1),
      createSearch(richmondPEI2),
    ]);

    expect(
      screen.getByText(
        "46.51684° N, 63.98203° W"
      )
    ).toBeInTheDocument();

    expect(
      screen.getByText(
        "46.50014° N, 63.98203° W"
      )
    ).toBeInTheDocument();

  });


  it("displays extra metadata only for ambiguous communities", () => {

    renderRecentSearches([
      createSearch(vancouver),
      createSearch(richmondPEI1),
      createSearch(richmondPEI2),
    ]);

    expect(
      screen.queryByText(
        `Location ID: ${vancouver.id}`
      )
    ).not.toBeInTheDocument();

    expect(
      screen.getByText(
        `Location ID: ${richmondPEI1.id}`
      )
    ).toBeInTheDocument();

    expect(
      screen.getByText(
        `Location ID: ${richmondPEI2.id}`
      )
    ).toBeInTheDocument();

  });

});


// ==========================================
// DISABLED AND LOADING STATES
// ==========================================

describe("RecentSearches disabled state", () => {

  it("enables all controls by default", () => {

    renderRecentSearches([
      createSearch(vancouver),
    ]);

    for (const button of screen.getAllByRole("button")) {

      expect(button).toBeEnabled();

    }

  });


  it("disables all controls when disabled is true", () => {

    renderRecentSearches(
      [
        createSearch(vancouver),
        createSearch(victoria),
      ],
      true
    );

    for (const button of screen.getAllByRole("button")) {

      expect(button).toBeDisabled();

    }

  });


  it("prevents selection while disabled", async () => {

    const { user, onSelect } =
      renderRecentSearches(
        [createSearch(vancouver)],
        true
      );

    await user.click(
      getExploreButton(vancouver.id)
    );

    expect(onSelect).not.toHaveBeenCalled();

  });


  it("prevents removal while disabled", async () => {

    const { user, onRemove } =
      renderRecentSearches(
        [createSearch(vancouver)],
        true
      );

    await user.click(
      getRemoveButton(vancouver.id)
    );

    expect(onRemove).not.toHaveBeenCalled();

  });


  it("prevents clearing while disabled", async () => {

    const { user, onClear } =
      renderRecentSearches(
        [createSearch(vancouver)],
        true
      );

    await user.click(
      screen.getByRole("button", {
        name: "Clear history",
      })
    );

    expect(onClear).not.toHaveBeenCalled();

  });

});


// ==========================================
// ACCESSIBILITY AND KEYBOARD INTERACTION
// ==========================================

describe("RecentSearches accessibility", () => {

  it("provides an accessible name for the history region", () => {

    renderRecentSearches([
      createSearch(vancouver),
    ]);

    expect(
      screen.getByRole("region")
    ).toHaveAccessibleName(
      "Recently explored communities"
    );

  });


  it("provides geographic identity in accessible exploration labels", () => {

    renderRecentSearches([
      createSearch(vancouver),
    ]);

    expect(
      getExploreButton(vancouver.id)
    ).toHaveAccessibleName(
      `Explore Vancouver, British Columbia · Metro Vancouver Regional District, location ID ${vancouver.id}`
    );

  });


  it("provides an accessible removal label", () => {

    renderRecentSearches([
      createSearch(vancouver),
    ]);

    expect(
      getRemoveButton(vancouver.id)
    ).toHaveAccessibleName(
      `Remove Vancouver, British Columbia · Metro Vancouver Regional District, location ID ${vancouver.id} from history`
    );

  });


  it("uses semantic list markup for search history", () => {

    renderRecentSearches([
      createSearch(vancouver),
      createSearch(victoria),
    ]);

    const list = screen.getByRole("list");

    expect(
      within(list).getAllByRole("listitem")
    ).toHaveLength(2);

  });


  it("supports keyboard navigation between history controls", async () => {

    const { user } = renderRecentSearches([
      createSearch(vancouver),
    ]);

    await user.tab();

    expect(
      screen.getByRole("button", {
        name: "Clear history",
      })
    ).toHaveFocus();

    await user.tab();

    expect(
      getExploreButton(vancouver.id)
    ).toHaveFocus();

    await user.tab();

    expect(
      getRemoveButton(vancouver.id)
    ).toHaveFocus();

  });


  it("supports community selection using the Enter key", async () => {

    const { user, onSelect } =
      renderRecentSearches([
        createSearch(vancouver),
      ]);

    getExploreButton(vancouver.id).focus();

    await user.keyboard("{Enter}");

    expect(onSelect).toHaveBeenCalledWith(
      vancouver
    );

  });


  it("supports community removal using the Space key", async () => {

    const { user, onRemove } =
      renderRecentSearches([
        createSearch(vancouver),
      ]);

    getRemoveButton(vancouver.id).focus();

    await user.keyboard(" ");

    expect(onRemove).toHaveBeenCalledWith(
      vancouver.id
    );

  });

});


// ==========================================
// PROP UPDATES AND RERENDERING
// ==========================================

describe("RecentSearches prop updates", () => {

  it("updates the rendered history when searches change", () => {

    const {
      rerender,
      onSelect,
      onRemove,
      onClear,
    } = renderRecentSearches([
      createSearch(vancouver),
    ]);

    rerender(
      <RecentSearches
        searches={[
          createSearch(victoria),
        ]}
        onSelect={onSelect}
        onRemove={onRemove}
        onClear={onClear}
      />
    );

    expect(
      screen.queryByText("Vancouver")
    ).not.toBeInTheDocument();

    expect(
      screen.getByText("Victoria")
    ).toBeInTheDocument();

  });


  it("disappears when updated history becomes empty", () => {

    const {
      container,
      rerender,
      onSelect,
      onRemove,
      onClear,
    } = renderRecentSearches([
      createSearch(vancouver),
    ]);

    rerender(
      <RecentSearches
        searches={[]}
        onSelect={onSelect}
        onRemove={onRemove}
        onClear={onClear}
      />
    );

    expect(container).toBeEmptyDOMElement();

  });


  it("updates the history count when searches change", () => {

    const {
      rerender,
      onSelect,
      onRemove,
      onClear,
    } = renderRecentSearches([
      createSearch(vancouver),
    ]);

    rerender(
      <RecentSearches
        searches={[
          createSearch(vancouver),
          createSearch(victoria),
        ]}
        onSelect={onSelect}
        onRemove={onRemove}
        onClear={onClear}
      />
    );

    expect(
      screen.getByText("2", {
        exact: true,
      })
    ).toBeInTheDocument();

    expect(
      screen.getAllByRole("listitem")
    ).toHaveLength(2);

  });


  it("reenables controls when the disabled state changes", () => {

    const {
      rerender,
      onSelect,
      onRemove,
      onClear,
    } = renderRecentSearches(
      [createSearch(vancouver)],
      true
    );

    rerender(
      <RecentSearches
        searches={[
          createSearch(vancouver),
        ]}
        onSelect={onSelect}
        onRemove={onRemove}
        onClear={onClear}
        disabled={false}
      />
    );

    for (const button of screen.getAllByRole("button")) {

      expect(button).toBeEnabled();

    }

  });

});
