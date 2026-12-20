# Run a winter drive

[Open WarmRelay](https://main.d320cdfa4o1wpc.amplifyapp.com) · [Documentation](README.md)

Choose **Explore a sample drive** to rehearse with fictional stock. To start your own drive, enter a name and choose **Start a drive**. Select **हिन्दी** in the header to switch languages.

## Sharing and privacy

| Link | Send it to | Access |
| --- | --- | --- |
| Coordinator | Keep it private and bookmark it | Manage inventory, requests, volunteer access and shelter receipts. No automatic expiry. |
| Volunteer | The people carrying donations | Reserve a pickup and finish it in the same browser. New links expire after seven days. |
| Shelter | The person receiving one delivery | Confirm the actual quantity once within 72 hours. |

Links grant access to whoever holds them. Share them separately through a trusted channel. Use aliases and public landmarks and keep beneficiary details out of the drive.

If a volunteer link expires or leaks, choose **Volunteer access** and replace it. Share the new link with active volunteers. Their pickups stay assigned in the same browser, and existing shelter links keep working. Older drives without an expiry keep their previous behavior until replacement.

Clearing browser storage loses access to personal pickup controls. A coordinator can release a stranded reservation after checking that the goods are back at the collection point.

## Try two simultaneous claims

1. Explore a sample drive or start an empty drive and add a collection point and request. Bookmark the coordinator URL privately.
2. Copy the volunteer link into two separate browser profiles on the same computer. Localhost links work only on that machine.
3. Reserve all twelve requested blankets for River shelter in the sample. Try the same request from the stale second browser. Expect a conflict. Refresh to see the successful reservation.
4. Release to restore both counts or report the drop-off for shelter confirmation. To reproduce the video, keep the first reservation open for the change below.

## Planning a trip

**Need updated** shows the local date and time of the request, its last revision or the most recent shortage that reopened demand. A reservation alone does not make the request look newer. Older records show **Last update unknown** until the next demand change. Refresh before leaving to check for changes.

Choose **Estimate drive from pickup** below a reservation or on an active pickup. For a proposed split, **Estimate drive in stop order** starts at the collection point and visits the suggested stops in order. The result shows road kilometres and estimated driving minutes. It excludes live traffic, loading and stop times. The estimate does not change how requests are ranked or where supplies are reserved.

This opt-in lookup sends public coordinates and your IP to [FOSSGIS](https://routing.openstreetmap.de/about.html), which logs requests. The browser omits drive links, aliases and browser IDs. It caches a successful estimate in memory for five minutes and limits lookups to one per 1.1 seconds per page. This shared public service is for light interactive use. Review its usage policy and arrange suitable routing capacity before wider use.

If routing fails, takes longer than 6.5 seconds or finds a road more than 500 metres from a pin, the screen keeps the **straight line** distances from the pickup. It never turns those distances into guessed minutes. Missing pins leave neighbourhood matching available.

## Changing shelter needs

Post blankets and jackets separately. Enter optional public meeting coordinates as latitude, longitude or use the current location button at a public point. Review before saving. Saved pins are rounded to four decimal places and visible to drive participants. Never use home addresses or confidential shelter locations. The browser can decline permission. Manual entry and neighbourhood matching work without geolocation.

The selector ranks matching requests by great-circle distance from pickup using the haversine formula in [locations.js](../src/locations.js). Unmeasured requests follow, with the same neighbourhood first. Distances are straight-line estimates. Driving routes and travel times can differ. Map links open the chosen point in Google Maps. The interactive preview uses Leaflet to draw public points and straight lines locally. On a split, P marks the pickup, the minus sign marks the reduced request and numbers identify proposed stops. Unpinned stops stay in the written list. Optional street tiles load only after choosing **Show streets via OpenStreetMap**, which shares your IP and the map area with [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

In the sample, reserve twelve blankets for River shelter. Refresh the coordinator board, choose Edit need and set the remaining total to four, including assigned items but excluding reported drop-offs. Eight items now need rerouting. In the volunteer browser accept three for Community hall and five for Station night home. Report all three drop-offs.

The oldest reservations retain priority. The split considers matching items, then prioritizes urgency, pickup distance and larger needs. It proposes up to four stops. The server recomputes the proposal and compares destination versions before saving the whole split. Excess stays with the volunteer. Single-destination selection and physical return are also available. Never confirm a return until stock is back.

## Confirm a handoff

1. Refresh the coordinator page. Create a separate shelter link for each report. Copy it directly to the intended shelter over a trusted channel. The app does not send messages.
2. Open each link in a separate shelter browser profile. Enter the actual count and confirm it. The reporting browser cannot sign for its own handoff. Only the first valid submission succeeds. Links expire after 72 hours and a replacement invalidates its predecessor.
3. Try receiving four of five at Station night home and the full count at both other stops. Refresh the coordinator board. The missing blanket reopens demand and remains disputed. Only after physically checking its return should the coordinator choose Back at pickup point. A recorded loss never creates stock. The demo ends with eleven confirmed, seven available and eight jackets untouched.
4. Older reports remain unconfirmed. Enabling receipts on a legacy drive requires explicit approval to retire the original volunteer URL. Reshare the new volunteer link with the group. Existing browser ownership remains usable with that link.

Receipt links authorize only the named handoff. They do not verify the holder's legal identity. Do not forward them to volunteers. Anyone who obtains a valid receipt link in a different browser could submit it.

Visible pages with your assigned pickups or pending reports check for changes every ten seconds. Changes to your stops update automatically, or prompt for refresh while a form has focus or details are open. Refresh other views manually. The server rejects an invalidated delivery even before polling catches it.

## Find a pickup

The pickup log supports volunteer, item and place search, plus filters for open, closed and personal log entries. Your active stops and pending handoffs appear separately above the list. Each row tracks reservation, report and receipt progress. Older entries can lack timestamps.


[Follow the recorded example](demo/README.md) · [Try the volunteer exercise](volunteer-test.md)
