# Discover

Discover creates download tasks from either structured StashBox metadata or resources from built-in or external indexers. Press `/` to focus the search field. Search history is stored in the browser and can be removed from the dropdown.

## StashBox search

Use StashBox for release codes, titles, or performer names. Moji queries configured StashBox endpoints in the priority saved under **Settings > Stash**. It stops at the first endpoint that returns results; the source badge identifies that endpoint.

Results may include the release code, studio, performers, date, duration, image, and source page. **Add to task queue** resolves the selected scene and creates a standard task. A usable release code is required for automatic torrent sourcing. Duplicate release codes, torrents, and codes already present in Stash are rejected.

## Resource search

Choose **Indexers** to search enabled built-in and Jackett sites. You can select sites, sort and paginate. Changing the site selection requires an explicit search.

The page URL restores search progress and results. Refreshing or returning reads the existing search; closing the panel does not cancel it. Cancelling stops unfinished work and retains existing results. Results expire after 30 minutes. A service restart marks unfinished searches as interrupted; start a new search to continue.

Choose the target film and rule group, then click **Preview selection** to match indexer titles, sizes and seeder counts. Rules rank the complete result set before paging. Previews acquire no torrent metadata and create no background jobs; click preview again after refreshing.

Choose **Create task** and review the suggested StashBox film. Search for and select the correct film if needed, then confirm. A code without a film association cannot create a task. Moji saves the selected source and lets the task acquire and validate the resource. Acquisition failure does not silently select another resource. Missing sizes or seeder counts remain unknown. Detail links use only safe detail URLs supplied by the site.

Choose **Get download link** to acquire a resource without creating a task. Once ready, use **Download torrent** or the magnet link. Prepared download entries remain available for five minutes. Request a new one when needed. This action may consume a site download quota.

## Upcoming releases

Open the independent browser from the **Upcoming releases** card on Home. Search by code/title, filter by performer or 7/30-day windows, and sort by release date or title. Filters, sorting and paging are preserved in the URL. Closing the browser returns to Home.

Unreleased films do not create download tasks or search indexers. On the release date, Moji checks current metadata and policy before downloading, requesting review or skipping the release. Changed dates reschedule checks; unavailable sources retain their last confirmed information. Records without any currently subscribed performer are hidden and paused.

Open a film for a player-style detail view, source link and refresh action. Trailers are not connected yet. Updating before release does not create a task; updating on or after release can start processing according to policy. Manual updates remain available. This list contains releases found by subscription checks, rather than a guaranteed complete catalog. Run a performer check if necessary.

Dates follow the Moji runtime system timezone by default, including a container’s TZ. Select a timezone under **Settings > System > General** or with YAML `system.timezone`. An empty value or `auto` follows the system. Browser timezones do not change eligibility. A specified resource also requires a confirmed StashBox film and uses that film’s date to validate release eligibility.

## Trending scenes

Below Search, browse the selected StashBox source’s trending scenes in upstream ranking order. Cards adapt to the available width, initially showing two rows with up to twelve films. Use the down arrow below the cards to load more. Sources follow their configured order, with the first selected by default. Pages from the same source share a 30-minute cache lifetime. If the ranking has changed when loading more, browsing restarts from the first page. Rankings are kept separate between sources. Retry or choose another source when a query is unsupported or unavailable. Trending does not guarantee an available download resource. Use the download icon at the top right of a card to confirm the film and create a task. An arrow opens an existing task; a check mark indicates a film already in the library. Clicking the cover or title does not create a task.

**Create task** offers **By film** and **Use a resource**. Choose a film to let Moji find a resource, or paste a magnet/torrent download link, match the film and confirm the relationship to use that resource.
