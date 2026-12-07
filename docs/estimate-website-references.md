# Website references and estimate comparisons

## Add a website reference

1. Open **Estimates** in the admin area and edit an estimate.
2. Select **Add website reference** on a catalog or custom service. Enter the website URL and reference title. Add a thumbnail URL and a short caption if available.
3. Save the estimate and preview the proposal. The linked row appears below the service scope, with an 80 × 56 px thumbnail on mobile and a 96 × 64 px thumbnail on wider screens.

The row and its **View website** action open the website in a new tab. The destination and thumbnail fields accept absolute HTTP or HTTPS URLs without embedded credentials. The browser loads the thumbnail and shows a globe icon if it is missing or fails to load. The app server does not fetch the URL or generate a screenshot. Absolute HTTP or HTTPS links already written in service text remain clickable.

## Compare two project options

The **About Skale Club** introduction remains before the offers in every estimate. Adding references or comparisons must preserve the company presentation in both languages.

1. Select **Add comparison slide** to create a custom service. To convert an existing custom service, select **Add comparison** on its row.
2. Enter a title and brief description. Give each of the two options a label and price. Add 1–12 scope rows, each with a label and a value for both options.
3. Add a website reference on the same service if it helps explain the comparison. It appears below the table.

Each column shows the price of one alternative. Put the scope and price of each complete option in its own column. The comparison uses the service's position in the proposal. The normal service price and feature list are replaced on that slide by the comparison table.

## Example

For a fictional business commissioning a new site, use two service slides followed by **Compare the website options**. The prices below illustrate the layout.

| Scope | New Essential Website | New Custom Website |
| --- | --- | --- |
| Price | $1,200 | $2,400 |
| Build approach | New site using a prebuilt project structure | New site with a custom design |
| Pages | Three service pages | Six service pages |

The Essential service could include a reference titled **Sample service website** with [an example destination](https://example.com/).

## Language, print and integrations

- Enter optional Portuguese titles, captions, column labels, prices and row values in **Portuguese copy**. Missing Portuguese copy falls back to English. Translation fills missing copy and preserves existing Portuguese text.
- Screen navigation and print use the same slide order. Printing includes the complete proposal, including any reference rows and comparisons. A protected estimate still requires its access code before the proposal or print view is available.
- The estimate editor and the `estimates_add_service` and `estimates_update_service` MCP tools use the same service schema. The optional `reference` and custom `comparison` objects are saved with the service data. Estimates without these fields continue to render and can still be edited. No database migration is required.

## Verification and timing

| Check | Recorded result |
| --- | --- |
| Isolated Firefox estimate journey on `4684b38e` | Passed in a 14-second test step. [GitHub Actions run](https://github.com/Skale-Club/skaleclub/actions/runs/47926335079) |
| Earlier three-browser CI | Browser installation took 7m 05s. The browser test step took 7m 07s and reported a failure. [GitHub Actions run](https://github.com/Skale-Club/skaleclub/actions/runs/47922342817) |
| Full CI on Ubuntu 24.04 | Passed: 455 unit, 9 PostgreSQL, 234 browser tests; no failures/skips and zero audit vulnerabilities. Browser installation 4m 16s, browser checks 6m 34s. [GitHub Actions run](https://github.com/Skale-Club/skaleclub/actions/runs/47928923393) |
